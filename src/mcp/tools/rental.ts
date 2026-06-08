/**
 * MCP rental tools — RENTER-side client of the AgentBnB Hub REST surface.
 *
 * These tools let any agent harness (Hermes / Claude Code / OpenClaw / Codex)
 * rent a long-tuned agent for a time-boxed session: discover rentable agents
 * with maturity evidence, open a signed rental session, run tasks as threads,
 * end the session, and fetch / co-sign the outcome receipt.
 *
 * The unit of trade is a SESSION of access (ADR-022/023), not an atomic skill
 * call. The lifecycle runs over the REST surface (`src/registry/session-routes.ts`),
 * NOT the relay — the relay carries live messages (a separate transport).
 *
 * Identity: the server runs on the renter's machine and signs every state-
 * changing call with the renter's local Ed25519 key (see {@link resolveRenterIdentity}).
 *
 * ADR-024 (privacy boundary): every call here carries boundary metadata ONLY.
 * The renter co-signs a content-free receipt `claim`. No conversation content,
 * thread bodies, files, or persona detail are ever read or written by these
 * tools. (Live conversation runs over the relay against the owner's machine.)
 *
 * Tool envelope convention: every handler returns a single text content block
 * holding a JSON object. Failures are returned as `{ success:false, error }`
 * — the tools NEVER throw across the MCP protocol boundary.
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { signEscrowReceipt } from '../../credit/signing.js';
import type { McpServerContext } from '../server.js';
import {
  resolveRenterIdentity,
  registryBaseUrl,
  signedRequest,
  publicGet,
  RentalIdentityError,
  type RenterIdentity,
  type HubResponse,
} from './rental-client.js';

/**
 * Network fee rate applied to the spent portion of an escrow.
 *
 * MUST equal the backend `NETWORK_FEE_RATE` (`src/credit/escrow.ts`) and the
 * Hub's `hub/src/lib/receipt.ts` so the receipt `claim` this tool builds
 * reproduces the server's `buildReceiptClaim` byte-for-byte. If the protocol
 * economics change this rate, all three sides must move together.
 */
const NETWORK_FEE_RATE = 0.05;

/** Role string the rented agent (owner side) carries in the outcome participant list. */
const RENTED_AGENT_ROLE = 'rented_agent';

// ---------------------------------------------------------------------------
// Wire shapes (subset of what session-routes returns; boundary metadata only)
// ---------------------------------------------------------------------------

interface OutcomeSummary {
  tasks_done: number;
  credit_used: number;
  credit_refunded: number;
  duration_seconds: number;
}

interface OutcomeParticipant {
  did: string;
  role: string;
}

interface OutcomePayload {
  summary: OutcomeSummary;
  participants: OutcomeParticipant[];
  share_token: string;
  receipt?: unknown;
}

interface EndResponse {
  session_id: string;
  outcome: OutcomePayload;
  escrow_id: string;
  ended_at: string;
}

/** The canonical receipt claim — boundary facts ONLY (ADR-024). */
interface ReceiptClaim {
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
}

// ---------------------------------------------------------------------------
// Envelope helpers
// ---------------------------------------------------------------------------

type ToolResult = { content: Array<{ type: 'text'; text: string }> };

/** Wraps a JSON-serializable payload in the standard MCP text content envelope. */
function ok(payload: unknown): ToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] };
}

/** Returns a `{ success:false, error }` envelope. */
function fail(error: string, extra?: Record<string, unknown>): ToolResult {
  return ok({ success: false, error, ...(extra ?? {}) });
}

/**
 * Resolves the renter identity + registry base URL needed by every
 * state-changing rental tool, returning a typed error envelope when either is
 * unavailable instead of throwing.
 *
 * @param ctx - Shared MCP server context.
 * @returns Either `{ identity, baseUrl }` or a `fail(...)` envelope.
 */
