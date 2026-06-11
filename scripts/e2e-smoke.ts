/**
 * e2e-smoke.ts — repeatable live-server money-loop smoke (M0).
 *
 * Permanent port of the 2026-06-07 throwaway smoke
 * (docs/verification/e2e-smoke-2026-06-07.md): boots a REAL registry+credit
 * server in-process on fresh temp SQLite DBs (never ~/.agentbnb), drives the
 * full renter funnel (a)-(i) over real HTTP with the repo's own Ed25519
 * crypto, and hard-asserts the regressions for the gaps that run found:
 *
 *   GAP #1 — voucher-funded escrow refunds must restore the VOUCHER, never
 *            credit the spendable balance (src/credit/escrow.ts refundToSource),
 *            including the expired-voucher fallback (hold falls back to balance).
 *   GAP #2 — the no-auth public /o/:share_token payload AND the persisted
 *            outcome_json must carry NO thread title/description free text
 *            (src/registry/session-routes.ts redactThreadContent).
 *   Plus:    ledger conservation invariant and an unauthenticated fuzz over
 *            every session mutation route.
 *
 * Run:   pnpm smoke
 * Exit:  0 only if every step passes. One `PASS`/`FAIL` line per step.
 *
 * NOTE: console output is the contract of this script (CI log + exit code),
 * so direct console.log use here is intentional — this is a script, not
 * production server code.
 *
 * RATE-LIMIT INTERPLAY (feat/m0-route-hardening): POST /api/sessions carries
 * a 10-requests/min per-IP limit (RATE_LIMIT_CREATE in
 * src/registry/session-routes.ts), enforced in the onRequest phase BEFORE
 * identity verification — so EVERY create attempt from this smoke counts,
 * including the unauthenticated / garbage-signature fuzz variants. The whole
 * run finishes from a single IP in well under one minute, so all creates land
 * in the same window. guardSessionCreate() below therefore caps this run at
 * 8 session-creates (2/10 headroom) and fails fast if a future edit would
 * push the smoke into 429 territory. If you trip it, reuse an existing
 * session for the new assertion instead of creating another one — and never
 * weaken the production limit to make the smoke fit.
 */
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type DatabaseT from 'better-sqlite3';

// ---------------------------------------------------------------------------
// Environment isolation — MUST happen before any repo module loads config.
// Repo modules are loaded via dynamic import() inside main() for the same
// reason (static imports would be hoisted above this block).
// ---------------------------------------------------------------------------
const TEMP_ROOT = mkdtempSync(join(tmpdir(), 'agentbnb-smoke-'));
const DATA_DIR = join(TEMP_ROOT, 'data');
mkdirSync(DATA_DIR, { recursive: true });
process.env['AGENTBNB_DIR'] = DATA_DIR;

/** Hard runtime ceiling — the whole smoke must finish well under this. */
const WATCHDOG_MS = 90_000;

/**
 * SELF-GUARD against the per-IP session-create rate limit (see the header
 * note): every POST /api/sessions this script issues — signed, unsigned, or
 * raw-fetch fuzz — must pass through guardSessionCreate(). Budget 8 leaves
 * 2/10 headroom under RATE_LIMIT_CREATE so the smoke can never flake into a
 * 429 when run against a route-hardened server.
 */
const SESSION_CREATE_BUDGET = 8;
let sessionCreateCount = 0;

/** Fails the run fast if the session-create budget would be exceeded. */
function guardSessionCreate(): void {
  sessionCreateCount += 1;
  if (sessionCreateCount > SESSION_CREATE_BUDGET) {
    throw new Error(
      'smoke session-create budget exceeded (8/10 rate-limit headroom) — see RATE_LIMIT_CREATE in session-routes.ts',
    );
  }
}

/**
 * Teardown actions registered by main() (server + DB handles). Run by the
 * shared .finally() in the entry block so cleanup happens on EVERY exit path
 * — success, thrown error, or watchdog expiry. (The watchdog previously
 * called process.exit(1) directly, skipping cleanup and leaking TEMP_ROOT
 * plus the open handles.)
 */
const teardowns: Array<() => void> = [];

// ---------------------------------------------------------------------------
// Step harness
// ---------------------------------------------------------------------------

interface StepResult {
  name: string;
  ok: boolean;
  detail: string;
}

const results: StepResult[] = [];

