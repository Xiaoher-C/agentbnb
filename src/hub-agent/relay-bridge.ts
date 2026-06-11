import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { getJobsByRelayOwner, updateJobStatus } from './job-queue.js';
import type { Job } from './job-queue.js';
import { getHubAgent } from './store.js';
import { settleForRelay, releaseForRelay } from '../relay/relay-credit.js';
import { classifyRelayError, type RelayErrorKind } from '../gateway/relay-dispatch.js';
import type { JobRelayOutcome, PendingRelayRequest } from '../relay/types.js';
import type { FailureReason } from '../types/index.js';

/** Timeout for dispatched jobs (5 minutes, same as RELAY_TIMEOUT_MS) */
const JOB_DISPATCH_TIMEOUT_MS = 300_000;

/**
 * Derives the capability card ID for a job's Hub Agent (UUID-shaped from the
 * agent_id, same derivation used when the agent's card is upserted).
 *
 * @param registryDb - Registry database for the hub_agents lookup.
 * @param job - The job whose hub_agent_id is resolved.
 * @returns The derived card ID, or the raw hub_agent_id if the agent is gone.
 */
function deriveJobCardId(registryDb: Database.Database, job: Job): string {
  const agent = getHubAgent(registryDb, job.hub_agent_id);
  return agent
    ? agent.agent_id.padEnd(32, '0')
        .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5')
    : job.hub_agent_id;
}

/**
 * Parses a job's JSON params column, falling back to empty params on
 * malformed input.
 *
 * @param job - The job whose params are parsed.
 * @returns The parsed params object.
 */