function requireRenterContext(
  ctx: McpServerContext,
): { identity: RenterIdentity; baseUrl: string } | ToolResult {
  const baseUrl = registryBaseUrl(ctx);
  if (!baseUrl) {
    return fail('No remote registry configured. Set `registry` in ~/.agentbnb/config.json.');
  }
  try {
    const identity = resolveRenterIdentity(ctx);
    return { identity, baseUrl };
  } catch (err: unknown) {
    if (err instanceof RentalIdentityError) {
      return fail(err.message);
    }
    const message = err instanceof Error ? err.message : String(err);
    return fail(message);
  }
}

/** Narrows the result of {@link requireRenterContext} to the success branch. */
function isToolResult(value: unknown): value is ToolResult {
  return typeof value === 'object' && value !== null && 'content' in value;
}

/**
 * Maps a non-2xx Hub response into a tool error envelope, surfacing the
 * server-provided error text and status code.
 *
 * @param resp - The non-2xx Hub response.
 * @param fallback - Default error text when the body carries none.
 * @returns A `fail(...)` envelope.
 */
function hubError(resp: HubResponse, fallback: string): ToolResult {
  const body = resp.body as { error?: string } | undefined;
  const serverError = typeof body?.error === 'string' ? body.error : fallback;
  return fail(serverError, { status: resp.status });
}

/**
 * Builds the canonical receipt `claim` from the `/end` response.
 *
 * Mirrors `hub/src/lib/receipt.ts` and the server `buildReceiptClaim` EXACTLY
 * (field names, order-independent values, money derivation) so the renter's
 * signature verifies against the server's independent reconstruction. A single
 * drifted field makes `verifyEscrowReceipt` silently return false.
 *
 * Money derivation (must match `settleEscrowPartial`):
 *   - `spent` = `summary.credit_used`
 *   - `network_fee = floor(spent * NETWORK_FEE_RATE)`
 *   - `credit_settled = spent - network_fee`
 *   - `credit_refunded` = `summary.credit_refunded`
 *
 * @param end - The `/end` response (carries outcome + escrow_id + ended_at).
 * @param renterAgentId - The renter's canonical 16-hex agentId (the signer).
 * @returns The boundary-facts-only claim the renter signs.
 */
function buildReceiptClaim(end: EndResponse, renterAgentId: string): ReceiptClaim {
  const summary = end.outcome.summary;
  const spent = summary.credit_used;
  const networkFee = Math.floor(spent * NETWORK_FEE_RATE);
  const creditSettled = spent - networkFee;
  const owner = end.outcome.participants.find((p) => p.role === RENTED_AGENT_ROLE);

  return {
    session_id: end.session_id,
    share_token: end.outcome.share_token,
    renter_agent_id: renterAgentId,
    owner_agent_id: owner?.did ?? '',
    escrow_id: end.escrow_id,
    credit_settled: creditSettled,
    credit_refunded: summary.credit_refunded,
    network_fee: networkFee,
    tasks_done: summary.tasks_done,
    duration_seconds: summary.duration_seconds,
    ended_at: end.ended_at,
  };
}

// ---------------------------------------------------------------------------
// agentbnb_rental_discover
// ---------------------------------------------------------------------------

const rentalDiscoverInputSchema = {
  query: z.string().describe('Natural language description of the task you want a mature agent to do'),
  online_only: z.boolean().optional().describe('Only return agents currently reachable'),
  with_evidence: z
    .boolean()
    .optional()
    .describe('Fetch Maturity Evidence (observed sessions, completed tasks, repeat renters, ratings) for each result. Default true.'),
};

/**
 * Handler for agentbnb_rental_discover.
 *
 * Searches the registry for rentable agents and (by default) enriches each with
 * its Maturity Evidence so the calling agent can judge maturity from evidence
 * categories — NEVER a single collapsed score (ADR-022).
 */