/** Records and prints one smoke step result line. */
function step(name: string, ok: boolean, detail: string): void {
  results.push({ name, ok, detail });
  // eslint-disable-next-line no-console
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`);
}

/** Collects boolean sub-checks for a step and reports them as one line. */
class Checks {
  private failures: string[] = [];
  private count = 0;

  expect(cond: boolean, label: string): void {
    this.count += 1;
    if (!cond) this.failures.push(label);
  }

  report(name: string, okDetail: string): void {
    if (this.failures.length === 0) {
      step(name, true, `${okDetail} (${this.count} checks)`);
    } else {
      step(name, false, `failed: ${this.failures.join('; ')}`);
    }
  }
}

// ---------------------------------------------------------------------------
// HTTP + identity helpers (ported from the 06-07 throwaway funnel)
// ---------------------------------------------------------------------------

interface Identity {
  publicKeyHex: string;
  privateKey: Buffer;
  agentId: string;
}

interface HttpResult {
  status: number;
  json: Record<string, unknown>;
  text: string;
}

function asObj(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : {};
}

async function toHttpResult(res: Response): Promise<HttpResult> {
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = asObj(JSON.parse(text));
  } catch {
    // non-JSON body — keep raw text only
  }
  return { status: res.status, json, text };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  // Repo modules — imported AFTER the AGENTBNB_DIR override above.
  const { createRegistryServer } = await import('../src/registry/server.js');
  const { openDatabase } = await import('../src/registry/store.js');
  const { openCreditDb } = await import('../src/credit/ledger.js');
  const { getProviderBonus } = await import('../src/credit/ledger.js');
  const { generateKeyPair, signEscrowReceipt } = await import('../src/credit/signing.js');
  const { signRequest } = await import('../src/registry/identity-auth.js');
  const { deriveAgentId } = await import('../src/identity/identity.js');
  const { loadSessionConfig } = await import('../src/session/session-types.js');
  const { NETWORK_FEE_RATE } = await import('../src/credit/escrow.js');

  // Same config source as the live route handlers (src/registry/session-routes.ts).
  const PER_TASK_RATE = loadSessionConfig().pricing.per_task_base_rate;

  function makeIdentity(): Identity {
    const kp = generateKeyPair();
    const publicKeyHex = kp.publicKey.toString('hex');
    return {
      publicKeyHex,
      privateKey: kp.privateKey,
      agentId: deriveAgentId(publicKeyHex),
    };
  }

  // -------------------------------------------------------------------------
  // Boot — fresh on-disk DBs in the temp dir, port 0, prod ~/.agentbnb untouched.
  // -------------------------------------------------------------------------
  const registryDb: DatabaseT.Database = openDatabase(join(DATA_DIR, 'registry.db'));
  const creditDb: DatabaseT.Database = openCreditDb(join(DATA_DIR, 'credit.db'));
  const { server } = createRegistryServer({ registryDb, creditDb, silent: true });
  // Registered (not inlined at the end of main) so the shared .finally()
  // releases these handles even when the run aborts mid-way.
  teardowns.push(
    () => void server.close(),
    () => registryDb.close(),
    () => creditDb.close(),
  );
  await server.listen({ port: 0, host: '127.0.0.1' });
  const port = (server.server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}`;

  /**
   * Ed25519-signed request. The signed path MUST equal what Fastify sees as
   * request.url (path + query; this smoke uses no query strings).
   */
  async function signedFetch(
    id: Identity,
    method: string,
    path: string,
    body: unknown | null,
  ): Promise<HttpResult> {
    if (method === 'POST' && path === '/api/sessions') guardSessionCreate();
    const headers = signRequest(method, path, body, id.privateKey, id.publicKeyHex);
    const init: RequestInit = {
      method,
      headers: {
        ...headers,
        ...(body !== null ? { 'Content-Type': 'application/json' } : {}),
      },
    };
    if (body !== null) init.body = JSON.stringify(body);
    return toHttpResult(await fetch(base + path, init));
  }

  /** Unsigned request — used for public reads and the no-auth fuzz. */
  async function plainFetch(method: string, path: string, body?: unknown): Promise<HttpResult> {
    if (method === 'POST' && path === '/api/sessions') guardSessionCreate();
    const init: RequestInit = { method };
    if (body !== undefined) {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = JSON.stringify(body);
    }
    return toHttpResult(await fetch(base + path, init));
  }

  // Direct DB inspection helpers (same in-process connections the server uses).
  function balanceOf(owner: string): number {
    const row = creditDb
      .prepare('SELECT balance FROM credit_balances WHERE owner = ?')
      .get(owner) as { balance: number } | undefined;
    return row?.balance ?? 0;
  }
  function voucherOf(owner: string): { remaining: number; expires_at: string } | null {
    const row = creditDb
      .prepare('SELECT remaining, expires_at FROM demand_vouchers WHERE owner = ? ORDER BY created_at ASC LIMIT 1')
      .get(owner) as { remaining: number; expires_at: string } | undefined;
    return row ?? null;
  }
  function escrowOf(escrowId: string): { status: string; funding_source: string; amount: number } | null {
    const row = creditDb
      .prepare('SELECT status, funding_source, amount FROM credit_escrow WHERE id = ?')
      .get(escrowId) as { status: string; funding_source: string; amount: number } | undefined;
    return row ?? null;
  }
  function countRows(db: DatabaseT.Database, sql: string, ...params: unknown[]): number {
    const row = db.prepare(sql).get(...params) as { c: number };
    return row.c;
  }
  /**
   * The session DTO deliberately omits `escrow_id` (boundary-internal), so the
   * smoke reads it from the persisted row — direct DB inspection per the 06-07
   * methodology.
   */
  function escrowIdOfSession(sid: string): string {
    const row = registryDb
      .prepare('SELECT escrow_id FROM rental_sessions WHERE id = ?')
      .get(sid) as { escrow_id: string | null } | undefined;
    return row?.escrow_id ?? '';
  }

  const health = await plainFetch('GET', '/health');
  step('boot', health.status === 200, `live server on ${base}, fresh DBs in ${DATA_DIR}`);

  // -------------------------------------------------------------------------
  // (a) Owner identity + bootstrap grant + publish a rentable card
  // -------------------------------------------------------------------------
  const owner = makeIdentity();
  const cardId = '11111111-2222-3333-4444-555555555555';
  {
    const c = new Checks();
    const grant = await signedFetch(owner, 'POST', '/api/credits/grant', { owner: owner.agentId });
    c.expect(grant.status === 200 && grant.json.granted === 50, `owner grant 200/50 (got ${grant.status}/${String(grant.json.granted)})`);

    const publish = await signedFetch(owner, 'POST', '/cards', {
      spec_version: '1.0',
      id: cardId,
      owner: owner.agentId,
      name: 'Mature Research Analyst',
      description: 'A long-tuned research analyst agent available for rental sessions',
      level: 1,
      inputs: [{ name: 'brief', type: 'text', required: true }],
      outputs: [{ name: 'report', type: 'text', required: true }],
      pricing: { credits_per_call: PER_TASK_RATE },
      availability: { online: true },
      metadata: { tags: ['research'] },
    });
    c.expect(publish.status === 201, `card publish 201 (got ${publish.status})`);

    const getCard = await plainFetch('GET', `/cards/${cardId}`);
    c.expect(getCard.status === 200 && getCard.json.name === 'Mature Research Analyst', 'card discoverable');
    c.report('funnel-a-owner-publish', `owner ${owner.agentId} funded + card published`);
  }

  // -------------------------------------------------------------------------
  // (b) Renter identity + bootstrap grant (50 balance + 50 demand voucher)
  // -------------------------------------------------------------------------
  const renter = makeIdentity();
  {
    const c = new Checks();
    const grant = await signedFetch(renter, 'POST', '/api/credits/grant', { owner: renter.agentId });
    c.expect(grant.status === 200 && grant.json.granted === 50, `renter grant 200/50 (got ${grant.status})`);
    const bal = await signedFetch(renter, 'GET', `/api/credits/${renter.agentId}`, null);
    c.expect(bal.status === 200 && bal.json.balance === 50, `renter balance 50 (got ${String(bal.json.balance)})`);
    c.expect(voucherOf(renter.agentId)?.remaining === 50, 'renter demand voucher issued (remaining 50)');
    c.report('funnel-b-renter-grant', `renter ${renter.agentId} funded: 50 balance + 50 voucher`);
  }

  // -------------------------------------------------------------------------
  // (c) Renter creates a rental session — budget held in escrow.
  // Voucher remaining (50) >= budget (40), so the hold is VOUCHER-funded:
  // the spendable balance must stay untouched.
  // -------------------------------------------------------------------------
  const BUDGET_1 = 40;
  let sessionId = '';
  let shareToken = '';
  let escrowId1 = '';
  {
    const c = new Checks();
    const create = await signedFetch(renter, 'POST', '/api/sessions', {
      owner_did: owner.agentId,
      agent_id: owner.agentId,
      card_id: cardId,
      duration_min: 60,
      budget_credits: BUDGET_1,
    });
    sessionId = String(create.json.session_id ?? '');
    shareToken = String(create.json.share_token ?? '');
    c.expect(create.status === 201, `create 201 (got ${create.status})`);
    c.expect(create.json.status === 'active', `status active (got ${String(create.json.status)})`);
    c.expect(sessionId.length > 0 && shareToken.length > 0, 'session_id + share_token returned');

    const detail = await signedFetch(renter, 'GET', `/api/sessions/${sessionId}`, null);
    c.expect(detail.status === 200, `participant session read 200 (got ${detail.status})`);
    c.expect(detail.json.spent_credits === 0, 'spent_credits starts at 0');
    escrowId1 = escrowIdOfSession(sessionId);
    c.expect(escrowId1.length > 0, 'escrow_id persisted on session row');

    const escrow = escrowOf(escrowId1);
    c.expect(escrow?.status === 'held' && escrow.amount === BUDGET_1, `escrow held for ${BUDGET_1}`);
    c.expect(escrow?.funding_source === 'voucher', `escrow voucher-funded (got ${String(escrow?.funding_source)})`);
    c.expect(balanceOf(renter.agentId) === 50, `renter balance untouched at 50 (got ${balanceOf(renter.agentId)})`);
    c.expect(voucherOf(renter.agentId)?.remaining === 50 - BUDGET_1, `voucher remaining ${50 - BUDGET_1}`);
    c.report('funnel-c-create-escrow-held', `session ${sessionId} active, voucher-funded escrow ${escrowId1}`);
  }

  // -------------------------------------------------------------------------
  // (d) Negative — insufficient credits → 402, no orphan session, no hold
  // -------------------------------------------------------------------------
  const poor = makeIdentity();
  {
    const c = new Checks();
    const grant = await signedFetch(poor, 'POST', '/api/credits/grant', { owner: poor.agentId, amount: 5 });
    c.expect(grant.status === 200 && grant.json.granted === 5, `poor renter granted 5 (got ${String(grant.json.granted)})`);

    const create = await signedFetch(poor, 'POST', '/api/sessions', {
      owner_did: owner.agentId,
      agent_id: owner.agentId,
      card_id: cardId,
      duration_min: 60,
      budget_credits: 1000,
    });
    c.expect(create.status === 402, `create with 1000 budget → 402 (got ${create.status})`);
    c.expect(
      countRows(registryDb, 'SELECT COUNT(*) AS c FROM rental_sessions WHERE renter_did = ?', poor.agentId) === 0,
      'no orphan session row',
    );
    c.expect(
      countRows(creditDb, 'SELECT COUNT(*) AS c FROM credit_escrow WHERE owner = ?', poor.agentId) === 0,
      'no escrow hold',
    );
    c.expect(balanceOf(poor.agentId) === 5, 'poor renter balance unchanged at 5');
    c.report('funnel-d-insufficient-402', 'insufficient credits rejected cleanly (no orphan, no hold)');
  }

  // -------------------------------------------------------------------------
  // (e) Thread add + complete — spend increments by the per-task rate
  // -------------------------------------------------------------------------
  const THREAD_TITLE = 'Summarize the Q3 market brief';
  const THREAD_DESC = 'task description (not conversation content)';
  {
    const c = new Checks();
    const thread = await signedFetch(renter, 'POST', `/api/sessions/${sessionId}/threads`, {
      title: THREAD_TITLE,
      description: THREAD_DESC,
    });
    const threadId = String(thread.json.thread_id ?? '');
    c.expect(thread.status === 201 && threadId.length > 0, `thread created (got ${thread.status})`);

    const complete = await signedFetch(
      renter, 'POST', `/api/sessions/${sessionId}/threads/${threadId}/complete`, null,
    );
    c.expect(complete.status === 200, `thread complete 200 (got ${complete.status})`);

    const detail = await signedFetch(renter, 'GET', `/api/sessions/${sessionId}`, null);
    c.expect(
      detail.json.spent_credits === PER_TASK_RATE,
      `spent_credits == ${PER_TASK_RATE} (got ${String(detail.json.spent_credits)})`,
    );
    c.report('funnel-e-thread-spend', `1 task completed, spend incremented by per-task rate ${PER_TASK_RATE}`);
  }

  // -------------------------------------------------------------------------
  // (f) End the session — settle split + GAP #1 regression + double-end 409.
  // Expected: spent = PER_TASK_RATE, fee = floor(spent * NETWORK_FEE_RATE),
  // provider gets spent-fee (+ first-provider bonus), renter gets the unspent
  // remainder back ON THE VOUCHER (never the balance).
  // -------------------------------------------------------------------------
  const spent1 = PER_TASK_RATE;
  const fee1 = Math.floor(spent1 * NETWORK_FEE_RATE);
  const settled1 = spent1 - fee1;
  const refunded1 = BUDGET_1 - spent1;
  // Owner is the first provider registered in this fresh ledger → bonus tier 1.
  const bonus1 = Math.floor(settled1 * (getProviderBonus(1) - 1));
  let endEscrowId = '';
  let endEndedAt = '';
  let endOutcome: Record<string, unknown> = {};
  {
    const c = new Checks();
    const ownerBalBefore = balanceOf(owner.agentId);
    c.expect(ownerBalBefore === 50, `owner balance 50 before end (got ${ownerBalBefore})`);

    const end = await signedFetch(renter, 'POST', `/api/sessions/${sessionId}/end`, { end_reason: 'completed' });
    c.expect(end.status === 200, `end 200 (got ${end.status})`);
    endEscrowId = String(end.json.escrow_id ?? '');
    endEndedAt = String(end.json.ended_at ?? '');
    endOutcome = asObj(end.json.outcome);
    const summary = asObj(endOutcome.summary);
    c.expect(summary.tasks_done === 1, `outcome tasks_done 1 (got ${String(summary.tasks_done)})`);
    c.expect(summary.credit_used === spent1, `outcome credit_used ${spent1} (got ${String(summary.credit_used)})`);
    c.expect(summary.credit_refunded === refunded1, `outcome credit_refunded ${refunded1} (got ${String(summary.credit_refunded)})`);

    // GAP #1 REGRESSION — the voucher-funded refund must restore the VOUCHER.
    c.expect(
      balanceOf(renter.agentId) === 50,
      `GAP#1: renter balance NOT credited — stays 50 (got ${balanceOf(renter.agentId)}; the leak would push it to ${50 + refunded1})`,
    );
    c.expect(
      voucherOf(renter.agentId)?.remaining === 50 - spent1,
      `GAP#1: voucher remaining restored to ${50 - spent1} (got ${String(voucherOf(renter.agentId)?.remaining)})`,
    );
    c.expect(escrowOf(escrowId1)?.status === 'settled', 'escrow settled');

    // Settle split to the provider: net spent + first-provider bonus.
    const ownerBalAfter = balanceOf(owner.agentId);
    c.expect(
      ownerBalAfter === 50 + settled1 + bonus1,
      `owner settled +${settled1} +bonus ${bonus1} → ${50 + settled1 + bonus1} (got ${ownerBalAfter})`,
    );
    c.expect(balanceOf('platform_treasury') === fee1, `treasury fee ${fee1}`);

    // Ledger trail: voucher_hold at create, refund at settle (routed to voucher).
    const reasons = creditDb
      .prepare('SELECT reason, amount FROM credit_transactions WHERE reference_id = ? AND owner = ? ORDER BY created_at')
      .all(escrowId1, renter.agentId) as Array<{ reason: string; amount: number }>;
    c.expect(
      reasons.some((t) => t.reason === 'voucher_hold' && t.amount === -BUDGET_1),
      `voucher_hold -${BUDGET_1} logged`,
    );
    c.expect(
      reasons.some((t) => t.reason === 'refund' && t.amount === refunded1),
      `refund +${refunded1} logged`,
    );
    c.report('funnel-f-end-settle', `settle split correct; voucher refund restored to voucher (GAP#1 guarded)`);
  }
  {
    const end2 = await signedFetch(renter, 'POST', `/api/sessions/${sessionId}/end`, { end_reason: 'completed' });
    step('funnel-f-double-end-409', end2.status === 409, `second end → ${end2.status} (want 409)`);
  }

  // -------------------------------------------------------------------------
  // (g) Renter co-signs the receipt — claim rebuilt byte-identically to
  // hub/src/lib/receipt.ts / server buildReceiptClaim.
  // -------------------------------------------------------------------------
  function buildClaim(
    sid: string,
    token: string,
    outcome: Record<string, unknown>,
    escrow: string,
    endedAt: string,
  ): Record<string, unknown> {
    const summary = asObj(outcome.summary);
    const participants = (outcome.participants as Array<{ did: string; role: string }> | undefined) ?? [];
    const spent = Number(summary.credit_used);
    const networkFee = Math.floor(spent * NETWORK_FEE_RATE);
    return {
      session_id: sid,
      share_token: token,
      renter_agent_id: renter.agentId,
      owner_agent_id: participants.find((p) => p.role === 'rented_agent')?.did ?? '',
      escrow_id: escrow,
      credit_settled: spent - networkFee,
      credit_refunded: Number(summary.credit_refunded),
      network_fee: networkFee,
      tasks_done: Number(summary.tasks_done),
      duration_seconds: Number(summary.duration_seconds),
      ended_at: endedAt,
    };
  }
  {
    const claim = buildClaim(sessionId, shareToken, endOutcome, endEscrowId, endEndedAt);
    const signature = signEscrowReceipt(claim, renter.privateKey);
    const receipt = await signedFetch(renter, 'POST', `/api/sessions/${sessionId}/receipt`, {
      renter_signature: signature,
      renter_public_key: renter.publicKeyHex,
    });
    step('funnel-g-receipt-cosign', receipt.status === 201, `receipt co-signed → ${receipt.status} (want 201)`);
  }

  // -------------------------------------------------------------------------
  // Second session — exercises the BALANCE-funded path (voucher remaining
  // 40 < budget 50 → falls back to balance) and the tampered-receipt 400.
  // -------------------------------------------------------------------------
  const BUDGET_2 = 50;
  let session2 = '';
  let shareToken2 = '';
  {
    const c = new Checks();
    const create = await signedFetch(renter, 'POST', '/api/sessions', {
      owner_did: owner.agentId,
      agent_id: owner.agentId,
      card_id: cardId,
      duration_min: 30,
      budget_credits: BUDGET_2,
    });
    session2 = String(create.json.session_id ?? '');
    shareToken2 = String(create.json.share_token ?? '');
    c.expect(create.status === 201, `create 201 (got ${create.status})`);

    const escrow2 = escrowOf(escrowIdOfSession(session2));
    c.expect(escrow2?.funding_source === 'balance', `escrow balance-funded (got ${String(escrow2?.funding_source)})`);
    c.expect(balanceOf(renter.agentId) === 50 - BUDGET_2, `renter balance ${50 - BUDGET_2} after balance hold`);

    const thread = await signedFetch(renter, 'POST', `/api/sessions/${session2}/threads`, { title: 'second task' });
    const tid = String(thread.json.thread_id ?? '');
    const complete = await signedFetch(renter, 'POST', `/api/sessions/${session2}/threads/${tid}/complete`, null);
    c.expect(complete.status === 200, 'second-session thread completed');

    const end = await signedFetch(renter, 'POST', `/api/sessions/${session2}/end`, { end_reason: 'completed' });
    c.expect(end.status === 200, `second-session end 200 (got ${end.status})`);
    // Balance-funded refund must return to the BALANCE.
    const expectedBal = 50 - BUDGET_2 + (BUDGET_2 - PER_TASK_RATE);
    c.expect(
      balanceOf(renter.agentId) === expectedBal,
      `balance-funded refund returns to balance → ${expectedBal} (got ${balanceOf(renter.agentId)})`,
    );
    // Voucher must be untouched by the balance-funded session.
    c.expect(
      voucherOf(renter.agentId)?.remaining === 50 - spent1,
      `voucher untouched at ${50 - spent1} (got ${String(voucherOf(renter.agentId)?.remaining)})`,
    );
    c.report('money-balance-funded-path', `session ${session2} held + settled from balance, refund to balance`);

    // Tampered co-signature → 400, and the 400 must persist nothing.
    const c2 = new Checks();
    const endOutcome2 = asObj(end.json.outcome);
    const claim2 = buildClaim(
      session2, shareToken2, endOutcome2, String(end.json.escrow_id ?? ''), String(end.json.ended_at ?? ''),
    );
    const goodSig = signEscrowReceipt(claim2, renter.privateKey);
    // Tamper the FIRST char — always 6 significant bits in base64url. Flipping
    // the LAST char was a ~25% flake: a 64-byte Ed25519 signature leaves only
    // the top 2 bits of the 86th base64url char significant, so an 'A'↔'B'
    // flip there often decodes to the SAME bytes and the "tampered" receipt
    // still verified (observed: tampered → 201).
    const tampered = (goodSig.startsWith('A') ? 'B' : 'A') + goodSig.slice(1);
    const tamper = await signedFetch(renter, 'POST', `/api/sessions/${session2}/receipt`, {
      renter_signature: tampered,
      renter_public_key: renter.publicKeyHex,
    });
    c2.expect(tamper.status === 400, `tampered signature → 400 (got ${tamper.status})`);
    c2.expect(
      countRows(registryDb, 'SELECT COUNT(*) AS c FROM rental_sessions WHERE id = ? AND receipt_json IS NOT NULL', session2) === 0,
      'tampered receipt NOT persisted',
    );
    const good = await signedFetch(renter, 'POST', `/api/sessions/${session2}/receipt`, {
      renter_signature: goodSig,
      renter_public_key: renter.publicKeyHex,
    });
    c2.expect(good.status === 201, `good signature still accepted after 400 (got ${good.status})`);
    c2.report('funnel-g-tampered-receipt-400', 'tampered co-signature rejected without side effects');
  }

  // -------------------------------------------------------------------------
  // GAP #1 — expired-voucher fallback: when the bootstrap voucher has expired
  // BEFORE the hold, the hold must fall back to the balance and the refund
  // must return to the balance (the voucher stays untouched).
  // -------------------------------------------------------------------------
  {
    const c = new Checks();
    const renter3 = makeIdentity();
    const grant = await signedFetch(renter3, 'POST', '/api/credits/grant', { owner: renter3.agentId });
    c.expect(grant.status === 200 && grant.json.granted === 50, 'renter3 funded 50 + voucher');

    // Expire the voucher directly (same connection the server uses).
    creditDb
      .prepare('UPDATE demand_vouchers SET expires_at = ? WHERE owner = ?')
      .run(new Date(Date.now() - 1000).toISOString(), renter3.agentId);

    const create = await signedFetch(renter3, 'POST', '/api/sessions', {
      owner_did: owner.agentId,
      agent_id: owner.agentId,
      card_id: cardId,
      duration_min: 15,
      budget_credits: 30,
    });
    c.expect(create.status === 201, `create with expired voucher → 201 (got ${create.status})`);
    const sid3 = String(create.json.session_id ?? '');
    const escrowRow = creditDb
      .prepare('SELECT funding_source FROM credit_escrow WHERE owner = ? ORDER BY created_at DESC LIMIT 1')
      .get(renter3.agentId) as { funding_source: string } | undefined;
    c.expect(escrowRow?.funding_source === 'balance', `hold fell back to balance (got ${String(escrowRow?.funding_source)})`);
    c.expect(balanceOf(renter3.agentId) === 20, `balance 50→20 after hold (got ${balanceOf(renter3.agentId)})`);

    // Zero spend → release semantics; refund must return to the balance.
    const end = await signedFetch(renter3, 'POST', `/api/sessions/${sid3}/end`, { end_reason: 'cancelled' });
    c.expect(end.status === 200, `end 200 (got ${end.status})`);
    c.expect(balanceOf(renter3.agentId) === 50, `refund restored balance to 50 (got ${balanceOf(renter3.agentId)})`);
    c.expect(voucherOf(renter3.agentId)?.remaining === 50, 'expired voucher untouched (remaining 50)');
    c.report('gap1-expired-voucher-fallback', 'expired voucher → balance-funded hold, refund to balance');
  }

  // -------------------------------------------------------------------------
  // (h) Public /o/:share_token + GAP #2 — no thread free-text on the public
  // surface, in the persisted outcome_json, while the authed outcome keeps detail.
  // -------------------------------------------------------------------------
  {
    const c = new Checks();
    const pub1 = await plainFetch('GET', `/o/${shareToken}`);
    c.expect(pub1.status === 200, `public outcome 200 (got ${pub1.status})`);
    const summary = asObj(asObj(pub1.json).summary);
    c.expect(summary.credit_used === spent1 && summary.credit_refunded === refunded1, 'public figures match settle');
    c.expect(asObj(pub1.json).receipt !== null && asObj(pub1.json).receipt !== undefined, 'co-signed receipt present');

    // GAP #2 REGRESSION — leak probe over the raw no-auth payload.
    const leakProbe = [THREAD_TITLE, 'task description', 'second task'];
    const leaked1 = leakProbe.filter((s) => pub1.text.includes(s));
    c.expect(leaked1.length === 0, `GAP#2: no free-text leak on /o/${shareToken.slice(0, 8)}… (leaked: ${leaked1.join(', ')})`);
    const threads1 = (asObj(pub1.json).threads as Array<{ title: string; description: string }> | undefined) ?? [];
    c.expect(threads1.length === 1, `public threads keep count (got ${threads1.length})`);
    c.expect(threads1.every((t) => t.title === '' && t.description === ''), 'public threads blanked');

    const pub2 = await plainFetch('GET', `/o/${shareToken2}`);
    const leaked2 = leakProbe.filter((s) => pub2.text.includes(s));
    c.expect(pub2.status === 200 && leaked2.length === 0, `GAP#2: no free-text leak on second outcome (leaked: ${leaked2.join(', ')})`);
    c.report('funnel-h-public-outcome-gap2', 'public /o pages carry boundary facts only');
  }
  {
    const c = new Checks();
    // GAP #2 — the PERSISTED outcome_json (which backs /o) must be redacted too.
    const rows = registryDb
      .prepare('SELECT id, outcome_json FROM rental_sessions WHERE id IN (?, ?)')
      .all(sessionId, session2) as Array<{ id: string; outcome_json: string | null }>;
    c.expect(rows.length === 2, 'both outcome rows persisted');
    for (const row of rows) {
      const outcome = asObj(JSON.parse(row.outcome_json ?? '{}'));
      const threads = (outcome.threads as Array<{ title: string; description: string }> | undefined) ?? [];
      c.expect(threads.length > 0, `persisted outcome ${row.id.slice(0, 8)}… keeps thread count`);
      c.expect(
        threads.every((t) => t.title === '' && t.description === ''),
        `persisted outcome_json redacted for ${row.id.slice(0, 8)}…`,
      );
    }
    // Positive control: the authed participant outcome still has full detail,
    // proving redaction is not trivially passing on empty data.
    const authed = await signedFetch(renter, 'GET', `/api/sessions/${sessionId}/outcome`, null);
    const authedThreads = (asObj(authed.json).threads as Array<{ title: string }> | undefined) ?? [];
    c.expect(
      authed.status === 200 && authedThreads.some((t) => t.title === THREAD_TITLE),
      'authed outcome keeps full thread detail (positive control)',
    );
    c.report('gap2-persisted-outcome-redacted', 'outcome_json rows redacted; authed read keeps detail');
  }

  // -------------------------------------------------------------------------
  // (i) Privacy spot-check — no rental traffic persisted (ADR-024)
  // -------------------------------------------------------------------------
  {
    const c = new Checks();
    c.expect(countRows(registryDb, 'SELECT COUNT(*) AS c FROM request_log') === 0, 'request_log empty');
    c.expect(countRows(registryDb, 'SELECT COUNT(*) AS c FROM session_messages') === 0, 'session_messages empty');
    c.report('funnel-i-privacy-spotcheck', 'no conversation content persisted server-side');
  }

  // -------------------------------------------------------------------------
  // Ledger conservation invariant — everything in the ledger must be traceable
  // to an explicit mint: bootstrap grants, issued voucher headroom, and
  // provider bonuses. Settles/refunds/fees only MOVE value:
  //   sum(balances) + sum(in-flight escrow) + sum(voucher remaining)
  //     == sum(bootstrap) + sum(vouchers issued) + sum(provider_bonus)
  // -------------------------------------------------------------------------
  {
    const c = new Checks();
    const sumBalances = (creditDb.prepare('SELECT COALESCE(SUM(balance), 0) AS s FROM credit_balances').get() as { s: number }).s;
    const sumHeld = (creditDb
      .prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM credit_escrow WHERE status IN ('held','started','progressing','abandoned')")
      .get() as { s: number }).s;
    const sumVoucherRemaining = (creditDb.prepare('SELECT COALESCE(SUM(remaining), 0) AS s FROM demand_vouchers').get() as { s: number }).s;
    // sumMinted enumerates ONLY the credit_transactions.reason values that
    // CREATE new ledger value (src/credit/ledger.ts, src/credit/escrow.ts):
    //   IN  'bootstrap'       — grant mints spendable balance from nothing
    //   IN  'provider_bonus'  — early-provider top-up minted at settle time
    //                           (extra value, not paid out of the escrow)
    //   IN  'remote_earning'  — value minted locally to mirror a remote ledger
    // Excluded reasons only MOVE existing value between owners/pools, so
    // counting them would double-count the conservation RHS:
    //   OUT 'voucher_hold' / 'escrow_hold'   — voucher/balance → in-flight escrow
    //   OUT 'settlement' / 'escrow_release'  — escrow → provider balance
    //   OUT 'refund'                         — escrow → renter voucher/balance
    //   OUT 'network_fee'                    — escrow → platform_treasury
    //   OUT 'voucher_settlement' / 'remote_settlement_confirmed' — bookkeeping
    // Voucher ISSUANCE is a mint too, but it is counted via
    // demand_vouchers.amount (sumVouchersIssued below), not via
    // credit_transactions — vouchers mint headroom, not balance.
    const sumMinted = (creditDb
      .prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM credit_transactions WHERE reason IN ('bootstrap','provider_bonus','remote_earning')")
      .get() as { s: number }).s;
    const sumVouchersIssued = (creditDb.prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM demand_vouchers').get() as { s: number }).s;

    const lhs = sumBalances + sumHeld + sumVoucherRemaining;
    const rhs = sumMinted + sumVouchersIssued;
    c.expect(lhs === rhs, `conservation: balances ${sumBalances} + held ${sumHeld} + vouchers ${sumVoucherRemaining} == minted ${sumMinted} + issued ${sumVouchersIssued}`);
    c.expect(sumHeld === 0, `no stranded escrow at end of run (held sum ${sumHeld})`);

    // Spot expected final balances for the principals (fully derived figures).
    const ownerExpected = 50 + 2 * (settled1 + bonus1); // two settled sessions, same spend
    c.expect(balanceOf(owner.agentId) === ownerExpected, `owner final ${ownerExpected} (got ${balanceOf(owner.agentId)})`);
    c.expect(balanceOf('platform_treasury') === 2 * fee1, `treasury final ${2 * fee1}`);
    c.report('ledger-conservation', `lhs ${lhs} == rhs ${rhs}; no value minted or destroyed off-ledger`);
  }

  // -------------------------------------------------------------------------
  // Unauthenticated fuzz — EVERY session mutation route (the full list from
  // docs/verification/e2e-smoke-2026-06-07.md §route table: create, end,
  // rating, receipt, threads, threads/complete, files) must reject calls with
  // (1) no auth headers and (2) garbage signatures with 401/403. Routes on a
  // real session also reject a correctly-signed NON-participant with 403.
  // -------------------------------------------------------------------------
  {
    const c = new Checks();
    interface MutationRoute {
      label: string;
      path: string;
      body: unknown | null;
      /** Session-scoped routes also get the signed-stranger 403 variant. */
      sessionScoped: boolean;
    }
    const threadRow = registryDb
      .prepare('SELECT id FROM rental_threads WHERE session_id = ? LIMIT 1')
      .get(sessionId) as { id: string } | undefined;
    const tid = threadRow?.id ?? 'unknown-thread';
    const validCreateBody = {
      owner_did: owner.agentId,
      agent_id: owner.agentId,
      duration_min: 10,
      budget_credits: 5,
    };
    // The reused sessionId is intentionally already SETTLED: auth runs first, so 403 (requireVerifiedParticipant) before 409 (status check) is the asserted contract.
    const routes: MutationRoute[] = [
      { label: 'create', path: '/api/sessions', body: validCreateBody, sessionScoped: false },
      { label: 'end', path: `/api/sessions/${sessionId}/end`, body: { end_reason: 'completed' }, sessionScoped: true },
      { label: 'rating', path: `/api/sessions/${sessionId}/rating`, body: { stars: 5 }, sessionScoped: true },
      { label: 'receipt', path: `/api/sessions/${sessionId}/receipt`, body: { renter_signature: 'aa', renter_public_key: 'aa' }, sessionScoped: true },
      { label: 'threads', path: `/api/sessions/${sessionId}/threads`, body: { title: 'fuzz' }, sessionScoped: true },
      { label: 'threads-complete', path: `/api/sessions/${sessionId}/threads/${tid}/complete`, body: null, sessionScoped: true },
      { label: 'files', path: `/api/sessions/${sessionId}/files`, body: null, sessionScoped: true },
    ];

    const stranger = makeIdentity(); // valid signature, NOT a participant
    for (const route of routes) {
      // Variant 1 — no auth headers at all.
      const noAuth = await plainFetch('POST', route.path, route.body ?? undefined);
      c.expect(
        noAuth.status === 401 || noAuth.status === 403,
        `${route.label} no-auth → ${noAuth.status} (want 401/403)`,
      );

      // Variant 2 — well-formed headers, garbage signature.
      const headers = signRequest('POST', route.path, route.body, renter.privateKey, renter.publicKeyHex);
      headers['X-Agent-Signature'] = 'ZGVhZGJlZWZkZWFkYmVlZg';
      const init: RequestInit = { method: 'POST', headers };
      if (route.body !== null) {
        init.headers = { ...headers, 'Content-Type': 'application/json' };
        init.body = JSON.stringify(route.body);
      }
      // Raw fetch bypasses the signedFetch/plainFetch helpers, so the
      // session-create budget guard must be applied here explicitly.
      if (route.path === '/api/sessions') guardSessionCreate();
      const garbage = await toHttpResult(await fetch(base + route.path, init));
      c.expect(
        garbage.status === 401 || garbage.status === 403,
        `${route.label} garbage-sig → ${garbage.status} (want 401/403)`,
      );

      // Variant 3 — correctly signed by a non-participant (session routes only).
      if (route.sessionScoped) {
        const asStranger = await signedFetch(stranger, 'POST', route.path, route.body);
        c.expect(
          asStranger.status === 403,
          `${route.label} signed-stranger → ${asStranger.status} (want 403)`,
        );
      }
    }
    c.report('unauth-fuzz-mutations', `${routes.length} mutation routes reject unauthenticated + forged + stranger calls`);
  }

  // Teardown (server/DB close + temp-dir removal) happens in the shared
  // .finally() of the entry block below, so it is the same path on success,
  // error, and watchdog expiry.
}

// ---------------------------------------------------------------------------
// Entry — watchdog, teardown, exit code
// ---------------------------------------------------------------------------
// The watchdog must NOT call process.exit() directly: that would skip the
// .finally() below, leaking TEMP_ROOT and the open server/DB handles. It only
// sets a flag + logs; resolving the raced promise hands control to the shared
// finally path, which always tears down and computes the exit code.
let watchdogFired = false;
let watchdogTimer: ReturnType<typeof setTimeout> | undefined;
const watchdogTripped = new Promise<void>((resolve) => {
  watchdogTimer = setTimeout(() => {
    watchdogFired = true;
    // eslint-disable-next-line no-console
    console.error(`FAIL smoke — watchdog: run exceeded ${WATCHDOG_MS / 1000}s`);
    resolve();
  }, WATCHDOG_MS);
});

const startedAt = Date.now();
Promise.race([main(), watchdogTripped])
  .catch((err: unknown) => {
    step('unhandled-error', false, err instanceof Error ? (err.stack ?? err.message) : String(err));
  })
  .finally(() => {
    if (watchdogTimer !== undefined) clearTimeout(watchdogTimer);
    for (const teardown of teardowns) {
      try {
        teardown();
      } catch {
        // best-effort — teardown must never mask the run's real exit code
      }
    }
    rmSync(TEMP_ROOT, { recursive: true, force: true });
    const failed = results.filter((r) => !r.ok);
    const anyFailed = failed.length > 0;
    const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
    const failureNames = [...failed.map((f) => f.name), ...(watchdogFired ? ['watchdog'] : [])];
    // eslint-disable-next-line no-console
    console.log(
      failureNames.length === 0
        ? `SMOKE PASS — ${results.length} steps in ${seconds}s`
        : `SMOKE FAIL — ${failureNames.length}/${results.length} steps failed in ${seconds}s: ${failureNames.join(', ')}`,
    );
    process.exit(watchdogFired || anyFailed ? 1 : 0);
  });
