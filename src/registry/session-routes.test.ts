/**
 * Smoke tests for v10 rental session REST surface (ADR-022 / ADR-023).
 *
 * Covers the lifecycle endpoints in `session-routes.ts`:
 * create → read → open thread → complete thread → end → outcome → rating →
 * public outcome by share_token.
 *
 * Real-time messaging lives on the WebSocket relay and is tested separately.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { sessionRoutesPlugin } from './session-routes.js';
import { openDatabase } from './store.js';
import { signRequest } from './identity-auth.js';
import { generateKeyPair, signEscrowReceipt } from '../credit/signing.js';
import { deriveAgentId } from '../identity/identity.js';
import { createAgentRecord } from '../identity/agent-identity.js';
import { openCreditDb, getBalance } from '../credit/ledger.js';
import { getEscrowStatus, NETWORK_FEE_RATE } from '../credit/escrow.js';
import { loadSessionConfig } from '../session/session-types.js';

async function buildServer(db: Database.Database): Promise<FastifyInstance> {
  const fastify = Fastify({ logger: false });
  await fastify.register(sessionRoutesPlugin, { registryDb: db });
  await fastify.ready();
  return fastify;
}

// ---------------------------------------------------------------------------
// Signed-identity test fixtures (shared by the verified-participant suites)
// ---------------------------------------------------------------------------

interface SignedAgent {
  keys: ReturnType<typeof generateKeyPair>;
  publicKeyHex: string;
  agentId: string; // bare 16-hex
  displayName: string;
}

/** Generates an Ed25519 keypair and (optionally) registers it in the agents table. */
function makeAgent(
  db: Database.Database | null,
  displayName: string,
  registerAs?: { legacyOwner?: string },
): SignedAgent {
  const keys = generateKeyPair();
  const publicKeyHex = keys.publicKey.toString('hex');
  const agentId = deriveAgentId(publicKeyHex);
  if (db) {
    createAgentRecord(db, {
      agent_id: agentId,
      display_name: displayName,
      public_key: publicKeyHex,
      legacy_owner: registerAs?.legacyOwner ?? null,
    });
  }
  return { keys, publicKeyHex, agentId, displayName };
}

/**
 * Builds the signed identity headers for a request. The signed payload binds
 * method + path + body, so callers must pass the EXACT path (including query
 * string) and body that `server.inject` will send.
 */
function authHeaders(
  agent: SignedAgent,
  method: string,
  path: string,
  body: unknown | null,
): Record<string, string> {
  return signRequest(method, path, body, agent.keys.privateKey, agent.publicKeyHex);
}

/**
 * Inserts a rental session row directly with caller-controlled participant
 * identities. Used by the messages/files suites to seed a session whose
 * `renter_did`/`owner_did` match signed agents, since the message/file routes
 * (ADR-024) now require full Ed25519 signature verification — they are no longer
 * on the legacy unsigned-header path. Returns the new session id.
 */