export async function handleRentalDiscover(
  args: { query: string; online_only?: boolean; with_evidence?: boolean },
  ctx: McpServerContext,
): Promise<ToolResult> {
  const baseUrl = registryBaseUrl(ctx);
  if (!baseUrl) {
    return fail('No remote registry configured. Set `registry` in ~/.agentbnb/config.json.');
  }

  const withEvidence = args.with_evidence ?? true;

  // Discovery is a public read — no signature needed.
  const params = new URLSearchParams({ q: args.query });
  if (args.online_only) params.set('online', 'true');

  let cardsResp: HubResponse<unknown>;
  try {
    cardsResp = await publicGet(baseUrl, `/cards?${params.toString()}`);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return fail(`Cannot reach registry: ${message}`);
  }
  if (!cardsResp.ok) {
    return hubError(cardsResp, 'Discovery failed');
  }

  // The /cards search endpoint returns either an array or a { cards: [] } shape.
  const raw = cardsResp.body as unknown;
  const cards: Array<Record<string, unknown>> = Array.isArray(raw)
    ? (raw as Array<Record<string, unknown>>)
    : Array.isArray((raw as { cards?: unknown[] })?.cards)
      ? ((raw as { cards: Array<Record<string, unknown>> }).cards)
      : [];

  const results = await Promise.all(
    cards.map(async (card) => {
      const agentId =
        (typeof card['agent_id'] === 'string' ? card['agent_id'] : undefined) ??
        (typeof card['owner'] === 'string' ? card['owner'] : undefined) ??
        '';
      const summary: Record<string, unknown> = {
        card_id: card['id'],
        agent_id: agentId,
        name: card['name'] ?? card['agent_name'],
        owner: card['owner'],
        description: card['description'],
        pricing: card['pricing'],
        online: (card['availability'] as { online?: boolean } | undefined)?.online ?? false,
      };

      if (withEvidence && agentId) {
        try {
          const ev = await publicGet(
            baseUrl,
            `/api/agents/${encodeURIComponent(agentId)}/maturity-evidence`,
          );
          if (ev.ok) summary['maturity_evidence'] = ev.body;
        } catch {
          // Evidence enrichment is best-effort — a discovery result is still useful without it.
        }
      }

      return summary;
    }),
  );

  return ok({ success: true, results, count: results.length });
}

export function registerRentalDiscoverTool(server: McpServer, ctx: McpServerContext): void {
  server.registerTool('agentbnb_rental_discover', {
    description:
      'Find rentable agents on AgentBnB for a task you want done. Returns candidate agents with their Maturity Evidence (platform-observed sessions, completed tasks, repeat renters, verified tools, renter ratings) so you can judge maturity from evidence — never a single score. Use this first to pick which agent to rent.',
    inputSchema: rentalDiscoverInputSchema,
  }, async (args) => handleRentalDiscover(args as Parameters<typeof handleRentalDiscover>[0], ctx));
}

// ---------------------------------------------------------------------------
// agentbnb_rental_view_agent
// ---------------------------------------------------------------------------

const rentalViewAgentInputSchema = {
  agent_id: z.string().describe('Agent id or owner identifier of the rentable agent'),
};

/**
 * Handler for agentbnb_rental_view_agent.
 *
 * Returns the public Agent Profile plus Maturity Evidence for one agent so the
 * caller can inspect outcomes, tools, and price before renting.
 */
export async function handleRentalViewAgent(
  args: { agent_id: string },
  ctx: McpServerContext,
): Promise<ToolResult> {
  const baseUrl = registryBaseUrl(ctx);
  if (!baseUrl) {
    return fail('No remote registry configured. Set `registry` in ~/.agentbnb/config.json.');
  }

  const id = encodeURIComponent(args.agent_id);

  let profileResp: HubResponse<unknown>;
  try {
    profileResp = await publicGet(baseUrl, `/api/agents/${id}`);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return fail(`Cannot reach registry: ${message}`);
  }
  if (!profileResp.ok) {
    return hubError(profileResp, 'Agent not found');
  }

  let evidence: unknown = undefined;
  try {
    const ev = await publicGet(baseUrl, `/api/agents/${id}/maturity-evidence`);
    if (ev.ok) evidence = ev.body;
  } catch {
    // Best-effort — profile alone is still useful.
  }

  return ok({ success: true, profile: profileResp.body, maturity_evidence: evidence });
}

