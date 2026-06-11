import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { mkdir, stat, unlink } from 'node:fs/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { runPendingMigrations } from '../migrations/runner.js';
import { registryMigrations } from '../migrations/registry-migrations.js';
import { tryVerifyIdentity } from './identity-auth.js';
import { lookupAgent, lookupAgentByOwner, canonicalizeAgentId } from '../identity/agent-identity.js';
import { deriveAgentId } from '../identity/identity.js';
import { holdEscrow, settleEscrowPartial, releaseEscrow, NETWORK_FEE_RATE } from '../credit/escrow.js';
import type { PartialSettleResult } from '../credit/escrow.js';
import { verifyEscrowReceipt } from '../credit/signing.js';
import { AgentBnBError } from '../types/index.js';
import { loadSessionConfig } from '../session/session-types.js';
import type {
  Thread,
  Rating,
  OutcomePage,
  OutcomeReceipt,
  Participant,
  SessionMode,
  FileRef,
  SessionMessage,
  ParticipantRole,
} from '../session/session-types.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Maximum upload size per file. v10 keeps this small to discourage large blobs. */
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const DEFAULT_PAGE_LIMIT = 50;
const MAX_PAGE_LIMIT = 200;

/**
 * Per-route rate-limit policy (per-IP, enforced by the globally registered
 * `@fastify/rate-limit` in `src/registry/server.ts` — same pattern as
 * `credit-routes.ts` / `identity-routes.ts` / `skill-routes.ts`):
 *
 * - session creation is the most abusable mutation → tightest limit
 * - other mutations (threads, end, rating, receipt, files) → moderate
 * - authenticated reads → generous (UI polling)
 * - the no-auth public outcome read (`GET /o/:share_token`) → capped so
 *   share tokens cannot be enumerated by brute force
 *
 * The limiter runs in the onRequest phase, BEFORE identity verification, so
 * unauthenticated probing is throttled too.
 */
const RATE_LIMIT_CREATE = { max: 10, timeWindow: '1 minute' };
const RATE_LIMIT_MUTATION = { max: 30, timeWindow: '1 minute' };
const RATE_LIMIT_READ = { max: 120, timeWindow: '1 minute' };
const RATE_LIMIT_PUBLIC_OUTCOME = { max: 60, timeWindow: '1 minute' };

/**
 * Credits charged per completed task thread (rental-build-map §1.3.B). Loaded
 * once from the session config so the rate is config-driven; "tasks done" is
 * the unit of spend for the rental money loop. The per-thread-complete handler
 * increments `rental_sessions.spent_credits` by this amount (clamped to the
 * session budget) and the `/end` handler settles the accumulated spend.
 */
const PER_TASK_RATE = loadSessionConfig().pricing.per_task_base_rate;

/**
 * Options for the v10 rental session REST routes plugin.
 */
export interface SessionRoutesOptions {
  /** Open registry database — must contain rental_sessions / rental_ratings / rental_threads tables. */
  registryDb: Database.Database;
  /**
   * Optional open credit database (escrow ledger). When provided, session
   * creation holds the renter's budget in escrow before persisting the session
   * row, and session end settles the spent portion / refunds the remainder
   * (the rental money loop, rental-build-map §1.3). When absent (tests / legacy
   * embedding), the routes preserve the prior no-money behavior: sessions are
   * created with `escrow_id = NULL` and no ledger mutation occurs.
   */
  creditDb?: Database.Database;
  /**
   * Optional URL where the relay WebSocket lives. Returned to clients on session
   * creation so they know where to connect for live messages. Default uses the
   * same host as the HTTP server.
   */
  relayBaseUrl?: string;
}

// ---------------------------------------------------------------------------
// Storage row shapes
// ---------------------------------------------------------------------------

interface RentalSessionRow {
  id: string;
  renter_did: string;
  owner_did: string;
  agent_id: string;
  card_id: string | null;
  status: 'open' | 'active' | 'paused' | 'closing' | 'settled' | 'closed';
  escrow_id: string | null;
  duration_min: number;
  budget_credits: number;
  spent_credits: number;
  current_mode: SessionMode;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
  end_reason: string | null;
  outcome_json: string | null;
  /**
   * Renter-attested Verified Outcome Receipt (ADR-024 boundary-facts-only),
   * serialized as JSON. Null until the renter co-signs the settled facts.
   */
  receipt_json: string | null;
  share_token: string | null;
}

interface RentalThreadRow {
  id: string;
  session_id: string;
  title: string;
  description: string;
  status: 'in_progress' | 'completed';
  created_at: string;
  completed_at: string | null;
}

interface RentalRatingRow {
  id: string;
  session_id: string;
  rater_did: string;
  rated_agent_id: string;
  stars: number;
  comment: string;
  created_at: string;
}

interface SessionMessageRow {
  id: string;
  session_id: string;
  thread_id: string | null;
  sender_did: string;
  sender_role: string;
  content: string;
  attachments: string | null;
  is_human_intervention: number;
  created_at: number;
}