function insertSessionRow(
  db: Database.Database,
  opts: { id: string; renter_did: string; owner_did: string; agent_id?: string },
): string {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO rental_sessions
      (id, renter_did, owner_did, agent_id, card_id, status, escrow_id,
       duration_min, budget_credits, spent_credits, current_mode,
       created_at, started_at, ended_at, end_reason, outcome_json, share_token)
    VALUES (?, ?, ?, ?, NULL, 'open', NULL, 60, 100, 0, 'direct', ?, ?, NULL, NULL, NULL, ?)
  `).run(
    opts.id,
    opts.renter_did,
    opts.owner_did,
    opts.agent_id ?? 'agent-bgm',
    now,
    now,
    `share-${opts.id}`,
  );
  return opts.id;
}

describe('session-routes — v10 rental session lifecycle', () => {
  let db: Database.Database;
  let server: FastifyInstance;
  let renter: SignedAgent;
  let owner: SignedAgent;

  beforeEach(async () => {
    db = openDatabase(':memory:');
    server = await buildServer(db);
    renter = makeAgent(db, 'renter-agent');
    // Owner is registered with a legacy_owner display name; sessions store that
    // display name as `owner_did` (the real-world capability-card owner string),
    // so the verified-participant check must resolve it back to the owner agent.
    owner = makeAgent(db, 'owner-display-name', { legacyOwner: 'owner-display-name' });
  });

  afterEach(async () => {
    await server.close();
    db.close();
  });

  /**
   * Creates a session signed as the renter. `renter_did` is derived from the
   * signature (body value is ignored by the server); `owner_did` is stored as
   * the owner's display name to exercise the §2.4 mapping.
   */
  async function createSession(
    overrides: Partial<{ agent_id: string; duration_min: number; budget_credits: number; current_mode: string }> = {},
  ): Promise<{ session_id: string; share_token: string }> {
    const body = {
      owner_did: owner.displayName,
      agent_id: overrides.agent_id ?? 'agent-bgm',
      duration_min: overrides.duration_min ?? 60,
      budget_credits: overrides.budget_credits ?? 100,
      ...(overrides.current_mode ? { current_mode: overrides.current_mode } : {}),
    };
    const res = await server.inject({
      method: 'POST',
      url: '/api/sessions',
      headers: authHeaders(renter, 'POST', '/api/sessions', body),
      payload: body,
    });
    expect(res.statusCode).toBe(201);
    return res.json() as { session_id: string; share_token: string };
  }

  it('creates a session and returns id + share_token + relay_url', async () => {
    const body = {
      owner_did: owner.displayName,
      agent_id: 'agent-bgm',
      duration_min: 60,
      budget_credits: 100,
    };
    const res = await server.inject({
      method: 'POST',
      url: '/api/sessions',
      headers: authHeaders(renter, 'POST', '/api/sessions', body),
      payload: body,
    });

    expect(res.statusCode).toBe(201);
    const json = res.json() as { session_id: string; share_token: string; relay_url: string; status: string };
    expect(json.session_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(json.share_token).toMatch(/^[0-9a-f-]{36}$/);
    expect(json.relay_url).toBe('/ws');
    expect(json.status).toBe('open');
  });

  it('rejects session creation without a verified identity (401)', async () => {
    const res = await server.inject({
      method: 'POST',
      url: '/api/sessions',
      payload: {
        renter_did: 'did:key:renter', owner_did: owner.displayName,
        agent_id: 'agent-bgm', duration_min: 60, budget_credits: 100,
      },
    });
    expect(res.statusCode).toBe(401);
  });

  it('binds renter_did to the verified caller, ignoring a body-supplied renter_did', async () => {
    const body = {
      renter_did: 'did:key:IMPOSTER', // must be ignored
      owner_did: owner.displayName,
      agent_id: 'agent-bgm', duration_min: 60, budget_credits: 100,
    };
    const create = await server.inject({
      method: 'POST',
      url: '/api/sessions',
      headers: authHeaders(renter, 'POST', '/api/sessions', body),
      payload: body,
    });
    const { session_id } = create.json() as { session_id: string };

    const read = await server.inject({
      method: 'GET',
      url: `/api/sessions/${session_id}`,
      headers: authHeaders(renter, 'GET', `/api/sessions/${session_id}`, null),
    });
    const session = read.json() as { renter_did: string };
    expect(session.renter_did).toBe(renter.agentId);
    expect(session.renter_did).not.toBe('did:key:IMPOSTER');
  });

  it('reads back a created session via GET /api/sessions/:id (verified participant)', async () => {
    const { session_id } = await createSession({ duration_min: 30, budget_credits: 50, current_mode: 'proxy' });

    const read = await server.inject({
      method: 'GET',
      url: `/api/sessions/${session_id}`,
      headers: authHeaders(renter, 'GET', `/api/sessions/${session_id}`, null),
    });
    expect(read.statusCode).toBe(200);
    const body = read.json() as Record<string, unknown>;
    expect(body.id).toBe(session_id);
    expect(body.status).toBe('open');
    expect(body.duration_min).toBe(30);
    expect(body.budget_credits).toBe(50);
    expect(body.current_mode).toBe('proxy');
    // owner_did is now stored as the owner's CANONICAL 16-hex agentId at create
    // time (§2.4 option 1), resolved from the display name the Hub sent.
    expect(body.participants).toEqual([
      { did: renter.agentId, role: 'renter_human' },
      { did: owner.agentId, role: 'rented_agent' },
    ]);
    expect(body.threads).toEqual([]);
  });

  it('lets the OWNER read a session even though owner_did is a display name (§2.4 mapping)', async () => {
    const { session_id } = await createSession();

    const read = await server.inject({
      method: 'GET',
      url: `/api/sessions/${session_id}`,
      headers: authHeaders(owner, 'GET', `/api/sessions/${session_id}`, null),
    });
    expect(read.statusCode).toBe(200);
    expect((read.json() as { id: string }).id).toBe(session_id);
  });

  it('rejects a non-participant reader with 403', async () => {
    const { session_id } = await createSession();
    const stranger = makeAgent(db, 'stranger-agent');

    const read = await server.inject({
      method: 'GET',
      url: `/api/sessions/${session_id}`,
      headers: authHeaders(stranger, 'GET', `/api/sessions/${session_id}`, null),
    });
    expect(read.statusCode).toBe(403);
  });

  it('rejects an unauthenticated read with 401', async () => {
    const { session_id } = await createSession();
    const read = await server.inject({ method: 'GET', url: `/api/sessions/${session_id}` });
    expect(read.statusCode).toBe(401);
  });

  it('returns 404 for unknown session when authenticated', async () => {
    const missingId = '00000000-0000-0000-0000-000000000000';
    const res = await server.inject({
      method: 'GET',
      url: `/api/sessions/${missingId}`,
      headers: authHeaders(renter, 'GET', `/api/sessions/${missingId}`, null),
    });
    expect(res.statusCode).toBe(404);
  });

  it('opens and completes a task thread, surfacing it in session reads', async () => {
    const { session_id } = await createSession();

    const threadBody = { title: '室內工作室 BGM', description: '3 個變奏，BPM 70' };
    const openThread = await server.inject({
      method: 'POST',
      url: `/api/sessions/${session_id}/threads`,
      headers: authHeaders(renter, 'POST', `/api/sessions/${session_id}/threads`, threadBody),
      payload: threadBody,
    });
    expect(openThread.statusCode).toBe(201);
    const { thread_id } = openThread.json() as { thread_id: string };

    const beforeComplete = await server.inject({
      method: 'GET',
      url: `/api/sessions/${session_id}`,
      headers: authHeaders(renter, 'GET', `/api/sessions/${session_id}`, null),
    });
    const beforeBody = beforeComplete.json() as { threads: Array<{ id: string; status: string }> };
    expect(beforeBody.threads).toHaveLength(1);
    expect(beforeBody.threads[0].status).toBe('in_progress');

    const completePath = `/api/sessions/${session_id}/threads/${thread_id}/complete`;
    const complete = await server.inject({
      method: 'POST',
      url: completePath,
      headers: authHeaders(renter, 'POST', completePath, null),
    });
    expect(complete.statusCode).toBe(200);

    const afterComplete = await server.inject({
      method: 'GET',
      url: `/api/sessions/${session_id}`,
      headers: authHeaders(renter, 'GET', `/api/sessions/${session_id}`, null),
    });
    const afterBody = afterComplete.json() as { threads: Array<{ id: string; status: string; completed_at: string | null }> };
    expect(afterBody.threads[0].status).toBe('completed');
    expect(afterBody.threads[0].completed_at).toBeTruthy();
  });

  it('ends a session and produces an outcome page accessible via share_token (no auth)', async () => {
    const { session_id, share_token } = await createSession();

    // Open + complete a thread so the outcome has a deliverable
    const threadBody = { title: 'task 1' };
    const t = await server.inject({
      method: 'POST',
      url: `/api/sessions/${session_id}/threads`,
      headers: authHeaders(renter, 'POST', `/api/sessions/${session_id}/threads`, threadBody),
      payload: threadBody,
    });
    const { thread_id } = t.json() as { thread_id: string };
    const completePath = `/api/sessions/${session_id}/threads/${thread_id}/complete`;
    await server.inject({
      method: 'POST',
      url: completePath,
      headers: authHeaders(renter, 'POST', completePath, null),
    });

    const endBody = { end_reason: 'completed' };
    const end = await server.inject({
      method: 'POST',
      url: `/api/sessions/${session_id}/end`,
      headers: authHeaders(renter, 'POST', `/api/sessions/${session_id}/end`, endBody),
      payload: endBody,
    });
    expect(end.statusCode).toBe(200);
    const outcome = end.json() as {
      outcome: { summary: { tasks_done: number; credit_used: number; credit_refunded: number } };
    };
    expect(outcome.outcome.summary.tasks_done).toBe(1);
    // Completing one task records the per-task charge (T4). With no credit ledger
    // wired up here, the outcome falls back to budget-minus-spent on the column:
    // a 100-credit budget with one PER_TASK_RATE charge → used = rate, refunded = 100 - rate.
    const perTaskRate = loadSessionConfig().pricing.per_task_base_rate;
    expect(outcome.outcome.summary.credit_used).toBe(perTaskRate);
    expect(outcome.outcome.summary.credit_refunded).toBe(100 - perTaskRate);

    // Public outcome read by share_token — NO auth required (BY DESIGN, ADR-024)
    const publicOutcome = await server.inject({ method: 'GET', url: `/o/${share_token}` });
    expect(publicOutcome.statusCode).toBe(200);
    const publicBody = publicOutcome.json() as { share_token: string; threads: unknown[] };
    expect(publicBody.share_token).toBe(share_token);
    expect(publicBody.threads).toHaveLength(1);
  });

  it('redacts renter free-text thread title/description on the public outcome but keeps it for verified participants (Gap #2, ADR-024)', async () => {
    const { session_id, share_token } = await createSession();

    // Renter-authored free text — this is task content, NOT a boundary fact.
    const secretTitle = 'Summarize the Q3 market brief';
    const secretDesc = 'Internal task description: pull the confidential Q3 numbers';
    const threadBody = { title: secretTitle, description: secretDesc };
    const t = await server.inject({
      method: 'POST',
      url: `/api/sessions/${session_id}/threads`,
      headers: authHeaders(renter, 'POST', `/api/sessions/${session_id}/threads`, threadBody),
      payload: threadBody,
    });
    const { thread_id } = t.json() as { thread_id: string };
    const completePath = `/api/sessions/${session_id}/threads/${thread_id}/complete`;
    await server.inject({
      method: 'POST',
      url: completePath,
      headers: authHeaders(renter, 'POST', completePath, null),
    });

    await server.inject({
      method: 'POST',
      url: `/api/sessions/${session_id}/end`,
      headers: authHeaders(renter, 'POST', `/api/sessions/${session_id}/end`, { end_reason: 'completed' }),
      payload: { end_reason: 'completed' },
    });

    // Public surface: count + status preserved, free text stripped.
    const publicOutcome = await server.inject({ method: 'GET', url: `/o/${share_token}` });
    expect(publicOutcome.statusCode).toBe(200);
    const publicRaw = publicOutcome.body; // raw JSON string — probe for verbatim leak
    expect(publicRaw).not.toContain(secretTitle);
    expect(publicRaw).not.toContain(secretDesc);
    const publicBody = publicOutcome.json() as {
      threads: Array<{ title: string; description: string; status: string }>;
    };
    expect(publicBody.threads).toHaveLength(1);
    expect(publicBody.threads[0].status).toBe('completed');
    expect(publicBody.threads[0].title).toBe('');
    expect(publicBody.threads[0].description).toBe('');

    // Authenticated participant surface: full detail retained.
    const outcomePath = `/api/sessions/${session_id}/outcome`;
    const authed = await server.inject({
      method: 'GET',
      url: outcomePath,
      headers: authHeaders(renter, 'GET', outcomePath, null),
    });
    expect(authed.statusCode).toBe(200);
    const authedBody = authed.json() as {
      threads: Array<{ title: string; description: string }>;
    };
    expect(authedBody.threads[0].title).toBe(secretTitle);
    expect(authedBody.threads[0].description).toBe(secretDesc);
  });

  it('rejects double end with 409', async () => {
    const { session_id } = await createSession();

    const endPath = `/api/sessions/${session_id}/end`;
    await server.inject({
      method: 'POST', url: endPath,
      headers: authHeaders(renter, 'POST', endPath, {}), payload: {},
    });
    const second = await server.inject({
      method: 'POST', url: endPath,
      headers: authHeaders(renter, 'POST', endPath, {}), payload: {},
    });
    expect(second.statusCode).toBe(409);
  });

  it('accepts a renter rating after session ends and binds rater_did to the caller', async () => {
    const { session_id } = await createSession();
    const endPath = `/api/sessions/${session_id}/end`;
    await server.inject({
      method: 'POST', url: endPath,
      headers: authHeaders(renter, 'POST', endPath, {}), payload: {},
    });

    const ratePath = `/api/sessions/${session_id}/rating`;
    // Body carries a spoofed rater_did that must be ignored.
    const rateBody = { rater_did: 'did:key:SOMEONE_ELSE', stars: 4, comment: '不錯' };
    const rate = await server.inject({
      method: 'POST',
      url: ratePath,
      headers: authHeaders(renter, 'POST', ratePath, rateBody),
      payload: rateBody,
    });
    expect(rate.statusCode).toBe(201);

    // The persisted rating must be attributed to the verified renter, never the
    // body-supplied value (§2.5 rating-spoofing fix).
    const stored = db
      .prepare('SELECT rater_did FROM rental_ratings WHERE session_id = ?')
      .get(session_id) as { rater_did: string } | undefined;
    expect(stored?.rater_did).toBe(renter.agentId);
    expect(stored?.rater_did).not.toBe('did:key:SOMEONE_ELSE');
  });

  it('rejects a rating from the OWNER (renter-only, 403)', async () => {
    const { session_id } = await createSession();
    const endPath = `/api/sessions/${session_id}/end`;
    await server.inject({
      method: 'POST', url: endPath,
      headers: authHeaders(renter, 'POST', endPath, {}), payload: {},
    });

    const ratePath = `/api/sessions/${session_id}/rating`;
    const rateBody = { stars: 5 };
    const rate = await server.inject({
      method: 'POST',
      url: ratePath,
      headers: authHeaders(owner, 'POST', ratePath, rateBody),
      payload: rateBody,
    });
    expect(rate.statusCode).toBe(403);
  });

  it('scopes thread-complete to its own session (cross-session bug fix)', async () => {
    // Session A owns the thread.
    const a = await createSession();
    const threadBody = { title: 'A task' };
    const open = await server.inject({
      method: 'POST',
      url: `/api/sessions/${a.session_id}/threads`,
      headers: authHeaders(renter, 'POST', `/api/sessions/${a.session_id}/threads`, threadBody),
      payload: threadBody,
    });
    const { thread_id } = open.json() as { thread_id: string };

    // Session B is a second, unrelated session of the same renter.
    const b = await createSession();

    // Completing A's thread via session B's route must 404 — the thread is not
    // in session B (previously this leaked across sessions, inflating tasks_done).
    const wrongPath = `/api/sessions/${b.session_id}/threads/${thread_id}/complete`;
    const wrong = await server.inject({
      method: 'POST',
      url: wrongPath,
      headers: authHeaders(renter, 'POST', wrongPath, null),
    });
    expect(wrong.statusCode).toBe(404);

    // The thread must still be in_progress.
    const readA = await server.inject({
      method: 'GET',
      url: `/api/sessions/${a.session_id}`,
      headers: authHeaders(renter, 'GET', `/api/sessions/${a.session_id}`, null),
    });
    const threadsA = (readA.json() as { threads: Array<{ id: string; status: string }> }).threads;
    expect(threadsA[0].status).toBe('in_progress');

    // Completing via the correct session route succeeds.
    const rightPath = `/api/sessions/${a.session_id}/threads/${thread_id}/complete`;
    const right = await server.inject({
      method: 'POST',
      url: rightPath,
      headers: authHeaders(renter, 'POST', rightPath, null),
    });
    expect(right.statusCode).toBe(200);
  });

  it('rejects an unauthenticated outcome read (401) but serves a verified participant', async () => {
    const { session_id } = await createSession();
    const endPath = `/api/sessions/${session_id}/end`;
    await server.inject({
      method: 'POST', url: endPath,
      headers: authHeaders(renter, 'POST', endPath, {}), payload: {},
    });

    const unauth = await server.inject({ method: 'GET', url: `/api/sessions/${session_id}/outcome` });
    expect(unauth.statusCode).toBe(401);

    const outcomePath = `/api/sessions/${session_id}/outcome`;
    const ok = await server.inject({
      method: 'GET',
      url: outcomePath,
      headers: authHeaders(owner, 'GET', outcomePath, null),
    });
    expect(ok.statusCode).toBe(200);
  });

  it('returns 404 for unknown share_token', async () => {
    const res = await server.inject({ method: 'GET', url: '/o/00000000-0000-0000-0000-000000000000' });
    expect(res.statusCode).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// v10 Money loop (T3) — escrow hold on session create
// ---------------------------------------------------------------------------

describe('session-routes — escrow hold on create (T3)', () => {
  let db: Database.Database;
  let creditDb: Database.Database;
  let server: FastifyInstance;
  let renter: SignedAgent;
  let owner: SignedAgent;

  /** Directly funds a renter's ledger balance under their canonical agentId. */
  function fundRenter(agentId: string, balance: number): void {
    const now = new Date().toISOString();
    creditDb
      .prepare('INSERT OR REPLACE INTO credit_balances (owner, balance, updated_at) VALUES (?, ?, ?)')
      .run(agentId, balance, now);
  }

  beforeEach(async () => {
    db = openDatabase(':memory:');
    creditDb = openCreditDb(':memory:');
    const fastify = Fastify({ logger: false });
    await fastify.register(sessionRoutesPlugin, { registryDb: db, creditDb });
    await fastify.ready();
    server = fastify;

    renter = makeAgent(db, 'renter-agent');
    owner = makeAgent(db, 'owner-display-name', { legacyOwner: 'owner-display-name' });
  });

  afterEach(async () => {
    await server.close();
    db.close();
    creditDb.close();
  });

  async function createSession(
    budget: number,
  ): Promise<{ res: Awaited<ReturnType<FastifyInstance['inject']>>; body: { owner_did: string; agent_id: string; duration_min: number; budget_credits: number } }> {
    const body = {
      owner_did: owner.displayName,
      agent_id: 'agent-bgm',
      duration_min: 60,
      budget_credits: budget,
    };
    const res = await server.inject({
      method: 'POST',
      url: '/api/sessions',
      headers: authHeaders(renter, 'POST', '/api/sessions', body),
      payload: body,
    });
    return { res, body };
  }

  it('holds the budget in escrow, stores escrow_id, and activates the session', async () => {
    fundRenter(renter.agentId, 500);

    const { res } = await createSession(100);
    expect(res.statusCode).toBe(201);
    const json = res.json() as { session_id: string; status: string };
    // The escrow holds → session is active + clock starts.
    expect(json.status).toBe('active');

    // Renter balance is debited by the full held budget.
    const balanceRow = creditDb
      .prepare('SELECT balance FROM credit_balances WHERE owner = ?')
      .get(renter.agentId) as { balance: number };
    expect(balanceRow.balance).toBe(400);

    // The row persists a non-NULL escrow_id and started_at.
    const row = db
      .prepare('SELECT escrow_id, status, started_at FROM rental_sessions WHERE id = ?')
      .get(json.session_id) as { escrow_id: string | null; status: string; started_at: string | null };
    expect(row.escrow_id).toBeTruthy();
    expect(row.status).toBe('active');
    expect(row.started_at).toBeTruthy();

    // The escrow exists in the ledger, held under the renter's canonical agentId.
    const escrow = getEscrowStatus(creditDb, row.escrow_id!);
    expect(escrow).not.toBeNull();
    expect(escrow!.amount).toBe(100);
    expect(escrow!.status).toBe('held');
    expect(escrow!.owner).toBe(renter.agentId);
  });

  it('returns 402 when the renter cannot fund the session budget', async () => {
    fundRenter(renter.agentId, 30); // less than the 100-credit budget

    const { res } = await createSession(100);
    expect(res.statusCode).toBe(402);

    // No session row may be left behind (hold-before-insert ordering).
    const count = db
      .prepare('SELECT COUNT(*) AS n FROM rental_sessions')
      .get() as { n: number };
    expect(count.n).toBe(0);

    // No escrow may orphan in the ledger either.
    const escrowCount = creditDb
      .prepare('SELECT COUNT(*) AS n FROM credit_escrow')
      .get() as { n: number };
    expect(escrowCount.n).toBe(0);

    // Renter balance is untouched.
    const balanceRow = creditDb
      .prepare('SELECT balance FROM credit_balances WHERE owner = ?')
      .get(renter.agentId) as { balance: number };
    expect(balanceRow.balance).toBe(30);
  });

  it('keeps the no-money behavior when no credit DB is wired up', async () => {
    // Re-register the plugin on a registry-only server (no creditDb).
    await server.close();
    const noMoneyServer = Fastify({ logger: false });
    await noMoneyServer.register(sessionRoutesPlugin, { registryDb: db });
    await noMoneyServer.ready();

    const body = {
      owner_did: owner.displayName,
      agent_id: 'agent-bgm',
      duration_min: 60,
      budget_credits: 100,
    };
    const res = await noMoneyServer.inject({
      method: 'POST',
      url: '/api/sessions',
      headers: authHeaders(renter, 'POST', '/api/sessions', body),
      payload: body,
    });
    expect(res.statusCode).toBe(201);
    const json = res.json() as { session_id: string; status: string };
    // Without a ledger the session opens as 'open' with no escrow.
    expect(json.status).toBe('open');

    const row = db
      .prepare('SELECT escrow_id, status, started_at FROM rental_sessions WHERE id = ?')
      .get(json.session_id) as { escrow_id: string | null; status: string; started_at: string | null };
    expect(row.escrow_id).toBeNull();
    expect(row.status).toBe('open');
    expect(row.started_at).toBeNull();

    await noMoneyServer.close();
    // Re-open `server` so the afterEach close() does not double-close the same
    // instance (the original `server` was already closed above).
    server = Fastify({ logger: false });
    await server.ready();
  });

  it('stores owner_did as the owner canonical agentId (§2.4 option 1)', async () => {
    fundRenter(renter.agentId, 500);

    const { res } = await createSession(50);
    const { session_id } = res.json() as { session_id: string };

    const row = db
      .prepare('SELECT owner_did FROM rental_sessions WHERE id = ?')
      .get(session_id) as { owner_did: string };
    // The Hub sent the owner display name; it must be resolved to the owner's
    // canonical 16-hex agentId at create time.
    expect(row.owner_did).toBe(owner.agentId);

    // The owner can still read the session (verified-participant compare matches
    // the canonical agentId directly now).
    const read = await server.inject({
      method: 'GET',
      url: `/api/sessions/${session_id}`,
      headers: authHeaders(owner, 'GET', `/api/sessions/${session_id}`, null),
    });
    expect(read.statusCode).toBe(200);
  });
});

// ---------------------------------------------------------------------------
// v10 Money loop (T4) — record spend on thread-complete, settle/refund on end
// ---------------------------------------------------------------------------

describe('session-routes — money loop: spend + settle + refund (T4)', () => {
  let db: Database.Database;
  let creditDb: Database.Database;
  let server: FastifyInstance;
  let renter: SignedAgent;
  let owner: SignedAgent;

  /** Per-task charge configured for the rental money loop. */
  const PER_TASK_RATE = loadSessionConfig().pricing.per_task_base_rate;

  /** Directly funds a renter's ledger balance under their canonical agentId. */
  function fundRenter(agentId: string, balance: number): void {
    const now = new Date().toISOString();
    creditDb
      .prepare('INSERT OR REPLACE INTO credit_balances (owner, balance, updated_at) VALUES (?, ?, ?)')
      .run(agentId, balance, now);
  }

  beforeEach(async () => {
    db = openDatabase(':memory:');
    creditDb = openCreditDb(':memory:');
    const fastify = Fastify({ logger: false });
    await fastify.register(sessionRoutesPlugin, { registryDb: db, creditDb });
    await fastify.ready();
    server = fastify;

    renter = makeAgent(db, 'renter-agent');
    owner = makeAgent(db, 'owner-display-name', { legacyOwner: 'owner-display-name' });
  });

  afterEach(async () => {
    await server.close();
    db.close();
    creditDb.close();
  });

  async function createSession(budget: number): Promise<{ session_id: string; share_token: string }> {
    const body = {
      owner_did: owner.displayName,
      agent_id: 'agent-bgm',
      duration_min: 60,
      budget_credits: budget,
    };
    const res = await server.inject({
      method: 'POST',
      url: '/api/sessions',
      headers: authHeaders(renter, 'POST', '/api/sessions', body),
      payload: body,
    });
    expect(res.statusCode).toBe(201);
    return res.json() as { session_id: string; share_token: string };
  }

  async function openThread(sessionId: string): Promise<string> {
    const threadBody = { title: 'task' };
    const t = await server.inject({
      method: 'POST',
      url: `/api/sessions/${sessionId}/threads`,
      headers: authHeaders(renter, 'POST', `/api/sessions/${sessionId}/threads`, threadBody),
      payload: threadBody,
    });
    expect(t.statusCode).toBe(201);
    return (t.json() as { thread_id: string }).thread_id;
  }

  async function completeThread(sessionId: string, threadId: string): Promise<number> {
    const path = `/api/sessions/${sessionId}/threads/${threadId}/complete`;
    const res = await server.inject({
      method: 'POST',
      url: path,
      headers: authHeaders(renter, 'POST', path, null),
    });
    return res.statusCode;
  }

  function spentCredits(sessionId: string): number {
    return (
      db.prepare('SELECT spent_credits FROM rental_sessions WHERE id = ?').get(sessionId) as {
        spent_credits: number;
      }
    ).spent_credits;
  }

  it('records spent_credits per completed task in the persisted DB column', async () => {
    fundRenter(renter.agentId, 500);
    const { session_id } = await createSession(100);
    expect(spentCredits(session_id)).toBe(0);

    const t1 = await openThread(session_id);
    expect(await completeThread(session_id, t1)).toBe(200);
    expect(spentCredits(session_id)).toBe(PER_TASK_RATE);

    const t2 = await openThread(session_id);
    expect(await completeThread(session_id, t2)).toBe(200);
    expect(spentCredits(session_id)).toBe(PER_TASK_RATE * 2);
  });

  it('does not charge again when completing an already-completed thread', async () => {
    fundRenter(renter.agentId, 500);
    const { session_id } = await createSession(100);
    const t1 = await openThread(session_id);

    expect(await completeThread(session_id, t1)).toBe(200);
    expect(spentCredits(session_id)).toBe(PER_TASK_RATE);

    // Re-completing the same thread is a no-op (404) — and must NOT charge again.
    expect(await completeThread(session_id, t1)).toBe(404);
    expect(spentCredits(session_id)).toBe(PER_TASK_RATE);
  });

  it('clamps spent_credits to the budget no matter how many tasks complete', async () => {
    // Budget exactly covers two tasks; a third must not push spend past budget.
    fundRenter(renter.agentId, 500);
    const budget = PER_TASK_RATE * 2;
    const { session_id } = await createSession(budget);

    for (let i = 0; i < 3; i += 1) {
      const tid = await openThread(session_id);
      expect(await completeThread(session_id, tid)).toBe(200);
    }
    expect(spentCredits(session_id)).toBe(budget);
  });

  it('runs the full money loop: create(hold) → complete(spend) → end(settle) and the ledger balances match', async () => {
    const RENTER_START = 500;
    const BUDGET = 100;
    fundRenter(renter.agentId, RENTER_START);

    // create → hold the full budget in escrow
    const { session_id, share_token } = await createSession(BUDGET);
    expect(getBalance(creditDb, renter.agentId)).toBe(RENTER_START - BUDGET); // 400 held

    // complete two tasks → spend 2 * PER_TASK_RATE
    const t1 = await openThread(session_id);
    await completeThread(session_id, t1);
    const t2 = await openThread(session_id);
    await completeThread(session_id, t2);

    const spent = PER_TASK_RATE * 2;
    expect(spentCredits(session_id)).toBe(spent);

    // Expected split from settleEscrowPartial(spent):
    const fee = Math.floor(spent * NETWORK_FEE_RATE);
    const providerNet = spent - fee;
    const refund = BUDGET - spent;

    // end → settle spent to provider, refund remainder to renter
    const endBody = { end_reason: 'completed' };
    const end = await server.inject({
      method: 'POST',
      url: `/api/sessions/${session_id}/end`,
      headers: authHeaders(renter, 'POST', `/api/sessions/${session_id}/end`, endBody),
      payload: endBody,
    });
    expect(end.statusCode).toBe(200);

    // Outcome reports the TRUE split (credit_used = renter-charged gross = net + fee).
    const outcome = end.json() as {
      outcome: { summary: { credit_used: number; credit_refunded: number; tasks_done: number } };
    };
    expect(outcome.outcome.summary.tasks_done).toBe(2);
    expect(outcome.outcome.summary.credit_used).toBe(providerNet + fee); // == spent
    expect(outcome.outcome.summary.credit_refunded).toBe(refund);
    // Truthfulness invariant: charged + refunded === budget.
    expect(outcome.outcome.summary.credit_used + outcome.outcome.summary.credit_refunded).toBe(BUDGET);

    // Status flips to 'settled' once money finalizes.
    const finalStatus = (
      db.prepare('SELECT status FROM rental_sessions WHERE id = ?').get(session_id) as { status: string }
    ).status;
    expect(finalStatus).toBe('settled');

    // --- Ledger balance reconciliation ---
    // Renter: started 500, held 100, refunded `refund` → 500 - 100 + refund.
    expect(getBalance(creditDb, renter.agentId)).toBe(RENTER_START - BUDGET + refund);

    // Provider settlement transaction is exactly the net amount (bonus is a
    // separate transaction funded from treasury, asserted independently below).
    const settlementTxn = creditDb
      .prepare(
        "SELECT amount FROM credit_transactions WHERE owner = ? AND reason = 'settlement'",
      )
      .get(owner.agentId) as { amount: number } | undefined;
    expect(settlementTxn?.amount).toBe(providerNet);

    // Treasury collected exactly the network fee (taken on the spent portion).
    const feeTxn = creditDb
      .prepare(
        "SELECT amount FROM credit_transactions WHERE owner = 'platform_treasury' AND reason = 'network_fee'",
      )
      .get() as { amount: number } | undefined;
    expect(feeTxn?.amount).toBe(fee);

    // Conservation across the whole loop (bonus-independent):
    // budget held = provider net + treasury fee + renter refund.
    expect(providerNet + fee + refund).toBe(BUDGET);

    // Provider's resulting balance is at least the net settlement (plus any
    // first-provider bonus the ledger adds on top).
    expect(getBalance(creditDb, owner.agentId)).toBeGreaterThanOrEqual(providerNet);

    // Public outcome by share_token reflects the same truthful split.
    const publicOutcome = await server.inject({ method: 'GET', url: `/o/${share_token}` });
    expect(publicOutcome.statusCode).toBe(200);
    const publicBody = publicOutcome.json() as {
      summary: { credit_used: number; credit_refunded: number };
    };
    expect(publicBody.summary.credit_used).toBe(spent);
    expect(publicBody.summary.credit_refunded).toBe(refund);
  });

  it('end-without-spend refunds the full budget to the renter (release semantics)', async () => {
    const RENTER_START = 300;
    const BUDGET = 80;
    fundRenter(renter.agentId, RENTER_START);

    const { session_id } = await createSession(BUDGET);
    expect(getBalance(creditDb, renter.agentId)).toBe(RENTER_START - BUDGET); // held

    // No tasks completed → spent_credits stays 0.
    expect(spentCredits(session_id)).toBe(0);

    const end = await server.inject({
      method: 'POST',
      url: `/api/sessions/${session_id}/end`,
      headers: authHeaders(renter, 'POST', `/api/sessions/${session_id}/end`, {}),
      payload: {},
    });
    expect(end.statusCode).toBe(200);
    const outcome = end.json() as {
      outcome: { summary: { credit_used: number; credit_refunded: number } };
    };
    expect(outcome.outcome.summary.credit_used).toBe(0);
    expect(outcome.outcome.summary.credit_refunded).toBe(BUDGET);

    // Renter made whole — full budget refunded.
    expect(getBalance(creditDb, renter.agentId)).toBe(RENTER_START);
    // Provider received nothing, no fee collected.
    expect(getBalance(creditDb, owner.agentId)).toBe(0);
    expect(getBalance(creditDb, 'platform_treasury')).toBe(0);

    // Zero-spend escrow finalizes as 'released'.
    const row = db
      .prepare('SELECT status, escrow_id FROM rental_sessions WHERE id = ?')
      .get(session_id) as { status: string; escrow_id: string };
    expect(row.status).toBe('settled');
    expect(getEscrowStatus(creditDb, row.escrow_id)?.status).toBe('released');
  });

  it('rejects a double end with 409 and settles the escrow exactly once', async () => {
    fundRenter(renter.agentId, 500);
    const BUDGET = 100;
    const { session_id } = await createSession(BUDGET);

    const t1 = await openThread(session_id);
    await completeThread(session_id, t1);
    const spent = PER_TASK_RATE;
    const refund = BUDGET - spent;

    const endPath = `/api/sessions/${session_id}/end`;
    const first = await server.inject({
      method: 'POST', url: endPath,
      headers: authHeaders(renter, 'POST', endPath, {}), payload: {},
    });
    expect(first.statusCode).toBe(200);

    const renterAfterFirst = getBalance(creditDb, renter.agentId);
    const providerAfterFirst = getBalance(creditDb, owner.agentId);

    // Second end → 409, NO additional settlement.
    const second = await server.inject({
      method: 'POST', url: endPath,
      headers: authHeaders(renter, 'POST', endPath, {}), payload: {},
    });
    expect(second.statusCode).toBe(409);

    // Balances are unchanged by the rejected second end.
    expect(getBalance(creditDb, renter.agentId)).toBe(renterAfterFirst);
    expect(getBalance(creditDb, owner.agentId)).toBe(providerAfterFirst);

    // Exactly one settlement transaction was recorded for the provider.
    const settlementCount = creditDb
      .prepare(
        "SELECT COUNT(*) AS n FROM credit_transactions WHERE owner = ? AND reason = 'settlement'",
      )
      .get(owner.agentId) as { n: number };
    expect(settlementCount.n).toBe(1);

    // Exactly one refund transaction was recorded for the renter.
    const refundCount = creditDb
      .prepare(
        "SELECT COUNT(*) AS n FROM credit_transactions WHERE owner = ? AND reason = 'refund'",
      )
      .get(renter.agentId) as { n: number };
    expect(refundCount.n).toBe(1);

    const refundTxn = creditDb
      .prepare(
        "SELECT amount FROM credit_transactions WHERE owner = ? AND reason = 'refund'",
      )
      .get(renter.agentId) as { amount: number };
    expect(refundTxn.amount).toBe(refund);
  });

  it('keeps the no-money "closed" path when no credit DB is wired up', async () => {
    // Registry-only server: no creditDb → no escrow, no settle, status 'closed'.
    const noMoneyServer = Fastify({ logger: false });
    await noMoneyServer.register(sessionRoutesPlugin, { registryDb: db });
    await noMoneyServer.ready();

    const body = {
      owner_did: owner.displayName,
      agent_id: 'agent-bgm',
      duration_min: 60,
      budget_credits: 100,
    };
    const create = await noMoneyServer.inject({
      method: 'POST',
      url: '/api/sessions',
      headers: authHeaders(renter, 'POST', '/api/sessions', body),
      payload: body,
    });
    const { session_id } = create.json() as { session_id: string };

    // Complete a task — spent_credits still tracks even without money.
    const threadBody = { title: 'task' };
    const t = await noMoneyServer.inject({
      method: 'POST',
      url: `/api/sessions/${session_id}/threads`,
      headers: authHeaders(renter, 'POST', `/api/sessions/${session_id}/threads`, threadBody),
      payload: threadBody,
    });
    const { thread_id } = t.json() as { thread_id: string };
    const completePath = `/api/sessions/${session_id}/threads/${thread_id}/complete`;
    await noMoneyServer.inject({
      method: 'POST', url: completePath,
      headers: authHeaders(renter, 'POST', completePath, null),
    });

    const end = await noMoneyServer.inject({
      method: 'POST',
      url: `/api/sessions/${session_id}/end`,
      headers: authHeaders(renter, 'POST', `/api/sessions/${session_id}/end`, {}),
      payload: {},
    });
    expect(end.statusCode).toBe(200);

    const row = db
      .prepare('SELECT status FROM rental_sessions WHERE id = ?')
      .get(session_id) as { status: string };
    // No ledger → 'closed', not 'settled'.
    expect(row.status).toBe('closed');

    // The outcome falls back to budget-minus-spent arithmetic on the column.
    const outcome = end.json() as {
      outcome: { summary: { credit_used: number; credit_refunded: number } };
    };
    expect(outcome.outcome.summary.credit_used).toBe(PER_TASK_RATE);
    expect(outcome.outcome.summary.credit_refunded).toBe(100 - PER_TASK_RATE);

    await noMoneyServer.close();
  });
});

// ---------------------------------------------------------------------------
// v10 Phase 2 — paginated messages + multipart files (B0 unit)
// ---------------------------------------------------------------------------

describe('session-routes — paginated messages', () => {
  let db: Database.Database;
  let server: FastifyInstance;
  let renter: SignedAgent;
  let owner: SignedAgent;
  let stranger: SignedAgent;

  beforeEach(async () => {
    db = openDatabase(':memory:');
    const fastify = Fastify({ logger: false });
    await fastify.register(sessionRoutesPlugin, { registryDb: db });
    await fastify.ready();
    server = fastify;

    // ADR-024: the transcript is content, so the route now requires Ed25519
    // signature verification. Register signed participants; the owner stores its
    // legacy_owner display name in `owner_did` (mirrors the lifecycle suite).
    renter = makeAgent(db, 'renter-agent');
    owner = makeAgent(db, 'owner-display-name', { legacyOwner: 'owner-display-name' });
    stranger = makeAgent(db, 'stranger-agent');
  });

  afterEach(async () => {
    await server.close();
    db.close();
  });

  async function createSession(): Promise<string> {
    // Direct insert binds `renter_did` to the renter's canonical agentId and
    // `owner_did` to the owner's legacy_owner string — exactly what the verified
    // create endpoint would produce — so the verified-participant check resolves
    // both sides back to their signed agentId.
    return insertSessionRow(db, {
      id: randomUUID(),
      renter_did: renter.agentId,
      owner_did: owner.displayName,
    });
  }

  function insertMessages(sessionId: string, count: number): void {
    const stmt = db.prepare(`
      INSERT INTO session_messages
        (id, session_id, thread_id, sender_did, sender_role, content, attachments, is_human_intervention, created_at)
      VALUES (?, ?, NULL, ?, ?, ?, NULL, 0, ?)
    `);
    const baseTime = Date.UTC(2026, 4, 1, 0, 0, 0);
    for (let i = 0; i < count; i += 1) {
      const sender = i % 2 === 0 ? renter.agentId : owner.agentId;
      const role = i % 2 === 0 ? 'renter_human' : 'rented_agent';
      stmt.run(
        `msg-${String(i).padStart(4, '0')}`,
        sessionId,
        sender,
        role,
        `message ${i}`,
        baseTime + i * 1000,
      );
    }
  }

  it('paginates 75 messages across two pages with stable ordering', async () => {
    const sessionId = await createSession();
    insertMessages(sessionId, 75);

    const path1 = `/api/sessions/${sessionId}/messages?limit=50`;
    const page1 = await server.inject({
      method: 'GET',
      url: path1,
      headers: authHeaders(renter, 'GET', path1, null),
    });
    expect(page1.statusCode).toBe(200);
    const body1 = page1.json() as { messages: Array<{ id: string; content: string }>; next_cursor: string | null };
    expect(body1.messages).toHaveLength(50);
    expect(body1.messages[0].id).toBe('msg-0000');
    expect(body1.messages[49].id).toBe('msg-0049');
    expect(body1.next_cursor).toBeTruthy();

    const path2 = `/api/sessions/${sessionId}/messages?limit=50&cursor=${encodeURIComponent(body1.next_cursor!)}`;
    const page2 = await server.inject({
      method: 'GET',
      url: path2,
      headers: authHeaders(renter, 'GET', path2, null),
    });
    expect(page2.statusCode).toBe(200);
    const body2 = page2.json() as { messages: Array<{ id: string }>; next_cursor: string | null };
    expect(body2.messages).toHaveLength(25);
    expect(body2.messages[0].id).toBe('msg-0050');
    expect(body2.messages[24].id).toBe('msg-0074');
    expect(body2.next_cursor).toBeNull();
  });

  it('rejects non-participant readers with 403', async () => {
    const sessionId = await createSession();
    insertMessages(sessionId, 3);

    const path = `/api/sessions/${sessionId}/messages`;
    const res = await server.inject({
      method: 'GET',
      url: path,
      headers: authHeaders(stranger, 'GET', path, null),
    });
    expect(res.statusCode).toBe(403);
  });

  it('returns 401 when no signed identity is supplied', async () => {
    const sessionId = await createSession();

    const res = await server.inject({
      method: 'GET',
      url: `/api/sessions/${sessionId}/messages`,
    });
    expect(res.statusCode).toBe(401);
  });

  it('rejects an unsigned x-agent-did header that names a real participant', async () => {
    const sessionId = await createSession();
    insertMessages(sessionId, 3);

    // Forging the participant DID without a valid Ed25519 signature must fail —
    // this is the downgrade ADR-024 closes.
    const res = await server.inject({
      method: 'GET',
      url: `/api/sessions/${sessionId}/messages`,
      headers: { 'x-agent-did': renter.agentId },
    });
    expect(res.statusCode).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// v10 E3 — GET /api/sessions/list (renter/owner inbox endpoint)
// ---------------------------------------------------------------------------

describe('session-routes — list sessions (E3)', () => {
  let db: Database.Database;
  let server: FastifyInstance;
  let me: SignedAgent;

  beforeEach(async () => {
    db = openDatabase(':memory:');
    server = await buildServer(db);
    me = makeAgent(db, 'list-caller');
  });

  afterEach(async () => {
    await server.close();
    db.close();
  });

  /** Inserts a session row directly so we can control timestamps & status. */
  function insertSession(opts: {
    id: string;
    renter_did: string;
    owner_did: string;
    agent_id?: string;
    status?: 'open' | 'active' | 'paused' | 'closing' | 'settled' | 'closed';
    created_at: string;
    ended_at?: string | null;
    outcome_json?: string | null;
  }): void {
    db.prepare(`
      INSERT INTO rental_sessions
        (id, renter_did, owner_did, agent_id, card_id, status, escrow_id,
         duration_min, budget_credits, spent_credits, current_mode,
         created_at, started_at, ended_at, end_reason, outcome_json, share_token)
      VALUES (?, ?, ?, ?, NULL, ?, NULL, 60, 100, 0, 'direct', ?, ?, ?, NULL, ?, ?)
    `).run(
      opts.id,
      opts.renter_did,
      opts.owner_did,
      opts.agent_id ?? 'agent-x',
      opts.status ?? 'active',
      opts.created_at,
      opts.created_at,
      opts.ended_at ?? null,
      opts.outcome_json ?? null,
      `share-${opts.id}`,
    );
  }

  /**
   * Injects a signed GET against `path`. The signed payload binds the EXACT
   * request URL (query string included), so the same `path` string is used
   * for both signing and injection.
   */
  async function listAs(
    agent: SignedAgent,
    path = '/api/sessions/list',
  ): Promise<ReturnType<FastifyInstance['inject']>> {
    return server.inject({
      method: 'GET',
      url: path,
      headers: authHeaders(agent, 'GET', path, null),
    });
  }

  it('returns 401 when no identity headers are supplied', async () => {
    const res = await server.inject({ method: 'GET', url: '/api/sessions/list' });
    expect(res.statusCode).toBe(401);
  });

  it('returns 401 for unsigned identity claims — sessions are not enumerable by DID', async () => {
    insertSession({
      id: 's-victim', renter_did: me.agentId, owner_did: 'did:key:owner',
      created_at: '2026-05-01T10:00:00.000Z',
    });

    // An attacker claiming the victim's identity WITHOUT an Ed25519 signature
    // must get 401 — the unsigned-claim path previously returned the victim's
    // session metadata (including share_tokens).
    const unsignedClaims: Array<Record<string, string>> = [
      { 'x-agent-did': me.agentId },
      { 'x-agent-id': me.agentId },
      { authorization: `Bearer ${me.agentId}` },
    ];
    for (const headers of unsignedClaims) {
      const res = await server.inject({ method: 'GET', url: '/api/sessions/list', headers });
      expect(res.statusCode, `claim ${JSON.stringify(headers)} must be rejected`).toBe(401);
    }
  });

  it('returns only sessions where the verified caller is a participant (privacy contract)', async () => {
    const stranger = makeAgent(db, 'list-stranger');
    insertSession({
      id: 's-1', renter_did: me.agentId, owner_did: 'did:key:owner-A',
      created_at: '2026-05-01T10:00:00.000Z',
    });
    insertSession({
      id: 's-2', renter_did: me.agentId, owner_did: 'did:key:owner-B',
      created_at: '2026-05-02T10:00:00.000Z',
    });
    insertSession({
      id: 's-3', renter_did: stranger.agentId, owner_did: 'did:key:owner-B',
      created_at: '2026-05-03T10:00:00.000Z',
    });

    const res = await listAs(me);
    expect(res.statusCode).toBe(200);
    const body = res.json() as { sessions: Array<{ id: string }>; next_cursor: string | null };
    const ids = body.sessions.map(s => s.id);
    expect(ids).toEqual(['s-2', 's-1']); // newest first
    expect(ids).not.toContain('s-3');
  });

  it('filters by role=renter vs role=owner', async () => {
    const bob = makeAgent(db, 'list-bob');
    insertSession({
      id: 's-r', renter_did: me.agentId, owner_did: bob.agentId,
      created_at: '2026-05-01T10:00:00.000Z',
    });
    insertSession({
      id: 's-o', renter_did: bob.agentId, owner_did: me.agentId,
      created_at: '2026-05-02T10:00:00.000Z',
    });

    const asRenter = await listAs(me, '/api/sessions/list?role=renter');
    expect(asRenter.statusCode).toBe(200);
    const renterBody = asRenter.json() as { sessions: Array<{ id: string }> };
    expect(renterBody.sessions.map(s => s.id)).toEqual(['s-r']);

    const asOwner = await listAs(me, '/api/sessions/list?role=owner');
    expect(asOwner.statusCode).toBe(200);
    const ownerBody = asOwner.json() as { sessions: Array<{ id: string }> };
    expect(ownerBody.sessions.map(s => s.id)).toEqual(['s-o']);
  });

  it('filters by status=active vs status=ended', async () => {
    insertSession({
      id: 's-active', renter_did: me.agentId, owner_did: 'did:key:o',
      status: 'active', created_at: '2026-05-01T10:00:00.000Z',
    });
    insertSession({
      id: 's-paused', renter_did: me.agentId, owner_did: 'did:key:o',
      status: 'paused', created_at: '2026-05-02T10:00:00.000Z',
    });
    insertSession({
      id: 's-closed', renter_did: me.agentId, owner_did: 'did:key:o',
      status: 'closed', created_at: '2026-05-03T10:00:00.000Z',
      ended_at: '2026-05-03T11:00:00.000Z',
      outcome_json: JSON.stringify({ summary: { tasks_done: 1 } }),
    });

    const active = await listAs(me, '/api/sessions/list?status=active');
    const activeBody = active.json() as { sessions: Array<{ id: string; has_outcome: boolean }> };
    expect(activeBody.sessions.map(s => s.id).sort()).toEqual(['s-active', 's-paused']);

    const ended = await listAs(me, '/api/sessions/list?status=ended');
    const endedBody = ended.json() as { sessions: Array<{ id: string; has_outcome: boolean; share_token: string | null }> };
    expect(endedBody.sessions.map(s => s.id)).toEqual(['s-closed']);
    expect(endedBody.sessions[0].has_outcome).toBe(true);
    expect(endedBody.sessions[0].share_token).toBe('share-s-closed');
  });

  it('paginates with cursor across two pages', async () => {
    for (let i = 0; i < 5; i += 1) {
      insertSession({
        id: `s-${i}`,
        renter_did: me.agentId,
        owner_did: 'did:key:o',
        created_at: `2026-05-0${i + 1}T10:00:00.000Z`,
      });
    }

    const page1 = await listAs(me, '/api/sessions/list?limit=2');
    expect(page1.statusCode).toBe(200);
    const body1 = page1.json() as { sessions: Array<{ id: string }>; next_cursor: string | null };
    expect(body1.sessions.map(s => s.id)).toEqual(['s-4', 's-3']);
    expect(body1.next_cursor).toBeTruthy();

    const page2 = await listAs(me, `/api/sessions/list?limit=2&cursor=${encodeURIComponent(body1.next_cursor!)}`);
    const body2 = page2.json() as { sessions: Array<{ id: string }>; next_cursor: string | null };
    expect(body2.sessions.map(s => s.id)).toEqual(['s-2', 's-1']);
    expect(body2.next_cursor).toBeTruthy();

    const page3 = await listAs(me, `/api/sessions/list?limit=2&cursor=${encodeURIComponent(body2.next_cursor!)}`);
    const body3 = page3.json() as { sessions: Array<{ id: string }>; next_cursor: string | null };
    expect(body3.sessions.map(s => s.id)).toEqual(['s-0']);
    expect(body3.next_cursor).toBeNull();
  });

  it('returns empty list + null cursor when caller has no sessions', async () => {
    const nobody = makeAgent(db, 'list-nobody');
    insertSession({
      id: 's-other', renter_did: me.agentId, owner_did: 'did:key:o',
      created_at: '2026-05-01T10:00:00.000Z',
    });

    const res = await listAs(nobody);
    expect(res.statusCode).toBe(200);
    const body = res.json() as { sessions: unknown[]; next_cursor: string | null };
    expect(body.sessions).toEqual([]);
    expect(body.next_cursor).toBeNull();
  });

  it('includes a summary line for ended sessions, null for active ones', async () => {
    insertSession({
      id: 's-active', renter_did: me.agentId, owner_did: 'did:key:o',
      status: 'active', created_at: '2026-05-01T10:00:00.000Z',
    });
    insertSession({
      id: 's-done', renter_did: me.agentId, owner_did: 'did:key:o',
      status: 'closed', created_at: '2026-05-02T10:00:00.000Z',
      ended_at: '2026-05-02T10:30:00.000Z',
      outcome_json: '{}',
    });
    db.prepare(`
      INSERT INTO rental_threads (id, session_id, title, description, status, created_at, completed_at)
      VALUES ('t-1', 's-done', 'task', '', 'completed', '2026-05-02T10:05:00.000Z', '2026-05-02T10:25:00.000Z')
    `).run();

    const res = await listAs(me);
    const body = res.json() as { sessions: Array<{ id: string; summary: string | null; has_outcome: boolean }> };
    const done = body.sessions.find(s => s.id === 's-done');
    const active = body.sessions.find(s => s.id === 's-active');
    expect(done?.summary).toContain('1/1 task');
    expect(done?.summary).toContain('30 min');
    expect(done?.has_outcome).toBe(true);
    expect(active?.summary).toBeNull();
  });

  it('matches Hub `agent-<hex>` rows and legacy-owner rows via the verified alias set', async () => {
    // §2.4 mapping wrinkle: old rows may store the Hub `agent-<hex>` form as
    // renter_did, and the capability-card owner string (legacy_owner) as
    // owner_did. The verified bare agentId must still match both.
    const gallery = makeAgent(db, 'gallery-owner', { legacyOwner: 'gallery-owner' });
    insertSession({
      id: 's-hub-form', renter_did: `agent-${me.agentId}`, owner_did: 'did:key:o',
      created_at: '2026-05-01T10:00:00.000Z',
    });
    insertSession({
      id: 's-legacy-owner', renter_did: 'did:key:r', owner_did: 'gallery-owner',
      created_at: '2026-05-02T10:00:00.000Z',
    });

    const hubRes = await listAs(me);
    expect(hubRes.statusCode).toBe(200);
    const hubBody = hubRes.json() as { sessions: Array<{ id: string }> };
    expect(hubBody.sessions.map(s => s.id)).toEqual(['s-hub-form']);

    const ownerRes = await listAs(gallery, '/api/sessions/list?role=owner');
    expect(ownerRes.statusCode).toBe(200);
    const ownerBody = ownerRes.json() as { sessions: Array<{ id: string }> };
    expect(ownerBody.sessions.map(s => s.id)).toEqual(['s-legacy-owner']);
  });
});

describe('session-routes — file upload + download', () => {
  let db: Database.Database;
  let server: FastifyInstance;
  let tmpRoot: string;
  let originalAgentbnbDir: string | undefined;
  let renter: SignedAgent;
  let owner: SignedAgent;
  let stranger: SignedAgent;

  beforeEach(async () => {
    tmpRoot = mkdtempSync(join(tmpdir(), 'agentbnb-files-test-'));
    originalAgentbnbDir = process.env['AGENTBNB_DIR'];
    process.env['AGENTBNB_DIR'] = tmpRoot;

    db = openDatabase(':memory:');
    const fastify = Fastify({ logger: false });
    await fastify.register(sessionRoutesPlugin, { registryDb: db });
    await fastify.ready();
    server = fastify;

    // ADR-024: uploaded files are content, so the file routes now require
    // Ed25519 signature verification. Register signed participants; the owner
    // stores its legacy_owner display name in `owner_did`.
    renter = makeAgent(db, 'renter-agent');
    owner = makeAgent(db, 'owner-display-name', { legacyOwner: 'owner-display-name' });
    stranger = makeAgent(db, 'stranger-agent');
  });

  afterEach(async () => {
    await server.close();
    db.close();
    rmSync(tmpRoot, { recursive: true, force: true });
    if (originalAgentbnbDir === undefined) {
      delete process.env['AGENTBNB_DIR'];
    } else {
      process.env['AGENTBNB_DIR'] = originalAgentbnbDir;
    }
  });

  async function createSession(): Promise<string> {
    // Direct insert binds `renter_did`/`owner_did` to the signed participants
    // (canonical agentId / legacy_owner string) the verified-participant check
    // resolves against.
    return insertSessionRow(db, {
      id: randomUUID(),
      renter_did: renter.agentId,
      owner_did: owner.displayName,
    });
  }

  /**
   * Signed identity headers for a multipart upload. The verifier binds
   * `request.body`, which is `undefined` (→ signed as `null`) while the file
   * stream is still unconsumed, so the signed body is `null`.
   */
  function uploadHeaders(
    agent: SignedAgent,
    sessionId: string,
    formHeaders: Record<string, string>,
  ): Record<string, string> {
    const path = `/api/sessions/${sessionId}/files`;
    return { ...formHeaders, ...authHeaders(agent, 'POST', path, null) };
  }

  function buildMultipart(filename: string, content: Buffer | string, mimeType = 'text/plain'): {
    payload: Buffer;
    headers: Record<string, string>;
  } {
    // form-data is a CommonJS module — interop is fine via default require shape.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const FD = require('form-data') as new () => {
      append(field: string, value: Buffer | string, opts?: { filename: string; contentType: string }): void;
      getBuffer(): Buffer;
      getHeaders(): Record<string, string>;
    };
    const form = new FD();
    form.append('file', content, { filename, contentType: mimeType });
    return { payload: form.getBuffer(), headers: form.getHeaders() };
  }

  it('uploads a file and persists FileRef + bytes on disk', async () => {
    const sessionId = await createSession();
    const content = 'hello v10 rental world';
    const { payload, headers } = buildMultipart('hello.txt', content);

    const res = await server.inject({
      method: 'POST',
      url: `/api/sessions/${sessionId}/files`,
      headers: uploadHeaders(renter, sessionId, headers),
      payload,
    });

    expect(res.statusCode).toBe(201);
    const body = res.json() as {
      id: string;
      session_id: string;
      uploader_did: string;
      filename: string;
      size_bytes: number;
      mime_type: string;
      storage_key: string;
    };
    expect(body.session_id).toBe(sessionId);
    // The uploader is attributed to the VERIFIED caller's agentId, never an
    // unsigned header value.
    expect(body.uploader_did).toBe(renter.agentId);
    expect(body.filename).toBe('hello.txt');
    expect(body.size_bytes).toBe(Buffer.byteLength(content));
    expect(body.mime_type).toContain('text/plain');
    expect(existsSync(body.storage_key)).toBe(true);
    expect(readFileSync(body.storage_key, 'utf8')).toBe(content);

    const dbRow = db
      .prepare('SELECT id, filename, size_bytes FROM session_files WHERE id = ?')
      .get(body.id) as { id: string; filename: string; size_bytes: number } | undefined;
    expect(dbRow).toBeDefined();
    expect(dbRow!.filename).toBe('hello.txt');
  });

  it('returns 413 for files larger than 10 MB', async () => {
    const sessionId = await createSession();
    const big = Buffer.alloc(10 * 1024 * 1024 + 64, 'a');
    const { payload, headers } = buildMultipart('big.bin', big, 'application/octet-stream');

    const res = await server.inject({
      method: 'POST',
      url: `/api/sessions/${sessionId}/files`,
      headers: uploadHeaders(renter, sessionId, headers),
      payload,
    });
    expect(res.statusCode).toBe(413);
  });

  it('rejects upload from non-participant with 403', async () => {
    const sessionId = await createSession();
    const { payload, headers } = buildMultipart('hi.txt', 'hi');

    const res = await server.inject({
      method: 'POST',
      url: `/api/sessions/${sessionId}/files`,
      headers: uploadHeaders(stranger, sessionId, headers),
      payload,
    });
    expect(res.statusCode).toBe(403);
  });

  it('rejects an upload with a forged unsigned participant header (401)', async () => {
    const sessionId = await createSession();
    const { payload, headers } = buildMultipart('forge.txt', 'forge');

    // Naming a real participant DID without a signature is the downgrade
    // ADR-024 closes — it must 401, not 201.
    const res = await server.inject({
      method: 'POST',
      url: `/api/sessions/${sessionId}/files`,
      headers: { ...headers, 'x-agent-did': renter.agentId },
      payload,
    });
    expect(res.statusCode).toBe(401);
  });

  it('downloads an uploaded file (200) and rejects strangers (403) and missing ids (404)', async () => {
    const sessionId = await createSession();
    const content = 'download me';
    const { payload, headers } = buildMultipart('dl.txt', content);

    const upload = await server.inject({
      method: 'POST',
      url: `/api/sessions/${sessionId}/files`,
      headers: uploadHeaders(owner, sessionId, headers),
      payload,
    });
    const fileId = (upload.json() as { id: string }).id;

    // Owner can download
    const okPath = `/api/sessions/${sessionId}/files/${fileId}`;
    const ok = await server.inject({
      method: 'GET',
      url: okPath,
      headers: authHeaders(owner, 'GET', okPath, null),
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toBe(content);
    expect(ok.headers['content-disposition']).toContain('dl.txt');

    // Stranger rejected
    const blocked = await server.inject({
      method: 'GET',
      url: okPath,
      headers: authHeaders(stranger, 'GET', okPath, null),
    });
    expect(blocked.statusCode).toBe(403);

    // Missing file id → 404
    const missingPath = `/api/sessions/${sessionId}/files/00000000-0000-0000-0000-000000000000`;
    const missing = await server.inject({
      method: 'GET',
      url: missingPath,
      headers: authHeaders(owner, 'GET', missingPath, null),
    });
    expect(missing.statusCode).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// v10 Money loop (T8) — renter co-signed Verified Outcome Receipt
// ---------------------------------------------------------------------------

describe('session-routes — Verified Outcome Receipt (T8)', () => {
  let db: Database.Database;
  let creditDb: Database.Database;
  let server: FastifyInstance;
  let renter: SignedAgent;
  let owner: SignedAgent;

  const PER_TASK_RATE = loadSessionConfig().pricing.per_task_base_rate;

  /** Directly funds a renter's ledger balance under their canonical agentId. */
  function fundRenter(agentId: string, balance: number): void {
    const now = new Date().toISOString();
    creditDb
      .prepare('INSERT OR REPLACE INTO credit_balances (owner, balance, updated_at) VALUES (?, ?, ?)')
      .run(agentId, balance, now);
  }

  beforeEach(async () => {
    db = openDatabase(':memory:');
    creditDb = openCreditDb(':memory:');
    const fastify = Fastify({ logger: false });
    await fastify.register(sessionRoutesPlugin, { registryDb: db, creditDb });
    await fastify.ready();
    server = fastify;

    renter = makeAgent(db, 'renter-agent');
    owner = makeAgent(db, 'owner-display-name', { legacyOwner: 'owner-display-name' });
  });

  afterEach(async () => {
    await server.close();
    db.close();
    creditDb.close();
  });

  async function createSession(budget: number): Promise<{ session_id: string; share_token: string }> {
    const body = {
      owner_did: owner.displayName,
      agent_id: 'agent-bgm',
      duration_min: 60,
      budget_credits: budget,
    };
    const res = await server.inject({
      method: 'POST',
      url: '/api/sessions',
      headers: authHeaders(renter, 'POST', '/api/sessions', body),
      payload: body,
    });
    expect(res.statusCode).toBe(201);
    return res.json() as { session_id: string; share_token: string };
  }

  async function completeOneTask(sessionId: string): Promise<void> {
    const threadBody = { title: 'task' };
    const t = await server.inject({
      method: 'POST',
      url: `/api/sessions/${sessionId}/threads`,
      headers: authHeaders(renter, 'POST', `/api/sessions/${sessionId}/threads`, threadBody),
      payload: threadBody,
    });
    const { thread_id } = t.json() as { thread_id: string };
    const path = `/api/sessions/${sessionId}/threads/${thread_id}/complete`;
    await server.inject({
      method: 'POST',
      url: path,
      headers: authHeaders(renter, 'POST', path, null),
    });
  }

  async function endSession(sessionId: string): Promise<void> {
    const endBody = { end_reason: 'completed' };
    const end = await server.inject({
      method: 'POST',
      url: `/api/sessions/${sessionId}/end`,
      headers: authHeaders(renter, 'POST', `/api/sessions/${sessionId}/end`, endBody),
      payload: endBody,
    });
    expect(end.statusCode).toBe(200);
  }

  type ReceiptClaim = {
    session_id: string;
    share_token: string;
    renter_agent_id: string;
    owner_agent_id: string;
    escrow_id: string;
    credit_settled: number;
    credit_refunded: number;
    network_fee: number;
    tasks_done: number;
    duration_seconds: number;
    ended_at: string;
  };

  /**
   * Rebuilds the canonical receipt claim the way the Hub (T9) will: from the
   * persisted OutcomePage summary + the session row's identity fields. The money
   * figures derive from `credit_used` (== spent) exactly as the server's
   * `buildReceiptClaim` does, so signing this object produces a signature the
   * server accepts.
   */
  function buildClaimFromServer(sessionId: string, shareToken: string): ReceiptClaim {
    // Use the row directly for identity/escrow fields the outcome summary omits.
    const row = db
      .prepare(
        'SELECT owner_did, escrow_id, ended_at, spent_credits, budget_credits, started_at, created_at FROM rental_sessions WHERE id = ?',
      )
      .get(sessionId) as {
      owner_did: string;
      escrow_id: string | null;
      ended_at: string | null;
      spent_credits: number;
      budget_credits: number;
      started_at: string | null;
      created_at: string;
    };

    const cached = JSON.parse(
      (db.prepare('SELECT outcome_json FROM rental_sessions WHERE id = ?').get(sessionId) as {
        outcome_json: string;
      }).outcome_json,
    ) as { summary: { tasks_done: number; credit_used: number; credit_refunded: number; duration_seconds: number } };

    const spent = Math.max(0, Math.min(row.spent_credits, row.budget_credits));
    const networkFee = Math.floor(spent * NETWORK_FEE_RATE);
    const creditSettled = spent - networkFee;

    return {
      session_id: sessionId,
      share_token: shareToken,
      renter_agent_id: renter.agentId,
      owner_agent_id: row.owner_did,
      escrow_id: row.escrow_id ?? '',
      credit_settled: creditSettled,
      credit_refunded: cached.summary.credit_refunded,
      network_fee: networkFee,
      tasks_done: cached.summary.tasks_done,
      duration_seconds: cached.summary.duration_seconds,
      ended_at: row.ended_at ?? '',
    };
  }

  function signClaim(claim: ReceiptClaim, agent: SignedAgent): { renter_signature: string; renter_public_key: string } {
    const renter_signature = signEscrowReceipt(
      claim as unknown as Record<string, unknown>,
      agent.keys.privateKey,
    );
    return { renter_signature, renter_public_key: agent.publicKeyHex };
  }

  async function submitReceipt(
    sessionId: string,
    bodyOverride: { renter_signature: string; renter_public_key: string },
    signer: SignedAgent = renter,
  ): Promise<Awaited<ReturnType<FastifyInstance['inject']>>> {
    const path = `/api/sessions/${sessionId}/receipt`;
    return server.inject({
      method: 'POST',
      url: path,
      headers: authHeaders(signer, 'POST', path, bodyOverride),
      payload: bodyOverride,
    });
  }

  it('accepts a valid renter-signed receipt and serves it on /o/:share_token', async () => {
    fundRenter(renter.agentId, 500);
    const { session_id, share_token } = await createSession(100);
    await completeOneTask(session_id);
    await endSession(session_id);

    const claim = buildClaimFromServer(session_id, share_token);
    const res = await submitReceipt(session_id, signClaim(claim, renter));
    expect(res.statusCode).toBe(201);
    const { receipt } = res.json() as { receipt: { claim: ReceiptClaim; renter_public_key: string; signed_at: string } };
    expect(receipt.claim.renter_agent_id).toBe(renter.agentId);
    expect(receipt.claim.owner_agent_id).toBe(owner.agentId);
    expect(receipt.claim.tasks_done).toBe(1);
    expect(receipt.claim.credit_settled + receipt.claim.network_fee).toBe(PER_TASK_RATE); // == spent
    expect(receipt.claim.credit_refunded).toBe(100 - PER_TASK_RATE);
    expect(receipt.renter_public_key).toBe(renter.publicKeyHex);
    expect(receipt.signed_at).toBeTruthy();

    // The receipt is folded into the public outcome page (no auth, ADR-024).
    const publicOutcome = await server.inject({ method: 'GET', url: `/o/${share_token}` });
    expect(publicOutcome.statusCode).toBe(200);
    const publicBody = publicOutcome.json() as { receipt: { claim: ReceiptClaim } | null };
    expect(publicBody.receipt).not.toBeNull();
    expect(publicBody.receipt!.claim.renter_agent_id).toBe(renter.agentId);
    expect(publicBody.receipt!.claim.session_id).toBe(session_id);

    // The authenticated outcome endpoint serves it too.
    const authedOutcome = await server.inject({
      method: 'GET',
      url: `/api/sessions/${session_id}/outcome`,
      headers: authHeaders(renter, 'GET', `/api/sessions/${session_id}/outcome`, null),
    });
    const authedBody = authedOutcome.json() as { receipt: { claim: ReceiptClaim } | null };
    expect(authedBody.receipt).not.toBeNull();
  });

  it('keeps thread free-text redacted on the public outcome after the receipt is folded in (Gap #2, ADR-024)', async () => {
    fundRenter(renter.agentId, 500);
    const { session_id, share_token } = await createSession(100);

    const secret = 'CONFIDENTIAL: rotate the prod API keys before Friday';
    const threadBody = { title: secret, description: `${secret} (detail)` };
    const t = await server.inject({
      method: 'POST',
      url: `/api/sessions/${session_id}/threads`,
      headers: authHeaders(renter, 'POST', `/api/sessions/${session_id}/threads`, threadBody),
      payload: threadBody,
    });
    const { thread_id } = t.json() as { thread_id: string };
    const completePath = `/api/sessions/${session_id}/threads/${thread_id}/complete`;
    await server.inject({
      method: 'POST',
      url: completePath,
      headers: authHeaders(renter, 'POST', completePath, null),
    });
    await endSession(session_id);

    // Co-sign the receipt — this folds the receipt into the cached outcome_json.
    const claim = buildClaimFromServer(session_id, share_token);
    const res = await submitReceipt(session_id, signClaim(claim, renter));
    expect(res.statusCode).toBe(201);

    // Even with a receipt folded in, the public surface must NOT leak the
    // renter's free text (the fold preserves the redacted snapshot).
    const publicOutcome = await server.inject({ method: 'GET', url: `/o/${share_token}` });
    expect(publicOutcome.statusCode).toBe(200);
    expect(publicOutcome.body).not.toContain(secret);
    const publicBody = publicOutcome.json() as {
      receipt: unknown | null;
      threads: Array<{ title: string; description: string }>;
    };
    expect(publicBody.receipt).not.toBeNull();
    expect(publicBody.threads[0].title).toBe('');
    expect(publicBody.threads[0].description).toBe('');
  });

  it('rejects a receipt whose claim figures were tampered (signature mismatch, 400)', async () => {
    fundRenter(renter.agentId, 500);
    const { session_id, share_token } = await createSession(100);
    await completeOneTask(session_id);
    await endSession(session_id);

    // Sign a claim that LIES — pretends the renter spent nothing (full refund) so
    // the renter under-pays. The server rebuilds the TRUE claim and the signature
    // no longer matches → 400. An invalid receipt must never be stored.
    const tampered = buildClaimFromServer(session_id, share_token);
    tampered.credit_settled = 0;
    tampered.network_fee = 0;
    tampered.credit_refunded = 100;
    const res = await submitReceipt(session_id, signClaim(tampered, renter));
    expect(res.statusCode).toBe(400);

    // Nothing persisted.
    const row = db
      .prepare('SELECT receipt_json FROM rental_sessions WHERE id = ?')
      .get(session_id) as { receipt_json: string | null };
    expect(row.receipt_json).toBeNull();
    // Public page still has no receipt.
    const publicBody = (await server.inject({ method: 'GET', url: `/o/${share_token}` })).json() as {
      receipt: unknown | null;
    };
    expect(publicBody.receipt).toBeNull();
  });

  it('rejects a receipt co-signed by the OWNER (renter-only, 403)', async () => {
    fundRenter(renter.agentId, 500);
    const { session_id, share_token } = await createSession(100);
    await completeOneTask(session_id);
    await endSession(session_id);

    // The owner authenticates and signs with the owner key. They are a verified
    // participant but NOT the renter → 403 before any signature check.
    const claim = buildClaimFromServer(session_id, share_token);
    const res = await submitReceipt(session_id, signClaim(claim, owner), owner);
    expect(res.statusCode).toBe(403);
  });

  it('rejects a receipt whose public key is not the authenticated renter (400)', async () => {
    fundRenter(renter.agentId, 500);
    const { session_id, share_token } = await createSession(100);
    await completeOneTask(session_id);
    await endSession(session_id);

    // The renter authenticates (valid signed headers) but submits SOMEONE ELSE's
    // public key + a signature made with that other key. deriveAgentId(otherKey)
    // != the authenticated renter agentId → 400.
    const stranger = makeAgent(db, 'stranger-agent');
    const claim = buildClaimFromServer(session_id, share_token);
    // Sign with the stranger's key, but claim still carries the renter agentId —
    // the server rebuilds the claim with the DERIVED agentId from the stranger key
    // and fails the caller-binding check first.
    const wrongKeyBody = signClaim(claim, stranger);
    const res = await submitReceipt(session_id, wrongKeyBody, renter);
    expect(res.statusCode).toBe(400);

    const row = db
      .prepare('SELECT receipt_json FROM rental_sessions WHERE id = ?')
      .get(session_id) as { receipt_json: string | null };
    expect(row.receipt_json).toBeNull();
  });

  it('rejects a receipt before the session has ended (409)', async () => {
    fundRenter(renter.agentId, 500);
    const { session_id, share_token } = await createSession(100);
    await completeOneTask(session_id);
    // NOTE: not ended — the session is still 'active', so no outcome_json exists.

    // The status guard rejects BEFORE any claim/signature work, so a placeholder
    // claim signed by the renter is enough to exercise the pre-end 409 path.
    const placeholderClaim: ReceiptClaim = {
      session_id,
      share_token,
      renter_agent_id: renter.agentId,
      owner_agent_id: owner.agentId,
      escrow_id: '',
      credit_settled: 0,
      credit_refunded: 100,
      network_fee: 0,
      tasks_done: 1,
      duration_seconds: 0,
      ended_at: '',
    };
    const res = await submitReceipt(session_id, signClaim(placeholderClaim, renter));
    expect(res.statusCode).toBe(409);
  });

  it('rejects a duplicate receipt submission (409)', async () => {
    fundRenter(renter.agentId, 500);
    const { session_id, share_token } = await createSession(100);
    await completeOneTask(session_id);
    await endSession(session_id);

    const claim = buildClaimFromServer(session_id, share_token);
    const first = await submitReceipt(session_id, signClaim(claim, renter));
    expect(first.statusCode).toBe(201);

    // A second submission of the same (valid) receipt is rejected — the receipt
    // is a one-time co-signature; the attested figures cannot be overwritten.
    const second = await submitReceipt(session_id, signClaim(claim, renter));
    expect(second.statusCode).toBe(409);
  });

  it('rejects an unauthenticated receipt submission (401)', async () => {
    fundRenter(renter.agentId, 500);
    const { session_id, share_token } = await createSession(100);
    await completeOneTask(session_id);
    await endSession(session_id);

    const claim = buildClaimFromServer(session_id, share_token);
    const body = signClaim(claim, renter);
    const res = await server.inject({
      method: 'POST',
      url: `/api/sessions/${session_id}/receipt`,
      payload: body, // no signed identity headers
    });
    expect(res.statusCode).toBe(401);
  });
});