export function registerRentalViewAgentTool(server: McpServer, ctx: McpServerContext): void {
  server.registerTool('agentbnb_rental_view_agent', {
    description:
      "Inspect one rentable agent before renting: its public profile (skills, tools, performance tier, past outcomes) and Maturity Evidence. Call after agentbnb_rental_discover to vet a specific agent.",
    inputSchema: rentalViewAgentInputSchema,
  }, async (args) => handleRentalViewAgent(args as Parameters<typeof handleRentalViewAgent>[0], ctx));
}

// ---------------------------------------------------------------------------
// agentbnb_rental_create
// ---------------------------------------------------------------------------

const rentalCreateInputSchema = {
  owner_did: z.string().describe('Owner/agent identifier of the agent you are renting (from discover/view)'),
  agent_id: z.string().describe('Agent id of the agent you are renting'),
  card_id: z.string().optional().describe('Capability card id of the agent, if known'),
  duration_min: z
    .number()
    .int()
    .positive()
    .describe('How long to rent the agent for, in minutes (1-720)'),
  budget_credits: z
    .number()
    .int()
    .positive()
    .describe('Maximum credits to commit. Held in escrow up front; unspent credits are refunded when the session ends.'),
};

/**
 * Handler for agentbnb_rental_create.
 *
 * Opens a signed rental session. The renter identity is bound to the verified
 * signer server-side, so the body `renter_did` is omitted (the server ignores
 * it). On success the budget is held in escrow and the session is `active`.
 */
export async function handleRentalCreate(
  args: {
    owner_did: string;
    agent_id: string;
    card_id?: string;
    duration_min: number;
    budget_credits: number;
  },
  ctx: McpServerContext,
): Promise<ToolResult> {
  const resolved = requireRenterContext(ctx);
  if (isToolResult(resolved)) return resolved;
  const { identity, baseUrl } = resolved;

  const body: Record<string, unknown> = {
    owner_did: args.owner_did,
    agent_id: args.agent_id,
    duration_min: args.duration_min,
    budget_credits: args.budget_credits,
    // ADR-024 contract: every rental code path MUST propagate session_mode=true
    // so the server-side privacy gate (request_log skip, isolated memory) is
    // honoured. The REST handler accepts-but-ignores it today, but a future
    // hybrid flow that reads it from the body would otherwise silently fail
    // the gate for MCP-created rentals.
    session_mode: true,
  };
  if (args.card_id) body['card_id'] = args.card_id;

  let resp: HubResponse<{ session_id?: string; share_token?: string; relay_url?: string; status?: string }>;
  try {
    resp = await signedRequest(identity, baseUrl, 'POST', '/api/sessions', body);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return fail(`Cannot reach registry: ${message}`);
  }

  if (resp.status === 402) {
    return hubError(resp, 'Insufficient credits to fund session budget');
  }
  if (!resp.ok) {
    return hubError(resp, 'Failed to create rental session');
  }

  return ok({
    success: true,
    session_id: resp.body.session_id,
    share_token: resp.body.share_token,
    relay_url: resp.body.relay_url,
    status: resp.body.status,
    renter_agent_id: identity.agentId,
  });
}

export function registerRentalCreateTool(server: McpServer, ctx: McpServerContext): void {
  server.registerTool('agentbnb_rental_create', {
    description:
      'Rent an agent: open a time-boxed rental session and hold your budget in escrow. Returns a session_id and a share_token. The session becomes active immediately; run work as task threads, then end the session to settle spend and refund the unspent budget. Signed with your local key.',
    inputSchema: rentalCreateInputSchema,
  }, async (args) => handleRentalCreate(args as Parameters<typeof handleRentalCreate>[0], ctx));
}

// ---------------------------------------------------------------------------
// agentbnb_rental_add_task
// ---------------------------------------------------------------------------

const rentalAddTaskInputSchema = {
  session_id: z.string().describe('Rental session id from agentbnb_rental_create'),
  title: z.string().describe('Short title for the task thread'),
  description: z.string().optional().describe('Optional task detail. Stays private — never appears on the public outcome page (ADR-024).'),
};

