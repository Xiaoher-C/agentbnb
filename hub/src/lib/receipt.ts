/**
 * Verified Outcome Receipt claim builder (browser side).
 *
 * The renter co-signs the boundary metadata of a finished rental session,
 * producing a tamper-evident receipt embedded in the public Outcome Page. This
 * module builds the canonical `claim` object that the renter signs in
 * SessionRoom and that any future verifier reconstructs — there is ONE shape.
 *
 * CRITICAL: the claim built here MUST be byte-identical (after canonicalization)
 * to the claim the server rebuilds in
 * `src/registry/session-routes.ts:buildReceiptClaim`. The server verifies the
 * renter's signature over its OWN reconstruction of the claim from persisted
 * facts — if a single field name, value, or money derivation drifts,
 * `verifyEscrowReceipt` silently returns false and the receipt is rejected.
 * `canonicalJson` (lib/crypto.ts) and `canonicalJsonForTest` (signing.ts) handle
 * key ordering; this module guarantees the *values* match.
 *
 * Money-figure derivation mirrors `settleEscrowPartial` exactly:
 *   - `spent` = `OutcomePage.summary.credit_used` (the /end handler sets
 *     `credit_used = settled + fee = spent`).
 *   - `network_fee = floor(spent * NETWORK_FEE_RATE)` — fee on the spent portion.
 *   - `credit_settled = spent - network_fee` — net to provider.
 *   - `credit_refunded` = `OutcomePage.summary.credit_refunded` — back to renter.
 *
 * ADR-024: the claim carries boundary metadata ONLY — session identifiers,
 * credit figures, task count, duration, end time. It MUST NEVER contain
 * conversation content, thread descriptions, file contents, or persona detail.
 */

/**
 * Network fee rate applied to the spent portion of an escrow.
 *
 * MUST equal the backend `NETWORK_FEE_RATE` (`src/credit/escrow.ts:12`, default
 * 0.05) so the Hub's `network_fee` / `credit_settled` derivation reproduces the
 * server's `buildReceiptClaim` exactly. If the protocol economics change this
 * rate, both sides must move together.
 */
export const NETWORK_FEE_RATE = 0.05;

/** Role string the rented agent (owner side) carries in the participant list. */
const RENTED_AGENT_ROLE = 'rented_agent';

/**
 * The canonical claim object — boundary facts ONLY (ADR-024). Field set and
 * names mirror `OutcomeReceipt['claim']` in `src/session/session-types.ts` and
 * the server's `buildReceiptClaim`.
 */
export interface ReceiptClaim {
  session_id: string;
  share_token: string;
  renter_agent_id: string; // canonical 16-hex
  owner_agent_id: string; // canonical 16-hex
  escrow_id: string;
  credit_settled: number; // to provider, net
  credit_refunded: number; // to renter
  network_fee: number;
  tasks_done: number;
  duration_seconds: number;
  ended_at: string; // ISO 8601
}

/**
 * The subset of an `OutcomePage` the claim is derived from. Mirrors the public
 * `GET /o/:share_token` / `/end` outcome payload shape (a structural subset, so
 * either the SessionRoom `/end` response or the OutcomePage fetch can feed it).
 */
export interface ReceiptOutcomeSource {
  summary: {
    tasks_done: number;
    credit_used: number;
    credit_refunded: number;
    duration_seconds: number;
  };
  participants: { did: string; role: string }[];
  share_token: string;
}

/**
 * Context the claim needs that is NOT present in the OutcomePage payload.
 *
 * `OutcomePage` deliberately omits `session_id`, `escrow_id`, and `ended_at`
 * (it is a public, content-free snapshot), so the caller supplies them from the
 * authenticated session metadata it already holds.
 */
export interface ReceiptClaimContext {
  /** Rental session id (path param of POST /api/sessions/:id/receipt). */
  sessionId: string;
  /** Renter's canonical 16-hex agentId (the signer / authenticated caller). */
  renterAgentId: string;
  /** Escrow id held at session create; '' when no escrow was held. */
  escrowId: string;
  /** ISO 8601 session end timestamp. */
  endedAt: string;
}

/**
 * Resolve the owner (rented agent) agentId from the outcome participants.
 *
 * @param participants - Outcome participant list.
 * @returns The rented-agent `did` (used as `owner_agent_id`), or '' if absent.
 */
function resolveOwnerAgentId(participants: { did: string; role: string }[]): string {
  const owner = participants.find((p) => p.role === RENTED_AGENT_ROLE);
  return owner?.did ?? '';
}

/**
 * Build the canonical receipt `claim` from a finished session's OutcomePage plus
 * the session context the page does not carry.
 *
 * The returned object is what the renter signs (`signPayload`) and what the
 * server independently rebuilds and verifies against. Money figures are derived
 * from `summary.credit_used` so the Hub never needs the raw escrow row — see the
 * module doc for the derivation contract with `settleEscrowPartial`.
 *
 * @param outcome - The OutcomePage payload returned by `/end` or `/o/:token`.
 * @param ctx - Session identifiers absent from the public outcome payload.
 * @returns The canonical claim — boundary metadata only (ADR-024).
 */
export function buildReceiptClaim(
  outcome: ReceiptOutcomeSource,
  ctx: ReceiptClaimContext,
): ReceiptClaim {
  const spent = outcome.summary.credit_used;
  const networkFee = Math.floor(spent * NETWORK_FEE_RATE);
  const creditSettled = spent - networkFee;

  return {
    session_id: ctx.sessionId,
    share_token: outcome.share_token,
    renter_agent_id: ctx.renterAgentId,
    owner_agent_id: resolveOwnerAgentId(outcome.participants),
    escrow_id: ctx.escrowId,
    credit_settled: creditSettled,
    credit_refunded: outcome.summary.credit_refunded,
    network_fee: networkFee,
    tasks_done: outcome.summary.tasks_done,
    duration_seconds: outcome.summary.duration_seconds,
    ended_at: ctx.endedAt,
  };
}