interface SessionFileRow {
  id: string;
  session_id: string;
  thread_id: string | null;
  uploader_did: string;
  filename: string;
  size_bytes: number;
  mime_type: string;
  storage_key: string;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Public DTO shapes (returned over the wire)
// ---------------------------------------------------------------------------

interface SessionDTO {
  id: string;
  renter_did: string;
  owner_did: string;
  agent_id: string;
  status: RentalSessionRow['status'];
  duration_min: number;
  budget_credits: number;
  spent_credits: number;
  current_mode: SessionMode;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
  end_reason: string | null;
  share_token: string | null;
  participants: Participant[];
  threads: Thread[];
}

interface CreateSessionInput {
  renter_did: string;
  owner_did: string;
  agent_id: string;
  card_id?: string;
  duration_min: number;
  budget_credits: number;
  current_mode?: SessionMode;
}

/**
 * Filter values for `GET /api/sessions/list?role=...`.
 *
 * - `renter` — sessions where the authed identity is `renter_did`
 * - `owner`  — sessions where the authed identity is `owner_did`
 * - `either` — sessions where the authed identity is on either side (default)
 */
type ListRoleFilter = 'renter' | 'owner' | 'either';

/**
 * Filter values for `GET /api/sessions/list?status=...`.
 *
 * - `active` — sessions that are still live (`open`, `active`, `paused`)
 * - `ended`  — sessions that have terminated (`closing`, `settled`, `closed`)
 * - `all`    — no status filter (default)
 */
type ListStatusFilter = 'active' | 'ended' | 'all';

/** Row shape returned by `GET /api/sessions/list`. */
interface SessionListRow {
  id: string;
  status: RentalSessionRow['status'];
  agent_id: string;
  owner_did: string;
  renter_did: string;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
  duration_min: number;
  has_outcome: boolean;
  share_token: string | null;
  /** One-line summary for ended sessions (e.g. tasks_done + duration). */
  summary: string | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function rowToThread(row: RentalThreadRow): Thread {
  return {
    id: row.id,
    session_id: row.session_id,
    title: row.title,
    description: row.description,
    status: row.status,
    created_at: row.created_at,
    completed_at: row.completed_at,
  };
}

function rowToSession(row: RentalSessionRow, threads: Thread[]): SessionDTO {
  return {
    id: row.id,
    renter_did: row.renter_did,
    owner_did: row.owner_did,
    agent_id: row.agent_id,
    status: row.status,
    duration_min: row.duration_min,
    budget_credits: row.budget_credits,
    spent_credits: row.spent_credits,
    current_mode: row.current_mode,
    created_at: row.created_at,
    started_at: row.started_at,
    ended_at: row.ended_at,
    end_reason: row.end_reason,
    share_token: row.share_token,
    participants: [
      { did: row.renter_did, role: 'renter_human' },
      { did: row.owner_did, role: 'rented_agent' },
    ],
    threads,
  };
}

function loadThreads(db: Database.Database, sessionId: string): Thread[] {
  const rows = db
    .prepare<[string], RentalThreadRow>(
      'SELECT * FROM rental_threads WHERE session_id = ? ORDER BY created_at ASC',
    )
    .all(sessionId);
  return rows.map(rowToThread);
}

function loadRating(db: Database.Database, sessionId: string): Rating | null {
  const row = db
    .prepare<[string], RentalRatingRow>(
      'SELECT * FROM rental_ratings WHERE session_id = ? ORDER BY created_at DESC LIMIT 1',
    )
    .get(sessionId);
  if (!row) return null;
  return {
    session_id: row.session_id,
    rater_did: row.rater_did,
    rated_agent_id: row.rated_agent_id,
    stars: row.stars as Rating['stars'],
    comment: row.comment,
    created_at: row.created_at,
  };
}

/**
 * The real money movement of a finished session, as returned by
 * {@link settleEscrowPartial}. Passed into {@link buildOutcome} so the public
 * Outcome Page reports the *actual* settled/refunded figures rather than naive
 * arithmetic on a column (rental-build-map §1.3.D).
 */
interface SettleSummary {
  /** Net credits paid to the provider (the spent portion minus network fee). */
  credit_used: number;
  /** Credits refunded to the renter (held budget minus spent portion). */
  credit_refunded: number;
}

/**
 * Strips renter-authored free text (`title`, `description`) from threads,
 * keeping only boundary-fact fields (ids, status, timestamps).
 *
 * ADR-024 (e2e-smoke-2026-06-07 Gap #2): thread `title`/`description` are
 * renter-supplied free text describing the task — closer to conversation content
 * than to a boundary fact. They must NEVER appear on the no-auth public outcome
 * (`GET /o/:share_token`) or in the persisted `outcome_json` that backs it. The
 * authenticated `GET /api/sessions/:id/outcome` keeps the full detail by
 * rebuilding from DB without redaction.
 *
 * @param threads - The full thread list loaded from DB.
 * @returns A new array with `title`/`description` blanked; counts/status intact.
 */
function redactThreadContent(threads: Thread[]): Thread[] {
  return threads.map((t) => ({
    ...t,
    title: '',
    description: '',
  }));
}

/**
 * Build an OutcomePage snapshot from current DB state.
 *
 * Used by `POST /api/sessions/:id/end` (to persist the PUBLIC outcome_json),
 * `GET /o/:share_token` (public, no-auth render), and
 * `GET /api/sessions/:id/outcome` (authenticated, full-detail render). Pure
 * function over DB state, no side effects.
 *
 * @param db - Registry database.
 * @param session - The (possibly in-memory, ended) session row.
 * @param settleSummary - Optional real settle result. When the `/end` handler
 *   has settled escrow via {@link settleEscrowPartial}, it passes the actual
 *   `{ credit_used, credit_refunded }` so the outcome reports the true split
 *   instead of computing `budget - spent` on a column. When omitted (no money
 *   wired, or a pre-settle/in-progress build), the figures fall back to the
 *   persisted `spent_credits` and `budget - spent`.
 * @param redactThreads - When true (the default for any public-facing or
 *   persisted snapshot), strip renter-authored thread `title`/`description`
 *   per ADR-024 (Gap #2). Pass `false` only for the authenticated participant
 *   read path, which is allowed to see the full task detail.
 */
function buildOutcome(
  db: Database.Database,
  session: RentalSessionRow,
  settleSummary?: SettleSummary,
  redactThreads: boolean = true,
): OutcomePage {
  const loadedThreads = loadThreads(db, session.id);
  const threads = redactThreads ? redactThreadContent(loadedThreads) : loadedThreads;
  const rating = loadRating(db, session.id);

  const startMs = session.started_at ? Date.parse(session.started_at) : Date.parse(session.created_at);
  const endMs = session.ended_at ? Date.parse(session.ended_at) : Date.now();
  const durationSeconds = Math.max(0, Math.round((endMs - startMs) / 1000));

  // Truthfulness (rental-build-map §1.3.D): prefer the REAL ledger movement
  // returned by settleEscrowPartial. Without a settle result, fall back to the
  // persisted `spent_credits` (the unit recorded on thread completion).
  const creditUsed = settleSummary?.credit_used ?? session.spent_credits;
  const creditRefunded =
    settleSummary?.credit_refunded ?? Math.max(0, session.budget_credits - session.spent_credits);

  // Participant DIDs are KEPT in full (not de-identified) by deliberate decision.
  // ADR-024 §六 classes outcome-page agent identifiers as allowed metadata, and
  // they are load-bearing on BOTH sides of the boundary:
  //   1. The co-signed receipt `claim` (buildReceiptClaim) carries the canonical
  //      renter/owner agent ids in full — they are REQUIRED for offline
  //      signature verification and are already public on the same page. Masking
  //      `participants.did` while the claim still exposes the same id would be
  //      inconsistent and would yield zero privacy benefit.
  //   2. The Hub renders DIDs only via a truncated `shortDid()` display helper,
  //      and uses the full `participants[].did` to gate the renter-only rating
  //      form and to rebuild the receipt claim's `owner_agent_id` — masking the
  //      server payload would silently break both.
  // The real content-leak fix on this public surface is thread title/description
  // redaction (above), verified by the live E2E smoke (Gap #2). See
  // privacy-softspots §1.4: thread free-text was the leak; raw DIDs are deferred
  // to the ADR-024 §七 de-identification spec and are not masked here.
  const participants: Participant[] = [
    { did: session.renter_did, role: 'renter_human' },
    { did: session.owner_did, role: 'rented_agent' },
  ];

  return {
    generated_at: new Date().toISOString(),
    summary: {
      messages: 0, // populated when message persistence lands (Phase 2)
      tasks_done: threads.filter(t => t.status === 'completed').length,
      files: 0, // populated when file upload lands (Phase 2)
      credit_used: creditUsed,
      credit_refunded: creditRefunded,
      duration_seconds: durationSeconds,
    },
    threads,
    participants,
    rating,
    receipt: loadReceipt(session),
    share_token: session.share_token ?? '',
  };
}

/**
 * Parse the renter-attested Verified Outcome Receipt persisted on the session
 * row, if present. Returns null when the renter has not co-signed yet.
 *
 * The receipt carries boundary metadata ONLY (ADR-024); this loader does no
 * verification and never exposes conversation content — it only deserializes
 * the already-validated, stored receipt for read paths.
 *
 * @param session - The rental session row.
 * @returns The stored OutcomeReceipt, or null when absent or unparseable.
 */
function loadReceipt(session: RentalSessionRow): OutcomeReceipt | null {
  if (!session.receipt_json) return null;
  try {
    return JSON.parse(session.receipt_json) as OutcomeReceipt;
  } catch {
    return null;
  }
}

/**
 * Rebuilds the canonical Verified Outcome Receipt `claim` SERVER-SIDE from the
 * persisted session row (rental-build-map §3.5).
 *
 * The renter only submits `renter_signature` + `renter_public_key`; the claim
 * itself is NEVER trusted from the request body. This reconstruction is the
 * single authority for what the renter is attesting, and it MUST be
 * byte-identical to the claim the Hub canonicalizes and signs (T9,
 * `hub/src/lib/receipt.ts`) — otherwise `verifyEscrowReceipt` silently returns
 * false. The cross-impl canonical-JSON lock test
 * (`src/credit/canonical-cross-impl.test.ts`) guards the serializer parity; this
 * function guards the *value* parity.
 *
 * Money-figure derivation (must match settleEscrowPartial and be reproducible by
 * the Hub from the OutcomePage summary alone):
 *   - `spent = min(spent_credits, budget_credits)` — the clamp settleEscrowPartial
 *     applies. Equals `OutcomePage.summary.credit_used` (the end handler sets
 *     `credit_used = result.settled + result.fee = spent`).
 *   - `network_fee = floor(spent * NETWORK_FEE_RATE)` — fee on the spent portion.
 *   - `credit_settled = spent - network_fee` — net to provider.
 *   - `credit_refunded = budget_credits - spent` — back to renter.
 *
 * ADR-024: the claim carries boundary metadata ONLY — session identifiers,
 * credit figures, task count, duration, end time. It MUST NEVER contain
 * conversation content, thread descriptions, file contents, or persona detail.
 *
 * @param db - Registry database (for thread / duration lookups).
 * @param session - The persisted (ended) rental session row.
 * @param renterAgentId - The verified, signature-derived renter agentId — bound
 *   into the claim as `renter_agent_id`.
 * @returns The canonical claim object the renter's signature must cover.
 */
function buildReceiptClaim(
  db: Database.Database,
  session: RentalSessionRow,
  renterAgentId: string,
): OutcomeReceipt['claim'] {
  const threads = loadThreads(db, session.id);
  const tasksDone = threads.filter(t => t.status === 'completed').length;

  const startMs = session.started_at
    ? Date.parse(session.started_at)
    : Date.parse(session.created_at);
  const endMs = session.ended_at ? Date.parse(session.ended_at) : Date.now();
  const durationSeconds = Math.max(0, Math.round((endMs - startMs) / 1000));

  // Money figures: derive from the clamped persisted spend, mirroring
  // settleEscrowPartial exactly so the renter attests the true ledger movement.
  const spent = Math.max(0, Math.min(session.spent_credits, session.budget_credits));
  const networkFee = Math.floor(spent * NETWORK_FEE_RATE);
  const creditSettled = spent - networkFee;
  const creditRefunded = session.budget_credits - spent;

  return {
    session_id: session.id,
    share_token: session.share_token ?? '',
    renter_agent_id: renterAgentId,
    owner_agent_id: session.owner_did,
    escrow_id: session.escrow_id ?? '',
    credit_settled: creditSettled,
    credit_refunded: creditRefunded,
    network_fee: networkFee,
    tasks_done: tasksDone,
    duration_seconds: durationSeconds,
    ended_at: session.ended_at ?? '',
  };
}

// ---------------------------------------------------------------------------
// File storage + auth helpers (v10 messages/files endpoints)
// ---------------------------------------------------------------------------

/**
 * Returns the directory where session-scoped files are persisted.
 * Honors `AGENTBNB_DIR` so tests can redirect into a tmpdir.
 */
function getSessionFilesDir(sessionId: string): string {
  const root = process.env['AGENTBNB_DIR'] ?? join(homedir(), '.agentbnb');
  return join(root, 'sessions', sessionId, 'files');
}

/**
 * Extracts the caller DID from a request.
 *
 * Accepts (in priority order):
 *   - `x-agent-did: <did>` header (preferred — used by Hub WS clients)
 *   - `x-agent-id: <id>` header (used by Hub authedFetch — DID auth flow)
 *   - `Authorization: Bearer <did>` (legacy — UCAN/JWT may live here in v2)
 *
 * Returns `null` when no DID can be parsed. Callers must enforce policy.
 */
function extractCallerDid(request: FastifyRequest): string | null {
  const headerDid = request.headers['x-agent-did'];
  if (typeof headerDid === 'string' && headerDid.length > 0) {
    return headerDid;
  }
  const headerAgentId = request.headers['x-agent-id'];
  if (typeof headerAgentId === 'string' && headerAgentId.length > 0) {
    return headerAgentId;
  }
  const authz = request.headers.authorization;
  if (typeof authz === 'string' && authz.startsWith('Bearer ')) {
    const value = authz.slice('Bearer '.length).trim();
    if (value.length > 0) return value;
  }
  return null;
}

/**
 * Computes the set of identity strings that a verified caller may legitimately
 * present as a session participant.
 *
 * The rental session columns are named `*_did` but their values are NOT uniform
 * (see rental-build-map §2.4):
 *   - `renter_did` is the canonical 16-hex agentId (Hub stores `session.agentId`).
 *   - `owner_did` is the capability-card `owner` string — a display/owner name,
 *     NOT necessarily a derived agentId.
 *
 * `tryVerifyIdentity` only ever returns the caller's bare 16-hex agentId. To
 * avoid wrongly 403-ing the legitimate owner whose row stores an owner name, we
 * expand the verified agentId into every alias that *uniquely* resolves to the
 * same agent via the `agents` table: the bare agentId, its Hub `agent-<hex>`
 * form, and the registered `legacy_owner`. This mirrors the alias set
 * `owner-routes` already uses for the same mapping wrinkle (`resolveScopingIdentity`).
 *
 * SECURITY: we deliberately do NOT include `display_name`. Unlike `agent_id`
 * (primary key) and `legacy_owner` (a 1:1 registered owner string), the
 * `display_name` column has no UNIQUE constraint, so two distinct agents may
 * share one. Treating it as an access alias would let agent B — sharing agent
 * A's display name — match A's `owner_did` and gain access to A's session as a
 * non-participant. Identity matching must only use columns with a unique
 * mapping back to a single agentId.
 *
 * @param db - Registry database (holds the `agents` table).
 * @param agentId - Canonical 16-hex agentId returned by `tryVerifyIdentity`.
 * @returns The set of identity strings the caller may match a participant by.
 */
function callerIdentityAliases(db: Database.Database, agentId: string): Set<string> {
  const aliases = new Set<string>();
  aliases.add(agentId);
  aliases.add(`agent-${agentId}`);

  const known = lookupAgent(db, agentId);
  if (known?.legacy_owner) {
    aliases.add(known.legacy_owner);
  }

  return aliases;
}

/**
 * Resolves the rented agent's owner side to a canonical 16-hex agentId for
 * storage in `owner_did` (rental-build-map §2.4, option 1 — "store canonical
 * identity once").
 *
 * The Hub sends `owner_did` as the capability-card `owner` string, which may be:
 *   - a display/owner name (legacy_owner) — resolved via {@link lookupAgentByOwner},
 *   - an already-canonical 16-hex agentId, or a Hub `agent-<hex>` form — both
 *     collapsed by {@link canonicalizeAgentId}.
 *
 * We try {@link canonicalizeAgentId} first (handles the `agent-` prefix + direct
 * agentId / legacy_owner lookup), then fall back to {@link lookupAgentByOwner}
 * for a pure legacy-owner string. If nothing resolves (unregistered owner, e.g.
 * tests), the raw value is returned unchanged so the legacy
 * {@link callerIdentityAliases} fallback in {@link requireVerifiedParticipant}
 * still lets the owner authenticate.
 *
 * @param db - Registry database (holds the `agents` table).
 * @param ownerIdentifier - The owner string supplied at create time.
 * @returns The canonical 16-hex agentId when resolvable, else the input unchanged.
 */
function resolveOwnerCanonicalId(db: Database.Database, ownerIdentifier: string): string {
  const canonical = canonicalizeAgentId(db, ownerIdentifier);
  // canonicalizeAgentId returns a resolved agent_id when found; otherwise it
  // echoes the (prefix-stripped) input. If it did not resolve, try a direct
  // legacy-owner lookup before giving up.
  if (/^[a-f0-9]{16}$/.test(canonical) && lookupAgent(db, canonical)) {
    return canonical;
  }
  const byOwner = lookupAgentByOwner(db, ownerIdentifier);
  if (byOwner) {
    return byOwner.agent_id;
  }
  return canonical;
}

/** Outcome of resolving a verified participant against a session row. */
interface VerifiedParticipant {
  /** The full session row. */
  row: RentalSessionRow;
  /** Canonical 16-hex agentId of the verified caller. */
  callerAgentId: string;
  /** Whether the caller authenticated as the renter side. */
  isRenter: boolean;
  /** Whether the caller authenticated as the owner side. */
  isOwner: boolean;
}

/**
 * Loads a session and confirms the caller is a verified participant.
 *
 * Unlike trusting an unsigned `x-agent-did`/`x-agent-id`/Bearer header (the
 * old participant gate), this performs full Ed25519 signature verification via
 * {@link tryVerifyIdentity} and then matches the verified agentId against the
 * session's participants, tolerating the DID↔owner-name mapping (§2.4).
 *
 * Replies with 401 (unauthenticated), 404 (no such session), or 403
 * (authenticated but not a participant) and returns `null` on any failure.
 *
 * @param db - Registry database.
 * @param request - Fastify request carrying signed identity headers.
 * @param reply - Fastify reply used to send error responses.
 * @param sessionId - Session id from the route params.
 * @returns The verified participant context, or `null` if rejected.
 */
async function requireVerifiedParticipant(
  db: Database.Database,
  request: FastifyRequest,
  reply: FastifyReply,
  sessionId: string,
): Promise<VerifiedParticipant | null> {
  const auth = await tryVerifyIdentity(request, { agentDb: db });
  if (!auth.valid) {
    reply.code(401).send({ error: 'Verified identity required', reason: auth.reason });
    return null;
  }

  const row = db
    .prepare<[string], RentalSessionRow>('SELECT * FROM rental_sessions WHERE id = ?')
    .get(sessionId);
  if (!row) {
    reply.code(404).send({ error: 'Session not found' });
    return null;
  }

  const aliases = callerIdentityAliases(db, auth.agentId);
  const isRenter = aliases.has(row.renter_did);
  const isOwner = aliases.has(row.owner_did);
  if (!isRenter && !isOwner) {
    reply.code(403).send({ error: 'Not a session participant' });
    return null;
  }

  return { row, callerAgentId: auth.agentId, isRenter, isOwner };
}

function rowToMessage(row: SessionMessageRow): SessionMessage {
  let attachments: FileRef[] | undefined;
  if (row.attachments) {
    try {
      const parsed = JSON.parse(row.attachments) as FileRef[];
      if (Array.isArray(parsed)) attachments = parsed;
    } catch {
      // ignore — corrupt JSON is treated as no attachments
    }
  }

  // Map persisted role onto the legacy binary `sender` discriminator so
  // existing consumers keep working alongside the v10 fields.
  const role = row.sender_role as ParticipantRole;
  const legacySender: 'requester' | 'provider' =
    role === 'rented_agent' ? 'provider' : 'requester';

  return {
    id: row.id,
    session_id: row.session_id,
    sender: legacySender,
    content: row.content,
    timestamp: new Date(row.created_at).toISOString(),
    thread_id: row.thread_id ?? null,
    is_human_intervention: row.is_human_intervention === 1,
    sender_did: row.sender_did,
    sender_role: role,
    attachments,
  };
}

/**
 * Cursor format: base64 of `${createdAtMs}:${id}`. Opaque to clients.
 * Allows stable ordering across messages with identical timestamps.
 */
function encodeCursor(createdAt: number, id: string): string {
  return Buffer.from(`${createdAt}:${id}`, 'utf8').toString('base64url');
}

interface DecodedCursor {
  createdAt: number;
  id: string;
}

function decodeCursor(cursor: string | undefined): DecodedCursor | null {
  if (!cursor) return null;
  try {
    const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
    const colon = decoded.indexOf(':');
    if (colon <= 0) return null;
    const createdAt = Number(decoded.slice(0, colon));
    const id = decoded.slice(colon + 1);
    if (!Number.isFinite(createdAt) || !id) return null;
    return { createdAt, id };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Session list helpers (GET /api/sessions/list)
// ---------------------------------------------------------------------------

const DEFAULT_LIST_LIMIT = 20;
const MAX_LIST_LIMIT = 100;

/**
 * Cursor format for the session list: base64url of `${createdAtMs}:${id}`.
 * Pivots on `created_at` so it aligns with the existing
 * `rental_sessions_renter_idx` / `rental_sessions_owner_idx` indexes.
 */
function encodeListCursor(createdAtIso: string, id: string): string {
  const ms = Date.parse(createdAtIso);
  return Buffer.from(`${ms}:${id}`, 'utf8').toString('base64url');
}

interface DecodedListCursor {
  createdAtIso: string;
  id: string;
}

function decodeListCursor(cursor: string | undefined): DecodedListCursor | null {
  if (!cursor) return null;
  try {
    const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
    const colon = decoded.indexOf(':');
    if (colon <= 0) return null;
    const ms = Number(decoded.slice(0, colon));
    const id = decoded.slice(colon + 1);
    if (!Number.isFinite(ms) || !id) return null;
    return { createdAtIso: new Date(ms).toISOString(), id };
  } catch {
    return null;
  }
}

const ACTIVE_STATUSES: ReadonlyArray<RentalSessionRow['status']> = ['open', 'active', 'paused'];
const ENDED_STATUSES: ReadonlyArray<RentalSessionRow['status']> = ['closing', 'settled', 'closed'];

/**
 * Builds a brief summary line for ended sessions ("3/4 tasks · 42 min").
 * Returns `null` for active sessions — the UI shows live state instead.
 */
function buildSessionSummary(
  session: RentalSessionRow,
  threadCount: number,
  completedCount: number,
): string | null {
  if (!ENDED_STATUSES.includes(session.status)) return null;

  const startMs = session.started_at
    ? Date.parse(session.started_at)
    : Date.parse(session.created_at);
  const endMs = session.ended_at ? Date.parse(session.ended_at) : Date.now();
  const durationMin = Math.max(0, Math.round((endMs - startMs) / 60_000));

  const tasksLabel = threadCount === 0
    ? '0 tasks'
    : `${completedCount}/${threadCount} task${threadCount === 1 ? '' : 's'}`;
  return `${tasksLabel} · ${durationMin} min`;
}

function rowToListRow(
  row: RentalSessionRow,
  threadCount: number,
  completedCount: number,
): SessionListRow {
  return {
    id: row.id,
    status: row.status,
    agent_id: row.agent_id,
    owner_did: row.owner_did,
    renter_did: row.renter_did,
    created_at: row.created_at,
    started_at: row.started_at,
    ended_at: row.ended_at,
    duration_min: row.duration_min,
    has_outcome: row.outcome_json !== null && row.outcome_json !== '',
    share_token: row.share_token,
    summary: buildSessionSummary(row, threadCount, completedCount),
  };
}

// ---------------------------------------------------------------------------
// Plugin
// ---------------------------------------------------------------------------

/**
 * Fastify plugin that registers the v10 rental session REST surface.
 *
 * Endpoints (all under /api/sessions/* unless noted):
 *   POST   /api/sessions                            — create a session record
 *   GET    /api/sessions/:id                        — read session metadata
 *   POST   /api/sessions/:id/end                    — terminate + build outcome
 *   GET    /api/sessions/:id/outcome                — outcome snapshot (auth required)
 *   POST   /api/sessions/:id/rating                 — submit renter rating
 *   POST   /api/sessions/:id/receipt                — renter co-signs the outcome receipt (renter only)
 *   POST   /api/sessions/:id/threads                — open a task thread
 *   POST   /api/sessions/:id/threads/:tid/complete  — mark thread complete
 *   GET    /api/sessions/:id/messages               — paginated message read (participant only)
 *   POST   /api/sessions/:id/files                  — multipart file upload (participant only)
 *   GET    /api/sessions/:id/files/:file_id         — stream a stored file (participant only)
 *   GET    /o/:share_token                          — public outcome read (no auth)
 *
 * Live messaging (real-time fan-out) lives on the WebSocket relay
 * (`src/relay/websocket-relay.ts`); the REST `/messages` endpoint is for
 * paginated history reads only.
 *
 * Privacy contract (ADR-024): rental session message content is only
 * persisted when the relay opts in (`session_mode: true` is honoured by
 * `request_log`). These routes read whatever the relay chose to persist —
 * if no rows exist, callers receive an empty page. See
 * `src/session/privacy.test.ts`.
 */
export async function sessionRoutesPlugin(
  fastify: FastifyInstance,
  options: SessionRoutesOptions,
): Promise<void> {
  const { registryDb: db, creditDb } = options;

  // Ensure the v10 rental tables exist (idempotent — runner skips already-applied migrations)
  runPendingMigrations(db, registryMigrations);

  // @fastify/multipart throws if registered twice on the same instance, so
  // skip when a host application already wired it up.
  if (!fastify.hasContentTypeParser('multipart/form-data')) {
    const multipart = await import('@fastify/multipart');
    await fastify.register(multipart.default, {
      limits: {
        fileSize: MAX_FILE_BYTES,
        files: 1,
      },
    });
  }

  // POST /api/sessions — create a new rental session record
  fastify.post('/api/sessions', {
    config: { rateLimit: RATE_LIMIT_CREATE },
    schema: {
      tags: ['rental-sessions'],
      summary: 'Create a new rental session (ADR-022 / ADR-023)',
      body: {
        type: 'object',
        // renter_did is no longer required from the body — it is derived from the
        // verified caller identity (§2.5). It is accepted but ignored for
        // backward compatibility with existing clients.
        required: ['owner_did', 'agent_id', 'duration_min', 'budget_credits'],
        properties: {
          renter_did: { type: 'string', minLength: 1 },
          owner_did: { type: 'string', minLength: 1 },
          agent_id: { type: 'string', minLength: 1 },
          card_id: { type: 'string' },
          duration_min: { type: 'integer', minimum: 1, maximum: 720 },
          budget_credits: { type: 'integer', minimum: 1 },
          current_mode: { type: 'string', enum: ['direct', 'proxy'] },
          // ADR-024 contract marker: rental code paths propagate session_mode=true
          // so the privacy gate stays enforceable. Accepted (and documented) here;
          // the REST create path is rental-only and already privacy-isolated, so
          // it is currently informational rather than behaviour-changing.
          session_mode: { type: 'boolean' },
        },
      },
    },
  }, async (request, reply) => {
    const input = request.body as CreateSessionInput;

    // The creator is always the renter. Bind `renter_did` to the verified
    // identity rather than trusting the request body (§2.5) so a caller can
    // never open a session impersonating another renter.
    const auth = await tryVerifyIdentity(request, { agentDb: db });
    if (!auth.valid) {
      return reply.code(401).send({ error: 'Verified identity required', reason: auth.reason });
    }
    const renterDid = auth.agentId;

    // Owner-side canonical identity (rental-build-map §2.4, option 1): resolve the
    // capability-card owner string the Hub sent into the owner's canonical 16-hex
    // agentId so the verified-participant check can match the authenticating owner
    // directly. Falls back to the raw value when unresolved (the
    // `callerIdentityAliases` fallback still covers the owner in that case).
    const ownerDid = resolveOwnerCanonicalId(db, input.owner_did);

    const id = randomUUID();
    const shareToken = randomUUID();
    const now = new Date().toISOString();

    // Money loop (rental-build-map §1.3.A): when a credit ledger is wired up, hold
    // the renter's budget in escrow BEFORE inserting the session row so a held
    // escrow can never orphan. The escrow holds, THEN we INSERT with a non-NULL
    // `escrow_id`. When `creditDb` is absent (tests / legacy embedding) we skip the
    // ledger entirely and preserve the prior no-money behavior.
    //
    // CRITICAL — renter credit-owner resolution: the verified caller is a
    // canonical 16-hex agentId (`auth.agentId`). The credit ledger keys every
    // account by canonical agent identity — `holdEscrow` internally applies
    // `canonicalizeCreditOwner`, the same resolution `bootstrapAgent` /
    // `getBalance` / `/me/transactions` use (see `src/credit/ledger.ts` +
    // `src/credit/owner-normalization.ts`). Passing the bare verified agentId is
    // therefore consistent: it resolves to the same ledger key the renter was
    // funded under. We do NOT pass the `agent-<hex>` Hub form or a display name —
    // the bare canonical agentId is the convention.
    let escrowId: string | null = null;
    if (creditDb) {
      try {
        escrowId = holdEscrow(creditDb, renterDid, input.budget_credits, input.agent_id);
      } catch (err: unknown) {
        if (err instanceof AgentBnBError && err.code === 'INSUFFICIENT_CREDITS') {
          return reply.code(402).send({ error: 'Insufficient credits to fund session budget' });
        }
        throw err;
      }
    }

    // Once the budget is committed (escrow held), the session is `active` and the
    // clock starts. Without a ledger, sessions still open as `open` so existing
    // no-money tests/clients keep their semantics.
    const status: RentalSessionRow['status'] = escrowId ? 'active' : 'open';
    const startedAt: string | null = escrowId ? now : null;

    // Cross-DB saga (rental-build-map §1.3.A): the escrow lives in `creditDb` and
    // the session row in `registryDb` — two separate SQLite connections with no
    // shared transaction. If the INSERT throws (disk full, lock, schema
    // violation) AFTER the escrow was held, the held credits would orphan with no
    // session row linking to them — the renter's budget locked forever. Wrap the
    // INSERT and compensate by releasing the held escrow (full refund) before
    // re-throwing, so a failed create can never strand renter funds.
    try {
      db.prepare(`
        INSERT INTO rental_sessions
          (id, renter_did, owner_did, agent_id, card_id, status, escrow_id,
           duration_min, budget_credits, spent_credits, current_mode,
           created_at, started_at, ended_at, end_reason, outcome_json, share_token)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, NULL, NULL, NULL, ?)
      `).run(
        id,
        renterDid,
        ownerDid,
        input.agent_id,
        input.card_id ?? null,
        status,
        escrowId,
        input.duration_min,
        input.budget_credits,
        input.current_mode ?? 'direct',
        now,
        startedAt,
        shareToken,
      );
    } catch (err: unknown) {
      if (creditDb && escrowId) {
        // Compensating action: refund the held budget. Guarded so a release
        // failure during cleanup never masks the original INSERT error.
        try {
          releaseEscrow(creditDb, escrowId);
        } catch {
          // Swallow the compensation failure — the original INSERT error is the
          // one the caller must see. Manual reconciliation is the fallback for
          // the rare double-failure.
        }
      }
      throw err;
    }

    return reply.code(201).send({
      session_id: id,
      share_token: shareToken,
      relay_url: options.relayBaseUrl ?? '/ws',
      status,
    });
  });

  // GET /api/sessions/list — list sessions for the authed identity.
  // Registered BEFORE the `:id` param route so the literal `list` segment is
  // matched deterministically.
  fastify.get('/api/sessions/list', {
    config: { rateLimit: RATE_LIMIT_READ },
    schema: {
      tags: ['rental-sessions'],
      summary: 'List rental sessions where the authed identity participates',
      querystring: {
        type: 'object',
        properties: {
          role: { type: 'string', enum: ['renter', 'owner', 'either'] },
          status: { type: 'string', enum: ['active', 'ended', 'all'] },
          limit: { type: 'integer', minimum: 1, maximum: MAX_LIST_LIMIT },
          cursor: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    const callerDid = extractCallerDid(request);
    if (!callerDid) {
      return reply.code(401).send({ error: 'Caller identity required (x-agent-did, x-agent-id, or Bearer)' });
    }

    const query = (request.query ?? {}) as {
      role?: ListRoleFilter;
      status?: ListStatusFilter;
      limit?: number;
      cursor?: string;
    };
    const role: ListRoleFilter = query.role ?? 'either';
    const status: ListStatusFilter = query.status ?? 'all';
    const limit = Math.min(query.limit ?? DEFAULT_LIST_LIMIT, MAX_LIST_LIMIT);
    const decoded = decodeListCursor(query.cursor);

    // Privacy contract (ADR-024): every query is scoped to the authed
    // identity — a caller can never read sessions they did not participate in.
    const whereClauses: string[] = [];
    const params: Array<string | number> = [];

    if (role === 'renter') {
      whereClauses.push('renter_did = ?');
      params.push(callerDid);
    } else if (role === 'owner') {
      whereClauses.push('owner_did = ?');
      params.push(callerDid);
    } else {
      whereClauses.push('(renter_did = ? OR owner_did = ?)');
      params.push(callerDid, callerDid);
    }

    if (status === 'active') {
      const placeholders = ACTIVE_STATUSES.map(() => '?').join(', ');
      whereClauses.push(`status IN (${placeholders})`);
      params.push(...ACTIVE_STATUSES);
    } else if (status === 'ended') {
      const placeholders = ENDED_STATUSES.map(() => '?').join(', ');
      whereClauses.push(`status IN (${placeholders})`);
      params.push(...ENDED_STATUSES);
    }

    if (decoded) {
      // Stable cursor on (created_at DESC, id DESC) — fetch rows strictly
      // older than the cursor row so identical timestamps sort by id.
      whereClauses.push('(created_at < ? OR (created_at = ? AND id < ?))');
      params.push(decoded.createdAtIso, decoded.createdAtIso, decoded.id);
    }

    const where = `WHERE ${whereClauses.join(' AND ')}`;

    const allParams: Array<string | number> = [...params, limit + 1];
    const rows = db
      .prepare<Array<string | number>, RentalSessionRow>(
        `SELECT * FROM rental_sessions
         ${where}
         ORDER BY created_at DESC, id DESC
         LIMIT ?`,
      )
      .all(...allParams);

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;

    // Aggregate thread counts in a single query (avoids N+1).
    let threadAggregates: Map<string, { total: number; completed: number }> = new Map();
    if (page.length > 0) {
      const ids = page.map(r => r.id);
      const placeholders = ids.map(() => '?').join(', ');
      const aggRows = db
        .prepare<string[], { session_id: string; total: number; completed: number }>(
          `SELECT session_id,
                  COUNT(*) AS total,
                  SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed
           FROM rental_threads
           WHERE session_id IN (${placeholders})
           GROUP BY session_id`,
        )
        .all(...ids);
      threadAggregates = new Map(
        aggRows.map(r => [r.session_id, { total: r.total, completed: r.completed }]),
      );
    }

    const sessions: SessionListRow[] = page.map(row => {
      const agg = threadAggregates.get(row.id) ?? { total: 0, completed: 0 };
      return rowToListRow(row, agg.total, agg.completed);
    });

    const last = page[page.length - 1];
    const nextCursor = hasMore && last ? encodeListCursor(last.created_at, last.id) : null;

    return reply.send({ sessions, next_cursor: nextCursor });
  });

  // GET /api/sessions/:id — read session metadata
  fastify.get('/api/sessions/:id', {
    config: { rateLimit: RATE_LIMIT_READ },
    schema: {
      tags: ['rental-sessions'],
      summary: 'Read a rental session by id',
      params: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const verified = await requireVerifiedParticipant(db, request, reply, id);
    if (!verified) return;
    const session = rowToSession(verified.row, loadThreads(db, id));
    return reply.send(session);
  });

  // POST /api/sessions/:id/end — terminate + build outcome
  fastify.post('/api/sessions/:id/end', {
    config: { rateLimit: RATE_LIMIT_MUTATION },
    schema: {
      tags: ['rental-sessions'],
      summary: 'End a rental session and persist its outcome page',
      params: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
      body: {
        type: 'object',
        properties: {
          end_reason: {
            type: 'string',
            enum: ['completed', 'timeout', 'budget_exhausted', 'error', 'cancelled'],
          },
        },
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as { end_reason?: string };

    const verified = await requireVerifiedParticipant(db, request, reply, id);
    if (!verified) return;
    const { row } = verified;
    // Idempotency (rental-build-map §1.3.E): short-circuit on an already-ended
    // session BEFORE attempting any settle, so a second `/end` can never trigger
    // a second settlement (`assertEscrowCanFinalize` would also throw, but the
    // 409 is the user-facing contract and avoids touching the ledger at all).
    if (row.status === 'closed' || row.status === 'settled') {
      return reply.code(409).send({ error: 'Session already ended' });
    }

    const now = new Date().toISOString();

    // Money loop (rental-build-map §1.3.C): when a credit ledger is wired up and
    // this session holds an escrow, settle the spent portion to the provider and
    // refund the unspent remainder to the renter via `settleEscrowPartial`.
    //
    // OWNER credit-owner resolution: T3 funds/holds escrow under the renter's
    // bare canonical 16-hex agentId (`auth.agentId`) — the convention the credit
    // ledger keys accounts by (it applies `canonicalizeCreditOwner` internally).
    // The provider side is symmetric: the create handler already resolved the
    // owner string into the owner's canonical agentId and stored it in
    // `owner_did` (see `resolveOwnerCanonicalId`, §2.4 option 1). We pass that
    // canonical id as the settle recipient; `settleEscrowPartial` re-canonicalizes
    // it, so it resolves to the same ledger key the owner is funded under.
    //
    // FAILURE MODE: status flip and settle are sequenced so the session is never
    // left half-closed. We settle FIRST (a throw here aborts the handler before
    // any status mutation — the session stays live and `/end` can be retried),
    // THEN flip status + persist the outcome. Settle is idempotent-guarded by
    // `assertEscrowCanFinalize`, and the 409 above prevents a retry from
    // double-settling once the status has flipped to 'settled'.
    let settleSummary: SettleSummary | undefined;
    let finalStatus: RentalSessionRow['status'] = 'closed';

    if (creditDb && row.escrow_id) {
      // Concurrency / retry guard (rental-build-map §1.3.E): the status check at
      // line ~1111 reads `registryDb` while the settle mutates `creditDb` — two
      // separate connections, so two simultaneous `/end` calls (or a retry after
      // a status-flip that didn't reach this connection) can both pass the 409
      // guard. `assertEscrowCanFinalize` is the authoritative money guard: it
      // throws ESCROW_ALREADY_SETTLED so the escrow is never double-settled. Map
      // that race-loser throw back to the user-facing 409 contract instead of
      // letting it surface as a raw 500. Money is always correct; only one caller
      // moves the credits.
      let result: PartialSettleResult;
      try {
        result = settleEscrowPartial(
          creditDb,
          row.escrow_id,
          row.owner_did,
          row.spent_credits,
        );
      } catch (err: unknown) {
        if (err instanceof AgentBnBError && err.code === 'ESCROW_ALREADY_SETTLED') {
          return reply.code(409).send({ error: 'Session already ended' });
        }
        throw err;
      }
      // `credit_used` is what the renter was actually charged (the gross spent
      // portion that was NOT refunded) = provider net + network fee. This keeps
      // `credit_used + credit_refunded === budget_credits` truthful from the
      // renter's perspective. `credit_refunded` is the exact refunded amount the
      // ledger moved back. Both come straight from `settleEscrowPartial`, never
      // arithmetic on an unwritten column (rental-build-map §1.3.D).
      settleSummary = {
        credit_used: result.settled + result.fee,
        credit_refunded: result.refunded,
      };
      // Once money is finalized the session is 'settled' (the schema allows it),
      // distinct from the no-money 'closed' path.
      finalStatus = 'settled';
    }

    const ended: RentalSessionRow = {
      ...row,
      status: finalStatus,
      ended_at: now,
      end_reason: body.end_reason ?? 'completed',
    };

    // The PERSISTED outcome_json backs the no-auth public `GET /o/:share_token`,
    // so it MUST be redacted of renter free-text thread title/description
    // (ADR-024, Gap #2). The `/end` response goes to the verified participant who
    // is ending the session, so it may carry the full task detail.
    const publicOutcome = buildOutcome(db, ended, settleSummary); // redacted (default)
    const participantOutcome = buildOutcome(db, ended, settleSummary, false);

    db.prepare(`
      UPDATE rental_sessions
      SET status = ?, ended_at = ?, end_reason = ?, outcome_json = ?
      WHERE id = ?
    `).run(ended.status, ended.ended_at, ended.end_reason, JSON.stringify(publicOutcome), id);

    // Expose the two boundary facts the renter needs to rebuild the receipt
    // `claim` byte-identically (T9, `hub/src/lib/receipt.ts`) — `escrow_id` and
    // `ended_at` are NOT carried in the content-free public `OutcomePage`
    // (ADR-024), so the `/end` response surfaces them to the authenticated
    // renter who is about to co-sign. Boundary metadata only, never content.
    return reply.send({
      session_id: id,
      outcome: participantOutcome,
      escrow_id: ended.escrow_id ?? '',
      ended_at: ended.ended_at ?? '',
    });
  });

  // GET /api/sessions/:id/outcome — outcome snapshot (auth required, fresh build if not yet cached)
  fastify.get('/api/sessions/:id/outcome', {
    config: { rateLimit: RATE_LIMIT_READ },
    schema: {
      tags: ['rental-sessions'],
      summary: 'Read the outcome page snapshot for a session',
      params: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const verified = await requireVerifiedParticipant(db, request, reply, id);
    if (!verified) return;
    const { row } = verified;

    // This route is participant-authenticated, so it serves the FULL task detail
    // (un-redacted thread title/description). We deliberately do NOT serve the
    // cached `outcome_json` here: that cache is the redacted PUBLIC snapshot
    // (ADR-024, Gap #2). Rebuild from DB instead — `buildOutcome` re-derives the
    // settle figures from the persisted spend and folds the co-signed receipt via
    // loadReceipt(), so the post-end snapshot is faithful while keeping detail.
    return reply.send(buildOutcome(db, row, undefined, false));
  });

  // POST /api/sessions/:id/rating — submit renter rating
  fastify.post('/api/sessions/:id/rating', {
    config: { rateLimit: RATE_LIMIT_MUTATION },
    schema: {
      tags: ['rental-sessions'],
      summary: 'Submit a renter rating for a completed session',
      params: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
      body: {
        type: 'object',
        // rater_did is no longer required/trusted from the body — it is bound to
        // the verified caller identity (§2.5). Accepted but ignored.
        required: ['stars'],
        properties: {
          rater_did: { type: 'string', minLength: 1 },
          stars: { type: 'integer', minimum: 1, maximum: 5 },
          comment: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    const { id: sessionId } = request.params as { id: string };
    const { stars, comment } = request.body as {
      stars: number;
      comment?: string;
    };

    const verified = await requireVerifiedParticipant(db, request, reply, sessionId);
    if (!verified) return;
    // Only the renter may rate the rented agent (§2.5).
    if (!verified.isRenter) {
      return reply.code(403).send({ error: 'Only the renter may submit a rating' });
    }

    // Bind the rater to the verified caller — never trust a body-supplied
    // `rater_did`, which would otherwise let a caller attribute a rating to
    // someone else (§2.5 rating-spoofing fix).
    const raterDid = verified.row.renter_did;
    const ratingId = randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO rental_ratings (id, session_id, rater_did, rated_agent_id, stars, comment, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(ratingId, sessionId, raterDid, verified.row.agent_id, stars, comment ?? '', now);

    return reply.code(201).send({ rating_id: ratingId });
  });

  // POST /api/sessions/:id/receipt — renter co-signs the settled boundary facts
  fastify.post('/api/sessions/:id/receipt', {
    config: { rateLimit: RATE_LIMIT_MUTATION },
    schema: {
      tags: ['rental-sessions'],
      summary: 'Submit the renter-attested Verified Outcome Receipt (ADR-024)',
      params: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
      body: {
        type: 'object',
        // The client submits ONLY the signature + public key. The `claim` is
        // rebuilt server-side from persisted facts (rental-build-map §3.5); a
        // body-supplied claim would never be trusted, so it is not accepted.
        required: ['renter_signature', 'renter_public_key'],
        properties: {
          renter_signature: { type: 'string', minLength: 1 },
          renter_public_key: { type: 'string', minLength: 1 },
        },
      },
    },
  }, async (request, reply) => {
    const { id: sessionId } = request.params as { id: string };
    const { renter_signature, renter_public_key } = request.body as {
      renter_signature: string;
      renter_public_key: string;
    };

    const verified = await requireVerifiedParticipant(db, request, reply, sessionId);
    if (!verified) return;
    // Only the renter may co-sign the outcome — the receipt is a renter
    // attestation (rental-build-map §3.5, mirrors the renter-only rating route).
    if (!verified.isRenter) {
      return reply.code(403).send({ error: 'Only the renter may co-sign the outcome receipt' });
    }

    const { row } = verified;

    // The receipt attests SETTLED facts — refuse until the session has ended.
    if (row.status !== 'closed' && row.status !== 'settled') {
      return reply.code(409).send({ error: 'Session must be ended before a receipt can be co-signed' });
    }

    // Idempotency: a receipt is a one-time co-signature. A second submission is
    // rejected so the attested figures can never be silently overwritten.
    if (row.receipt_json) {
      return reply.code(409).send({ error: 'Receipt already co-signed for this session' });
    }

    // Re-derive the renter's canonical agentId from the SUBMITTED public key and
    // bind it to the authenticated caller (rental-build-map §3.5). The hub sends a
    // hex-encoded SPKI/DER public key — `deriveAgentId` consumes that hex form
    // directly (it equals what `tryVerifyIdentity` returns), so a mismatch means
    // the receipt key does not belong to the verified renter → reject 400. This
    // prevents co-signing a receipt with someone else's key.
    let renterAgentId: string;
    try {
      renterAgentId = deriveAgentId(renter_public_key);
    } catch {
      return reply.code(400).send({ error: 'Invalid renter public key' });
    }
    if (renterAgentId !== verified.callerAgentId) {
      return reply
        .code(400)
        .send({ error: 'Receipt public key does not match the authenticated renter' });
    }

    // Rebuild the canonical claim from persisted facts — never trust a
    // body-supplied claim (rental-build-map §3.5).
    const claim = buildReceiptClaim(db, row, renterAgentId);

    // Verify the signature over the rebuilt claim BEFORE persisting so an invalid
    // receipt can never be stored. The hub-sent public key is hex-encoded SPKI/DER
    // (the same encoding `identity-auth.ts` feeds `verifyEscrowReceipt`):
    // `Buffer.from(hex)` yields the DER bytes `createPublicKey({ type: 'spki' })`
    // expects. NOTE: `Buffer.from(x, 'hex')` never throws — it silently drops
    // invalid/odd-length input — so a try/catch here would be dead code. Validate
    // the hex shape explicitly (mirrors `identity-auth.ts` `tryVerifyIdentity`)
    // before decoding so a malformed key is rejected with a precise 400 rather
    // than producing a truncated Buffer that fails signature verification with a
    // misleading error. A tampered claim or wrong key still fails verification.
    if (!/^[0-9a-fA-F]+$/.test(renter_public_key) || renter_public_key.length % 2 !== 0) {
      return reply.code(400).send({ error: 'Invalid renter public key encoding' });
    }
    const publicKeyDer = Buffer.from(renter_public_key, 'hex');
    const signatureValid = verifyEscrowReceipt(claim, renter_signature, publicKeyDer);
    if (!signatureValid) {
      return reply.code(400).send({ error: 'Receipt signature verification failed' });
    }

    const receipt: OutcomeReceipt = {
      claim,
      renter_public_key,
      renter_signature,
      signed_at: new Date().toISOString(),
    };

    // Persist the receipt AND fold it into the cached outcome_json in one
    // transaction so both `GET /api/sessions/:id/outcome` and the public
    // `GET /o/:share_token` serve the receipt immediately and atomically.
    const persist = db.transaction((): void => {
      const fresh = db
        .prepare<[string], RentalSessionRow>('SELECT * FROM rental_sessions WHERE id = ?')
        .get(sessionId);
      // Re-check inside the transaction to close a race on concurrent submits.
      if (fresh?.receipt_json) {
        throw new AgentBnBError('Receipt already co-signed for this session', 'RECEIPT_EXISTS');
      }

      const receiptJson = JSON.stringify(receipt);

      // Fold the receipt into the cached outcome if one is persisted; otherwise
      // leave outcome_json untouched (the read paths fall back to a fresh build,
      // which picks the receipt up via loadReceipt()).
      let outcomeJson: string | null = fresh?.outcome_json ?? null;
      if (outcomeJson) {
        try {
          const cached = JSON.parse(outcomeJson) as OutcomePage;
          outcomeJson = JSON.stringify({ ...cached, receipt });
        } catch {
          // Corrupt cache — leave as-is; the read path falls back to a fresh build.
        }
      }

      db.prepare(
        'UPDATE rental_sessions SET receipt_json = ?, outcome_json = ? WHERE id = ?',
      ).run(receiptJson, outcomeJson, sessionId);
    });

    try {
      persist();
    } catch (err: unknown) {
      if (err instanceof AgentBnBError && err.code === 'RECEIPT_EXISTS') {
        return reply.code(409).send({ error: 'Receipt already co-signed for this session' });
      }
      throw err;
    }

    return reply.code(201).send({ receipt });
  });

  // POST /api/sessions/:id/threads — open a task thread
  fastify.post('/api/sessions/:id/threads', {
    config: { rateLimit: RATE_LIMIT_MUTATION },
    schema: {
      tags: ['rental-sessions'],
      summary: 'Open a task thread within a session',
      params: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
      body: {
        type: 'object',
        required: ['title'],
        properties: {
          title: { type: 'string', minLength: 1 },
          description: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    const { id: sessionId } = request.params as { id: string };
    const { title, description } = request.body as { title: string; description?: string };

    const verified = await requireVerifiedParticipant(db, request, reply, sessionId);
    if (!verified) return;

    const threadId = randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO rental_threads (id, session_id, title, description, status, created_at, completed_at)
      VALUES (?, ?, ?, ?, 'in_progress', ?, NULL)
    `).run(threadId, sessionId, title, description ?? '', now);

    return reply.code(201).send({ thread_id: threadId });
  });

  // POST /api/sessions/:id/threads/:tid/complete — mark thread complete
  fastify.post('/api/sessions/:id/threads/:tid/complete', {
    config: { rateLimit: RATE_LIMIT_MUTATION },
    schema: {
      tags: ['rental-sessions'],
      summary: 'Mark a task thread as completed',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          tid: { type: 'string' },
        },
        required: ['id', 'tid'],
      },
    },
  }, async (request, reply) => {
    const { id: sessionId, tid } = request.params as { id: string; tid: string };

    const verified = await requireVerifiedParticipant(db, request, reply, sessionId);
    if (!verified) return;

    const now = new Date().toISOString();
    // Scope the completion to BOTH the thread id AND the session id (§2.5). The
    // previous query ignored `:id`, so any thread in any session could be marked
    // complete from any session route — inflating `tasks_done` on public
    // Outcome Pages.
    //
    // Money loop (rental-build-map §1.3.B): a successful completion is the unit
    // of spend. Mark the thread complete AND bump the session's persisted
    // `spent_credits` by the per-task rate (clamped to the budget) in a single
    // transaction so a process restart can never lose the charge (the root
    // cause of #93's in-memory collapse). `spent_credits` is the persisted DB
    // column — never an in-memory map. The `/end` handler later settles the
    // accumulated spend to the provider via `settleEscrowPartial`.
    const completeThread = db.transaction((): boolean => {
      const result = db.prepare(`
        UPDATE rental_threads
        SET status = 'completed', completed_at = ?
        WHERE id = ? AND session_id = ? AND status = 'in_progress'
      `).run(now, tid, sessionId);

      if (result.changes === 0) {
        return false;
      }

      // Clamp `spent_credits` so it can never exceed `budget_credits`, even when
      // more tasks complete than the budget covers.
      db.prepare(`
        UPDATE rental_sessions
        SET spent_credits = MIN(budget_credits, spent_credits + ?)
        WHERE id = ?
      `).run(PER_TASK_RATE, sessionId);

      return true;
    });

    if (!completeThread()) {
      return reply.code(404).send({ error: 'Thread not found or already completed' });
    }
    return reply.send({ thread_id: tid, completed_at: now });
  });

  // GET /api/sessions/:id/messages — paginated message read (verified participant only)
  fastify.get('/api/sessions/:id/messages', {
    config: { rateLimit: RATE_LIMIT_READ },
    schema: {
      tags: ['rental-sessions'],
      summary: 'Read paginated session messages (cursor-based)',
      params: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
      querystring: {
        type: 'object',
        properties: {
          cursor: { type: 'string' },
          limit: { type: 'integer', minimum: 1, maximum: MAX_PAGE_LIMIT },
        },
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    // ADR-024: the message transcript is conversation content. Gate it behind
    // full Ed25519 signature verification, never the legacy unsigned-header path.
    if (!(await requireVerifiedParticipant(db, request, reply, id))) return;

    const query = (request.query ?? {}) as { cursor?: string; limit?: number };
    const limit = Math.min(query.limit ?? DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT);
    const decoded = decodeCursor(query.cursor);

    // Fetch one extra row to detect if there is a next page.
    const rows = decoded
      ? db
          .prepare<[string, number, number, string, number], SessionMessageRow>(
            `SELECT * FROM session_messages
             WHERE session_id = ?
               AND (created_at > ? OR (created_at = ? AND id > ?))
             ORDER BY created_at ASC, id ASC
             LIMIT ?`,
          )
          .all(id, decoded.createdAt, decoded.createdAt, decoded.id, limit + 1)
      : db
          .prepare<[string, number], SessionMessageRow>(
            `SELECT * FROM session_messages
             WHERE session_id = ?
             ORDER BY created_at ASC, id ASC
             LIMIT ?`,
          )
          .all(id, limit + 1);

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    const nextCursor = hasMore && last ? encodeCursor(last.created_at, last.id) : null;

    return reply.send({
      messages: page.map(rowToMessage),
      next_cursor: nextCursor,
    });
  });

  // POST /api/sessions/:id/files — multipart file upload (verified participant only)
  fastify.post('/api/sessions/:id/files', {
    config: { rateLimit: RATE_LIMIT_MUTATION },
    schema: {
      tags: ['rental-sessions'],
      summary: 'Upload a file scoped to a rental session',
      params: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    // ADR-024: uploaded files are session content. Require full Ed25519
    // signature verification, never the legacy unsigned-header path.
    const verified = await requireVerifiedParticipant(db, request, reply, id);
    if (!verified) return;

    if (!request.isMultipart()) {
      return reply.code(400).send({ error: 'multipart/form-data required' });
    }

    const part = await request.file({ limits: { fileSize: MAX_FILE_BYTES } });
    if (!part) {
      return reply.code(400).send({ error: 'Missing file field' });
    }

    const fileId = randomUUID();
    const safeFilename = part.filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 200);
    const dir = getSessionFilesDir(id);
    await mkdir(dir, { recursive: true });
    const storageKey = join(dir, `${fileId}-${safeFilename}`);

    try {
      await pipeline(part.file, createWriteStream(storageKey));
    } catch (err) {
      // Best-effort cleanup; ignore if the file never landed.
      await unlink(storageKey).catch(() => {});
      throw err;
    }

    // `truncated` is set by busboy when fileSize cap is hit mid-stream.
    if (part.file.truncated) {
      await unlink(storageKey).catch(() => {});
      return reply.code(413).send({ error: 'File exceeds 10 MB limit' });
    }

    // Attribute the upload to the verified caller, never an unsigned header.
    const callerDid = verified.callerAgentId;
    const now = new Date().toISOString();

    const fileRef: FileRef = {
      id: fileId,
      session_id: id,
      thread_id: null,
      uploader_did: callerDid,
      filename: part.filename,
      size_bytes: part.file.bytesRead,
      mime_type: part.mimetype,
      storage_key: storageKey,
      created_at: now,
    };

    db.prepare(`
      INSERT INTO session_files
        (id, session_id, thread_id, uploader_did, filename, size_bytes, mime_type, storage_key, created_at)
      VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?)
    `).run(
      fileRef.id,
      fileRef.session_id,
      fileRef.uploader_did,
      fileRef.filename,
      fileRef.size_bytes,
      fileRef.mime_type,
      fileRef.storage_key,
      fileRef.created_at,
    );

    return reply.code(201).send(fileRef);
  });

  // GET /api/sessions/:id/files/:file_id — stream a stored file (verified participant only)
  fastify.get('/api/sessions/:id/files/:file_id', {
    config: { rateLimit: RATE_LIMIT_READ },
    schema: {
      tags: ['rental-sessions'],
      summary: 'Download a file from a rental session',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          file_id: { type: 'string' },
        },
        required: ['id', 'file_id'],
      },
    },
  }, async (request, reply) => {
    const { id, file_id } = request.params as { id: string; file_id: string };
    // ADR-024: downloading session files exfiltrates content. Require full
    // Ed25519 signature verification, never the legacy unsigned-header path.
    if (!(await requireVerifiedParticipant(db, request, reply, id))) return;

    const row = db
      .prepare<[string, string], SessionFileRow>(
        'SELECT * FROM session_files WHERE id = ? AND session_id = ?',
      )
      .get(file_id, id);
    if (!row) {
      return reply.code(404).send({ error: 'File not found' });
    }

    try {
      await stat(row.storage_key);
    } catch {
      return reply.code(404).send({ error: 'File not found' });
    }

    reply
      .header('content-type', row.mime_type || 'application/octet-stream')
      .header('content-length', String(row.size_bytes))
      .header(
        'content-disposition',
        `attachment; filename="${row.filename.replace(/"/g, '\\"')}"`,
      );
    return reply.send(createReadStream(row.storage_key));
  });

  // GET /o/:share_token — public outcome read (no auth)
  fastify.get('/o/:share_token', {
    // No auth on this route — the per-IP cap is the only thing standing
    // between an attacker and brute-force share-token enumeration.
    config: { rateLimit: RATE_LIMIT_PUBLIC_OUTCOME },
    schema: {
      tags: ['rental-sessions'],
      summary: 'Public outcome page read by share token (no auth)',
      params: {
        type: 'object',
        properties: { share_token: { type: 'string' } },
        required: ['share_token'],
      },
    },
  }, async (request, reply) => {
    const { share_token } = request.params as { share_token: string };
    const row = db
      .prepare<[string], RentalSessionRow>('SELECT * FROM rental_sessions WHERE share_token = ?')
      .get(share_token);
    if (!row) {
      return reply.code(404).send({ error: 'Outcome not found' });
    }

    if (row.outcome_json) {
      try {
        const cached = JSON.parse(row.outcome_json) as OutcomePage;
        // Defense-in-depth (ADR-024, Gap #2): the cache is written redacted, but
        // re-redact on serve so any legacy un-redacted snapshot can never leak
        // renter free-text thread title/description on this no-auth surface.
        return reply.send({ ...cached, threads: redactThreadContent(cached.threads ?? []) });
      } catch {
        // fall through
      }
    }
    return reply.send(buildOutcome(db, row)); // redacted by default
  });
}