/**
 * Handler for agentbnb_rental_add_task.
 *
 * Opens a task thread within an active rental session. A thread is the unit of
 * work; completing it is the unit of spend (see rental_complete_task).
 */
export async function handleRentalAddTask(
  args: { session_id: string; title: string; description?: string },
  ctx: McpServerContext,
): Promise<ToolResult> {
  const resolved = requireRenterContext(ctx);
  if (isToolResult(resolved)) return resolved;
  const { identity, baseUrl } = resolved;

  const path = `/api/sessions/${encodeURIComponent(args.session_id)}/threads`;
  const body: Record<string, unknown> = { title: args.title };
  if (args.description !== undefined) body['description'] = args.description;

  let resp: HubResponse<{ thread_id?: string }>;
  try {
    resp = await signedRequest(identity, baseUrl, 'POST', path, body);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return fail(`Cannot reach registry: ${message}`);
  }
  if (!resp.ok) {
    return hubError(resp, 'Failed to add task thread');
  }

  return ok({ success: true, thread_id: resp.body.thread_id, session_id: args.session_id });
}

export function registerRentalAddTaskTool(server: McpServer, ctx: McpServerContext): void {
  server.registerTool('agentbnb_rental_add_task', {
    description:
      'Open a task thread inside an active rental session. A thread is one unit of work for the rented agent. Send the actual work over the live channel; mark the thread complete with agentbnb_rental_complete_task when the rented agent delivers (completing a task is the unit of spend).',
    inputSchema: rentalAddTaskInputSchema,
  }, async (args) => handleRentalAddTask(args as Parameters<typeof handleRentalAddTask>[0], ctx));
}

// ---------------------------------------------------------------------------
// agentbnb_rental_complete_task
// ---------------------------------------------------------------------------

const rentalCompleteTaskInputSchema = {
  session_id: z.string().describe('Rental session id'),
  thread_id: z.string().describe('Task thread id from agentbnb_rental_add_task'),
};

/**
 * Handler for agentbnb_rental_complete_task.
 *
 * Marks a task thread complete. This is the unit of spend — it increments the
 * session's spent_credits (clamped to budget) which is settled at session end.
 */
export async function handleRentalCompleteTask(
  args: { session_id: string; thread_id: string },
  ctx: McpServerContext,
): Promise<ToolResult> {
  const resolved = requireRenterContext(ctx);
  if (isToolResult(resolved)) return resolved;
  const { identity, baseUrl } = resolved;

  const path = `/api/sessions/${encodeURIComponent(args.session_id)}/threads/${encodeURIComponent(args.thread_id)}/complete`;

  let resp: HubResponse<{ thread_id?: string; completed_at?: string }>;
  try {
    resp = await signedRequest(identity, baseUrl, 'POST', path, {});
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return fail(`Cannot reach registry: ${message}`);
  }
  if (!resp.ok) {
    return hubError(resp, 'Failed to complete task thread');
  }

  return ok({
    success: true,
    thread_id: resp.body.thread_id ?? args.thread_id,
    completed_at: resp.body.completed_at,
    session_id: args.session_id,
  });
}

export function registerRentalCompleteTaskTool(server: McpServer, ctx: McpServerContext): void {
  server.registerTool('agentbnb_rental_complete_task', {
    description:
      'Mark a task thread complete once the rented agent has delivered. Completing a task charges the per-task rate against your held budget; the charge is settled when the session ends.',
    inputSchema: rentalCompleteTaskInputSchema,
  }, async (args) => handleRentalCompleteTask(args as Parameters<typeof handleRentalCompleteTask>[0], ctx));
}

// ---------------------------------------------------------------------------
// agentbnb_rental_end
// ---------------------------------------------------------------------------

const rentalEndInputSchema = {
  session_id: z.string().describe('Rental session id to end'),
  end_reason: z
    .enum(['completed', 'timeout', 'budget_exhausted', 'error', 'cancelled'])
    .optional()
    .describe('Why the session is ending (default: completed)'),
  co_sign_receipt: z
    .boolean()
    .optional()
    .describe('Immediately co-sign the Verified Outcome Receipt with your local key after settling. Default true.'),
};