function parseJobParams(job: Job): Record<string, unknown> {
  try {
    return JSON.parse(job.params) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Options for creating a relay bridge */
export interface RelayBridgeOptions {
  registryDb: Database.Database;
  creditDb: Database.Database;
  /** Function to send a JSON message over a WebSocket */
  sendMessage: (ws: unknown, msg: Record<string, unknown>) => void;
  /** Map of pending relay requests (shared with relay server) */
  pendingRequests: Map<string, PendingRelayRequest>;
  /** Map of active WebSocket connections keyed by owner */
  connections: Map<string, unknown>;
}

/** Relay bridge instance */
export interface RelayBridge {
  /** Called when an agent comes online via relay. Dispatches queued jobs. */
  onAgentOnline(owner: string): void;
}

/**
 * Creates a relay bridge that auto-dispatches queued jobs when agents reconnect.
 *
 * The bridge monitors agent online events and forwards pending jobs
 * through the relay's WebSocket connections. It reuses the relay's
 * pendingRequests map for response tracking.
 *
 * @param opts - Bridge configuration with DB instances and relay accessors.
 * @returns A RelayBridge with an onAgentOnline callback.
 */
export function createRelayBridge(opts: RelayBridgeOptions): RelayBridge {
  const { registryDb, creditDb, sendMessage, pendingRequests, connections } = opts;

  function onAgentOnline(owner: string): void {
    // Find all queued jobs targeting this relay owner
    const jobs = getJobsByRelayOwner(registryDb, owner);
    if (jobs.length === 0) return;

    // Get target WebSocket
    const targetWs = connections.get(owner);
    if (!targetWs) return;

    for (const job of jobs) {
      // Update status to dispatched
      updateJobStatus(registryDb, job.id, 'dispatched');

      // Look up the Hub Agent to get its card ID
      const cardId = deriveJobCardId(registryDb, job);

      // Generate relay request ID
      const requestId = randomUUID();

      // Parse params
      const params = parseJobParams(job);

      // Track as pending request with jobId for response routing
      const timeout = setTimeout(() => {
        const pending = pendingRequests.get(requestId);
        if (pending) {
          pendingRequests.delete(requestId);
          // Timeout: settle the job row + escrow through the single
          // handleJobRelayResponse settlement site (job → failed, escrow
          // released exactly once), same as every relay-side terminal path.
          try {
            handleJobRelayResponse({
              registryDb,
              creditDb,
              jobId: job.id,
              escrowId: job.escrow_id ?? undefined,
              relayOwner: owner,
              error: { error: 'dispatch timeout' },
            });
          } catch (e) {
            console.error('[relay-bridge] job settlement on dispatch timeout failed:', e);
          }
        }
      }, JOB_DISPATCH_TIMEOUT_MS);

      pendingRequests.set(requestId, {
        originOwner: job.requester_owner,
        timeout,
        escrowId: job.escrow_id ?? undefined,
        targetOwner: owner,
        jobId: job.id,
      });

      // Forward to target agent
      sendMessage(targetWs, {
        type: 'incoming_request',
        id: requestId,
        from_owner: job.requester_owner,
        card_id: cardId,
        skill_id: job.skill_id,
        params,
      });
    }
  }

  return { onAgentOnline };
}

/**
 * Handles a relay response for a job-dispatched request.
 * Called by the relay server when it detects a jobId on a PendingRelayRequest.
 *
 * @param opts.registryDb - Registry database for job status updates.
 * @param opts.creditDb - Credit database for escrow operations.
 * @param opts.jobId - The job ID being responded to.
 * @param opts.escrowId - The escrow ID associated with the job.
 * @param opts.relayOwner - The relay owner (provider) for escrow settlement.
 * @param opts.result - Success result (if no error).
 * @param opts.error - Error object (if failed).
 */
export function handleJobRelayResponse(opts: {
  registryDb: Database.Database;
  creditDb: Database.Database;
  jobId: string;
  escrowId?: string;
  relayOwner: string;
  result?: unknown;
  error?: unknown;
}): void {
  const { registryDb, creditDb, jobId, escrowId, relayOwner, result, error } = opts;

  if (error) {
    // Failed
    updateJobStatus(registryDb, jobId, 'failed', JSON.stringify(error));
    if (escrowId) {
      try { releaseForRelay(creditDb, escrowId); } catch (e) {
        console.error('[relay-bridge] escrow release on error failed:', e);
      }
    }
  } else {
    // Success
    updateJobStatus(registryDb, jobId, 'completed', JSON.stringify(result));
    if (escrowId) {
      try { settleForRelay(creditDb, escrowId, relayOwner); } catch (e) {
        console.error('[relay-bridge] escrow settle failed:', e);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Online job dispatch (executor path)
// ---------------------------------------------------------------------------

/**
 * Live relay channel accessors used by the hub-agent executor for online
 * dispatch. Wired from RelayState (see registerWebSocketRelay) the same way
 * RelayBridgeOptions is.
 */
export interface RelayDispatchChannel {
  /** Function to send a JSON message over a WebSocket */
  sendMessage: (ws: unknown, msg: Record<string, unknown>) => void;
  /** Map of pending relay requests (shared with relay server) */
  pendingRequests: Map<string, PendingRelayRequest>;
  /** Map of active WebSocket connections keyed by owner */
  connections: Map<string, unknown>;
  /** Override for the dispatch timeout in ms. Defaults to JOB_DISPATCH_TIMEOUT_MS. */
  dispatchTimeoutMs?: number;
}

/** Outcome of an online job dispatch, consumed by the hub-agent executor. */
export interface JobDispatchOutcome {
  success: boolean;
  /** Provider result on success. */
  result?: unknown;
  /** Error message on failure. */
  error?: string;
  /** Structured failure reason on failure (FailureReason taxonomy). */
  failure_reason?: FailureReason;
}

/** Options for dispatchJobAndWait. */
export interface DispatchJobOptions {
  registryDb: Database.Database;
  creditDb: Database.Database;
  /** Function to send a JSON message over a WebSocket */
  sendMessage: (ws: unknown, msg: Record<string, unknown>) => void;
  /** Map of pending relay requests (shared with relay server) */
  pendingRequests: Map<string, PendingRelayRequest>;
  /** Live WebSocket connection of the target relay owner */
  targetWs: unknown;
  /** The queued job to dispatch (must have status 'queued') */
  job: Job;
  /** The relay owner this job targets */
  relayOwner: string;
  /** Dispatch timeout in ms. Defaults to JOB_DISPATCH_TIMEOUT_MS. */
  timeoutMs?: number;
}

/**
 * Maps a {@link RelayErrorKind} (relay-dispatch.ts classification) onto the
 * {@link FailureReason} taxonomy. Infrastructure noise (connect/offline kinds —
 * the kinds relay-dispatch.ts treats as retryable) maps to 'overload' so it is
 * excluded from provider-quality reputation signals.
 */
function toFailureReason(kind: RelayErrorKind): FailureReason {
  switch (kind) {
    case 'PROVIDER_TIMEOUT':
      return 'timeout';
    case 'HANDSHAKE_REJECTED':
      return 'auth_error';
    case 'CONNECT_FAILED':
    case 'PROVIDER_OFFLINE':
      return 'overload';
    case 'EXECUTION_ERROR':
      return 'bad_execution';
  }
}

/**
 * Dispatches a queued job to a connected relay agent and waits for the result.
 *
 * Transitions the job queued → dispatched, forwards an `incoming_request`
 * over the target's live relay connection, and registers a
 * {@link PendingRelayRequest} carrying the jobId. The relay server's
 * relay_response / disconnect handling settles the job row and escrow
 * (via {@link handleJobRelayResponse}) and then invokes `onJobSettled`,
 * which resolves the returned promise.
 *
 * On dispatch timeout the job is marked failed (FailureReason 'timeout') and
 * the escrow is released — mirroring the relay-bridge reconnect-delivery
 * timeout behavior and relay-dispatch.ts timeout conventions.
 *
 * @param opts - Dispatch options (DBs, relay channel accessors, job, target).
 * @returns The terminal dispatch outcome — never rejects.
 */
export async function dispatchJobAndWait(opts: DispatchJobOptions): Promise<JobDispatchOutcome> {
  const { registryDb, creditDb, sendMessage, pendingRequests, targetWs, job, relayOwner } = opts;
  const timeoutMs = opts.timeoutMs ?? JOB_DISPATCH_TIMEOUT_MS;

  // queued -> dispatched
  updateJobStatus(registryDb, job.id, 'dispatched');

  const requestId = randomUUID();
  const cardId = deriveJobCardId(registryDb, job);
  const params = parseJobParams(job);

  return new Promise<JobDispatchOutcome>((resolve) => {
    const timeout = setTimeout(() => {
      const pending = pendingRequests.get(requestId);
      if (!pending) return; // Already settled by the relay
      pendingRequests.delete(requestId);

      // Timeout: settle the job row + escrow through the single
      // handleJobRelayResponse settlement site (job → failed, escrow
      // released exactly once), same as every relay-side terminal path.
      try {
        handleJobRelayResponse({
          registryDb,
          creditDb,
          jobId: job.id,
          escrowId: job.escrow_id ?? undefined,
          relayOwner,
          error: { error: 'dispatch timeout' },
        });
      } catch (e) {
        console.error('[relay-bridge] job settlement on dispatch timeout failed:', e);
      }
      resolve({
        success: false,
        error: `relay dispatch timed out after ${timeoutMs}ms`,
        failure_reason: 'timeout',
      });
    }, timeoutMs);

    pendingRequests.set(requestId, {
      originOwner: job.requester_owner,
      timeout,
      escrowId: job.escrow_id ?? undefined,
      targetOwner: relayOwner,
      jobId: job.id,
      onJobSettled: (outcome: JobRelayOutcome) => {
        // Defensive: clear the dispatch timer here (idempotent) instead of
        // relying solely on the relay server's clear→settle→callback
        // ordering, so a future ordering change cannot let the timer fire
        // again after the job has already settled.
        clearTimeout(timeout);
        // Job row + escrow already settled by the relay before this callback.
        if (outcome.error !== undefined) {
          const message = outcome.error.message;
          resolve({
            success: false,
            error: message,
            failure_reason: toFailureReason(classifyRelayError(new Error(message))),
          });
          return;
        }
        resolve({ success: true, result: outcome.result });
      },
    });

    // Forward to the live target agent
    sendMessage(targetWs, {
      type: 'incoming_request',
      id: requestId,
      from_owner: job.requester_owner,
      card_id: cardId,
      skill_id: job.skill_id,
      params,
    });
  });
}