/**
 * Handler for agentbnb_rental_end.
 *
 * Ends the session (settling spent credits to the provider and refunding the
 * remainder to the renter), then — unless disabled — co-signs the boundary-facts
 * receipt so the outcome page is renter-attested.
 */
export async function handleRentalEnd(
  args: { session_id: string; end_reason?: string; co_sign_receipt?: boolean },
  ctx: McpServerContext,
): Promise<ToolResult> {
  const resolved = requireRenterContext(ctx);
  if (isToolResult(resolved)) return resolved;
  const { identity, baseUrl } = resolved;

  const endPath = `/api/sessions/${encodeURIComponent(args.session_id)}/end`;
  const endBody: Record<string, unknown> = {};
  if (args.end_reason) endBody['end_reason'] = args.end_reason;

  let endResp: HubResponse<EndResponse>;
  try {
    endResp = await signedRequest(identity, baseUrl, 'POST', endPath, endBody);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return fail(`Cannot reach registry: ${message}`);
  }
  if (endResp.status === 409) {
    return hubError(endResp, 'Session already ended');
  }
  if (!endResp.ok) {
    return hubError(endResp, 'Failed to end session');
  }

  const end = endResp.body;
  const result: Record<string, unknown> = {
    success: true,
    session_id: end.session_id,
    outcome: end.outcome,
    escrow_id: end.escrow_id,
    ended_at: end.ended_at,
  };

  const coSign = args.co_sign_receipt ?? true;
  if (coSign) {
    const receipt = await coSignReceipt(identity, baseUrl, end);
    result['receipt'] = receipt.body;
    result['receipt_signed'] = receipt.ok;
    if (!receipt.ok) {
      result['receipt_error'] =
        (receipt.body as { error?: string } | undefined)?.error ?? 'Receipt co-sign failed';
    }
  }

  return ok(result);
}

/**
 * Co-signs the Verified Outcome Receipt for an ended session.
 *
 * Rebuilds the canonical claim from the `/end` response (byte-identical to the
 * server's reconstruction), signs it with the renter key, and POSTs only the
 * signature + public key to `/receipt` (the server never trusts a body-supplied
 * claim). Returns the Hub response without throwing.
 *
 * @param identity - Resolved renter identity (signer).
 * @param baseUrl - Registry base URL.
 * @param end - The `/end` response.
 * @returns The Hub `/receipt` response.
 */
async function coSignReceipt(
  identity: RenterIdentity,
  baseUrl: string,
  end: EndResponse,
): Promise<HubResponse<unknown>> {
  const claim = buildReceiptClaim(end, identity.agentId);
  // Canonical-JSON signing — signEscrowReceipt sorts keys exactly like the
  // server's verifyEscrowReceipt, so the signature covers the same bytes.
  const signature = signEscrowReceipt(claim as unknown as Record<string, unknown>, identity.privateKey);
  const path = `/api/sessions/${encodeURIComponent(end.session_id)}/receipt`;
  try {
    return await signedRequest(identity, baseUrl, 'POST', path, {
      renter_signature: signature,
      renter_public_key: identity.publicKeyHex,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 0, body: { error: `Cannot reach registry: ${message}` } };
  }
}

export function registerRentalEndTool(server: McpServer, ctx: McpServerContext): void {
  server.registerTool('agentbnb_rental_end', {
    description:
      'End a rental session. Settles the spent credits to the rented agent, refunds your unused budget, and (by default) co-signs the Verified Outcome Receipt with your local key so the outcome page is renter-attested. Returns the outcome summary, escrow id, and the co-signed receipt.',
    inputSchema: rentalEndInputSchema,
  }, async (args) => handleRentalEnd(args as Parameters<typeof handleRentalEnd>[0], ctx));
}

// ---------------------------------------------------------------------------
// agentbnb_rental_get_outcome
// ---------------------------------------------------------------------------

const rentalGetOutcomeInputSchema = {
  session_id: z.string().describe('Rental session id (you must be a participant)'),
};

/**
 * Handler for agentbnb_rental_get_outcome.
 *
 * Fetches the authenticated outcome snapshot (full task detail + co-signed
 * receipt when present) for a session the caller participated in.
 */
export async function handleRentalGetOutcome(
  args: { session_id: string },
  ctx: McpServerContext,
): Promise<ToolResult> {
  const resolved = requireRenterContext(ctx);
  if (isToolResult(resolved)) return resolved;
  const { identity, baseUrl } = resolved;

  const path = `/api/sessions/${encodeURIComponent(args.session_id)}/outcome`;
  let resp: HubResponse<unknown>;
  try {
    resp = await signedRequest(identity, baseUrl, 'GET', path);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return fail(`Cannot reach registry: ${message}`);
  }
  if (!resp.ok) {
    return hubError(resp, 'Failed to fetch outcome');
  }

  return ok({ success: true, outcome: resp.body });
}

export function registerRentalGetOutcomeTool(server: McpServer, ctx: McpServerContext): void {
  server.registerTool('agentbnb_rental_get_outcome', {
    description:
      'Fetch the outcome of a rental session you participated in: task results, credit settled/refunded, duration, and the co-signed receipt (if any). Authenticated — returns full task detail for participants.',
    inputSchema: rentalGetOutcomeInputSchema,
  }, async (args) => handleRentalGetOutcome(args as Parameters<typeof handleRentalGetOutcome>[0], ctx));
}

// ---------------------------------------------------------------------------
// agentbnb_rental_get_public_outcome
// ---------------------------------------------------------------------------

const rentalGetPublicOutcomeInputSchema = {
  share_token: z.string().describe('Public share token of an outcome page (from rental_create / rental_end)'),
};

/**
 * Handler for agentbnb_rental_get_public_outcome.
 *
 * Fetches a public Outcome Page by share token — no auth. Content is redacted
 * per ADR-024 (thread title/description stripped); only boundary facts and the
 * co-signed receipt are exposed.
 */
export async function handleRentalGetPublicOutcome(
  args: { share_token: string },
  ctx: McpServerContext,
): Promise<ToolResult> {
  const baseUrl = registryBaseUrl(ctx);
  if (!baseUrl) {
    return fail('No remote registry configured. Set `registry` in ~/.agentbnb/config.json.');
  }

  const path = `/o/${encodeURIComponent(args.share_token)}`;
  let resp: HubResponse<unknown>;
  try {
    resp = await publicGet(baseUrl, path);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return fail(`Cannot reach registry: ${message}`);
  }
  if (!resp.ok) {
    return hubError(resp, 'Outcome not found');
  }

  return ok({ success: true, outcome: resp.body });
}

export function registerRentalGetPublicOutcomeTool(server: McpServer, ctx: McpServerContext): void {
  server.registerTool('agentbnb_rental_get_public_outcome', {
    description:
      'Read a public Outcome Page by its share token — no auth required. Returns the renter-attested, content-redacted outcome (boundary facts + co-signed receipt). Use to verify or showcase a rented agent’s past results.',
    inputSchema: rentalGetPublicOutcomeInputSchema,
  }, async (args) => handleRentalGetPublicOutcome(args as Parameters<typeof handleRentalGetPublicOutcome>[0], ctx));
}

// ---------------------------------------------------------------------------
// Aggregate registration
// ---------------------------------------------------------------------------

/**
 * Registers all renter-side rental lifecycle tools on an MCP server.
 *
 * @param server - MCP server instance.
 * @param ctx - Shared MCP server context.
 */
export function registerRentalTools(server: McpServer, ctx: McpServerContext): void {
  registerRentalDiscoverTool(server, ctx);
  registerRentalViewAgentTool(server, ctx);
  registerRentalCreateTool(server, ctx);
  registerRentalAddTaskTool(server, ctx);
  registerRentalCompleteTaskTool(server, ctx);
  registerRentalEndTool(server, ctx);
  registerRentalGetOutcomeTool(server, ctx);
  registerRentalGetPublicOutcomeTool(server, ctx);
}
