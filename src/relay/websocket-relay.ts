import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import type { WebSocket } from 'ws';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { insertRequestLog } from '../registry/request-log.js';
import {
  RelayMessageSchema,
  type RegisterMessage,
  type RelayRequestMessage,
  type RelayResponseMessage,
  type RelayProgressMessage,
  type RelayStartedMessage,
  type HeartbeatMessage,
  type EscrowHoldMessage,
  type EscrowSettleMessage,
  type BalanceSyncMessage,
  type PendingRelayRequest,
  type RateLimitEntry,
  type RelayState,
  type AgentCapacityData,
} from './types.js';
import { lookupCardPrice, holdForRelay, settleForRelay, releaseForRelay, calculateConductorFee } from './relay-credit.js';
import { processEscrowHold, processEscrowSettle, settleWithNetworkFee } from './relay-escrow.js';
import { getBalance } from '../credit/ledger.js';
import { markEscrowAbandoned, markEscrowProgressing, markEscrowStarted } from '../credit/escrow.js';
import { handleJobRelayResponse } from '../hub-agent/relay-bridge.js';
import { AgentBnBError, AnyCardSchema } from '../types/index.js';
import { attachCanonicalAgentId } from '../registry/store.js';
import { loadCoreConfig } from '../core-config.js';
import { SessionManager } from '../session/session-manager.js';
import { attachSessionHandler } from '../session/session-relay.js';

const coreRelay = loadCoreConfig<{
  rate_limit_max?: number;
  rate_limit_window_ms?: number;
  relay_idle_timeout_ms?: number;
  relay_hard_timeout_ms?: number;
  relay_disconnect_grace_ms?: number;
}>('relay');

/** Maximum relay requests per agent per minute */
const RATE_LIMIT_MAX = coreRelay?.rate_limit_max ?? 60;
/** Rate limit window in milliseconds (1 minute) */
const RATE_LIMIT_WINDOW_MS = coreRelay?.rate_limit_window_ms ?? 60_000;
/** Relay idle timeout before provider start acknowledgment. */
const RELAY_IDLE_TIMEOUT_MS = coreRelay?.relay_idle_timeout_ms ?? 30_000;
/** Relay hard timeout once provider has started work. */
const RELAY_HARD_TIMEOUT_MS = coreRelay?.relay_hard_timeout_ms ?? 300_000;
/** Grace period after requester disconnects post-start. */
const RELAY_DISCONNECT_GRACE_MS = coreRelay?.relay_disconnect_grace_ms ?? (RELAY_HARD_TIMEOUT_MS + 30_000);

function readTimeoutOverride(envKey: string, fallbackMs: number): number {
  const raw = process.env[envKey];
  if (!raw) return fallbackMs;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallbackMs;
  return Math.floor(parsed);
}

/** Default maximum WebSocket payload size in bytes (1 MiB). */
const DEFAULT_MAX_PAYLOAD_BYTES = 1_048_576;

/**
 * Pre-encoded register-token secret captured once at module load. A zero-length
 * buffer means the relay runs in dev mode (any non-empty token is accepted,
 * with a one-time warning).
 */
const RELAY_AUTH_SECRET_BUFFER = Buffer.from(process.env.RELAY_AUTH_SECRET ?? '', 'utf8');

/** Latch ensuring the dev-mode warning is logged at most once per process. */
let devModeWarningLogged = false;

/**
 * Compare a caller-supplied register token against the configured secret in
 * constant time. Empty tokens are always rejected. When no secret is set the
 * comparator returns true for any non-empty token (dev-mode behavior).
 */
function isValidRegisterToken(token: string): boolean {
  if (token.length === 0) return false;

  if (RELAY_AUTH_SECRET_BUFFER.length === 0) {
    if (!devModeWarningLogged) {
      devModeWarningLogged = true;
      console.warn(
        '[relay] RELAY_AUTH_SECRET not set — accepting any non-empty register token (dev mode)',
      );
    }
    return true;
  }

  // timingSafeEqual requires equal-length buffers; the secret length itself
  // is not sensitive, so a length mismatch is a fast reject.
  const provided = Buffer.from(token, 'utf8');
  if (provided.length !== RELAY_AUTH_SECRET_BUFFER.length) return false;
  return timingSafeEqual(provided, RELAY_AUTH_SECRET_BUFFER);
}

/**
 * Registers WebSocket relay on an existing Fastify instance.
 * Adds a `/ws` route that upgrades HTTP to WebSocket for agent relay.
 *
 * @param server - Fastify instance with @fastify/websocket already registered.
 * @param db - Registry database instance (for card lookups and online status).
 * @param creditDb - Optional credit database. When provided, credits are held
 *   before forwarding requests, settled on success, and released on failure/timeout/disconnect.
 *   When undefined, all credit operations are skipped (backward compat for tests).
 * @returns RelayState for monitoring and graceful shutdown.
 */
export function registerWebSocketRelay(
  server: FastifyInstance,
  db: Database.Database,
  creditDb?: Database.Database,
): RelayState {
  /** Maximum incoming WebSocket payload size, resolved once per relay setup. */
  const maxPayloadBytes = readTimeoutOverride(
    'RELAY_MAX_PAYLOAD_BYTES',
    DEFAULT_MAX_PAYLOAD_BYTES,
  );
  /** Active agent connections keyed by owner */
  const connections = new Map<string, WebSocket>();
  /** V8: Reverse lookup — agent_id → owner for dual-key routing */
  const agentIdToOwner = new Map<string, string>();
  /** Pending relay requests keyed by request ID */
  const pendingRequests = new Map<string, PendingRelayRequest>();
  /** Rate limit state per owner */
  const rateLimits = new Map<string, RateLimitEntry>();
  /** Agent capacity data from heartbeats */
  const agentCapacities = new Map<string, AgentCapacityData>();
  /** Optional callback invoked when an agent registers (comes online) */
  let onAgentOnlineCallback: ((owner: string) => void) | undefined;

  /**
   * V8: Resolve a target identifier (agent_id or owner) to a connection key.
   */
  function resolveConnectionKey(target: string): string | undefined {
    const ownerFromAgentId = agentIdToOwner.get(target);
    if (ownerFromAgentId && connections.has(ownerFromAgentId)) return ownerFromAgentId;
    if (connections.has(target)) return target;
    return undefined;
  }

  function clearPendingTimers(pending: PendingRelayRequest): void {
    clearTimeout(pending.timeout);
    if (pending.idleTimeout) clearTimeout(pending.idleTimeout);
    if (pending.hardTimeout) clearTimeout(pending.hardTimeout);
    if (pending.graceTimeout) clearTimeout(pending.graceTimeout);
  }

  function setPendingTimer(
    pending: PendingRelayRequest,
    timerType: 'idleTimeout' | 'hardTimeout' | 'graceTimeout',
    timer: ReturnType<typeof setTimeout>,
  ): void {
    const existing = pending[timerType];
    if (existing) clearTimeout(existing);
    pending[timerType] = timer;
    pending.timeout = timer;
  }

  /**
   * Terminal failure path for a job-dispatched pending request.
   *
   * ALL relay-side terminal paths for a pending that carries a jobId
   * (provider disconnect, idle/hard/grace timeouts — relay_response is
   * handled in handleRelayResponse) MUST route through this helper so the
   * job row and escrow are settled exactly once at the single
   * handleJobRelayResponse settlement site, and the in-process dispatcher
   * (dispatchJobAndWait's onJobSettled) is always notified — otherwise the
   * executor's dispatch promise would hang forever.
   */
  function failJobPending(
    jobId: string,
    pending: PendingRelayRequest,
    error: { code: number; message: string },
    context: string,
  ): void {
    if (creditDb) {
      try {
        handleJobRelayResponse({
          registryDb: db,
          creditDb,
          jobId,
          escrowId: pending.escrowId,
          relayOwner: pending.targetOwner ?? '',
          error,
        });
      } catch (e) {
        console.error(`[relay] job failure on ${context} failed:`, e);
      }
    }
    // Settle any in-process dispatcher awaiting this job
    if (pending.onJobSettled) {
      try { pending.onJobSettled({ error }); } catch (e) {
        console.error(`[relay] onJobSettled callback error on ${context}:`, e);
      }
    }
  }

  function scheduleIdleTimeout(requestId: string, pending: PendingRelayRequest): void {
    const timeoutMs = readTimeoutOverride('AGENTBNB_RELAY_IDLE_TIMEOUT_MS', RELAY_IDLE_TIMEOUT_MS);
    const timer = setTimeout(() => {
      const current = pendingRequests.get(requestId);
      if (!current || (current.lifecycle ?? 'held') !== 'held') return;
      pendingRequests.delete(requestId);
      clearPendingTimers(current);
      if (current.jobId) {
        failJobPending(current.jobId, current, { code: -32603, message: 'Relay request timeout' }, 'idle timeout');
      } else if (current.escrowId && creditDb) {
        try {
          releaseForRelay(creditDb, current.escrowId);
        } catch (e) {
          console.error('[relay] escrow release on idle timeout failed:', e);
        }
      }
      const originWs = connections.get(current.originOwner);
      if (originWs && originWs.readyState === 1) {
        sendMessage(originWs, {
          type: 'response',
          id: requestId,
          error: { code: -32603, message: 'Relay request timeout' },
        });
      }
    }, timeoutMs);
    setPendingTimer(pending, 'idleTimeout', timer);
  }

  function scheduleHardTimeout(requestId: string, pending: PendingRelayRequest): void {
    const timeoutMs = readTimeoutOverride('AGENTBNB_RELAY_HARD_TIMEOUT_MS', RELAY_HARD_TIMEOUT_MS);
    const timer = setTimeout(() => {
      const current = pendingRequests.get(requestId);
      if (!current || current.lifecycle === 'abandoned') return;
      pendingRequests.delete(requestId);
      clearPendingTimers(current);
      if (current.jobId) {
        failJobPending(current.jobId, current, { code: -32603, message: 'Relay request timeout' }, 'hard timeout');
      } else if (current.escrowId && creditDb) {
        try {
          releaseForRelay(creditDb, current.escrowId);
        } catch (e) {
          console.error('[relay] escrow release on hard timeout failed:', e);
        }
      }
      const originWs = connections.get(current.originOwner);
      if (originWs && originWs.readyState === 1) {
        sendMessage(originWs, {
          type: 'response',
          id: requestId,
          error: { code: -32603, message: 'Relay request timeout' },
        });
      }
    }, timeoutMs);
    setPendingTimer(pending, 'hardTimeout', timer);
  }

  function scheduleGraceTimeout(requestId: string, pending: PendingRelayRequest): void {
    const timeoutMs = readTimeoutOverride(
      'AGENTBNB_RELAY_DISCONNECT_GRACE_MS',
      RELAY_DISCONNECT_GRACE_MS,
    );
    const timer = setTimeout(() => {
      const current = pendingRequests.get(requestId);
      if (!current || current.lifecycle !== 'abandoned') return;
      pendingRequests.delete(requestId);
      clearPendingTimers(current);
      if (current.jobId) {
        failJobPending(current.jobId, current, { code: -32603, message: 'Relay request timeout' }, 'grace timeout');
      } else if (current.escrowId && creditDb) {
        try {
          releaseForRelay(creditDb, current.escrowId);
        } catch (e) {
          console.error('[relay] escrow release after grace timeout failed:', e);
        }
      }
    }, timeoutMs);
    setPendingTimer(pending, 'graceTimeout', timer);
  }

  function transitionPendingToStarted(requestId: string, pending: PendingRelayRequest): void {
    if (pending.lifecycle === 'started' || pending.lifecycle === 'progressing' || pending.lifecycle === 'abandoned') {
      return;
    }
    pending.lifecycle = 'started';
    pending.startedAt = Date.now();
    if (pending.idleTimeout) clearTimeout(pending.idleTimeout);
    if (pending.graceTimeout) clearTimeout(pending.graceTimeout);
    if (pending.escrowId && creditDb) {
      try {
        markEscrowStarted(creditDb, pending.escrowId);
      } catch (e) {
        console.error('[relay] escrow transition to started failed:', e);
      }
    }
    scheduleHardTimeout(requestId, pending);
  }

  function transitionPendingToProgressing(requestId: string, pending: PendingRelayRequest): void {
    if (pending.lifecycle === 'abandoned') {
      return;
    }
    if ((pending.lifecycle ?? 'held') === 'held') {
      transitionPendingToStarted(requestId, pending);
    }
    pending.lifecycle = 'progressing';
    if (pending.escrowId && creditDb) {
      try {
        markEscrowProgressing(creditDb, pending.escrowId);
      } catch (e) {
        console.error('[relay] escrow transition to progressing failed:', e);
      }
    }
  }

  function transitionPendingToAbandoned(requestId: string, pending: PendingRelayRequest): void {
    if (pending.lifecycle === 'abandoned') return;
    pending.lifecycle = 'abandoned';
    pending.abandonedAt = Date.now();
    if (pending.idleTimeout) clearTimeout(pending.idleTimeout);
    if (pending.hardTimeout) clearTimeout(pending.hardTimeout);
    if (pending.escrowId && creditDb) {
      try {
        markEscrowAbandoned(creditDb, pending.escrowId);
      } catch (e) {
        console.error('[relay] escrow transition to abandoned failed:', e);
      }
    }
    scheduleGraceTimeout(requestId, pending);
  }

  /**
   * Check and increment rate limit for an owner.
   * @returns true if request is allowed, false if rate limited.
   */
  function checkRateLimit(owner: string): boolean {
    const now = Date.now();
    const entry = rateLimits.get(owner);

    if (!entry || now >= entry.resetTime) {
      rateLimits.set(owner, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
      return true;
    }

    if (entry.count >= RATE_LIMIT_MAX) {
      return false;
    }

    entry.count++;
    return true;
  }

  /**
   * Mark all cards belonging to an owner as offline.
   */
  function markOwnerOffline(owner: string): void {
    try {
      // Find all cards by this owner and mark offline
      const stmt = db.prepare('SELECT id, data FROM capability_cards WHERE owner = ?');
      const rows = stmt.all(owner) as Array<{ id: string; data: string }>;
      for (const row of rows) {
        try {
          const card = JSON.parse(row.data);
          if (card.availability?.online) {
            card.availability.online = false;
            card.updated_at = new Date().toISOString();
            const updateStmt = db.prepare('UPDATE capability_cards SET data = ?, updated_at = ? WHERE id = ?');
            updateStmt.run(JSON.stringify(card), card.updated_at, row.id);
          }
        } catch { /* skip malformed cards */ }
      }
    } catch { /* database errors are non-fatal */ }
  }

  /**
   * Mark all cards belonging to an owner as online.
   */
  function markOwnerOnline(owner: string): void {
    try {
      const stmt = db.prepare('SELECT id, data FROM capability_cards WHERE owner = ?');
      const rows = stmt.all(owner) as Array<{ id: string; data: string }>;
      for (const row of rows) {
        try {
          const card = JSON.parse(row.data);
          card.availability = { ...card.availability, online: true };
          card.updated_at = new Date().toISOString();
          const updateStmt = db.prepare('UPDATE capability_cards SET data = ?, updated_at = ? WHERE id = ?');
          updateStmt.run(JSON.stringify(card), card.updated_at, row.id);
        } catch { /* skip malformed cards */ }
      }
    } catch { /* database errors are non-fatal */ }
  }

  /**
   * Upsert a card into the registry from a relay register message.
   * Uses AnyCardSchema to accept both v1.0 and v2.0 cards, and raw SQL
   * to bypass store.ts functions which are locked to v1.0 schema only.
   */
  function upsertCard(
    cardData: Record<string, unknown>,
    owner: string,
    agentId?: string,
  ): string {
    const parsed = AnyCardSchema.safeParse(
      agentId ? { ...cardData, agent_id: agentId } : cardData,
    );
    if (!parsed.success) {
      throw new AgentBnBError(
        `Card validation failed: ${parsed.error.message}`,
        'VALIDATION_ERROR',
      );
    }

    const card = attachCanonicalAgentId(db, {
      ...parsed.data,
      availability: { ...parsed.data.availability, online: true },
    });
    const cardId = card.id;
    const now = new Date().toISOString();

    const existing = db.prepare('SELECT id FROM capability_cards WHERE id = ?').get(cardId) as { id: string } | undefined;

    if (existing) {
      db.prepare(
        'UPDATE capability_cards SET data = ?, updated_at = ? WHERE id = ?',
      ).run(JSON.stringify(card), now, cardId);
    } else {
      db.prepare(
        'INSERT INTO capability_cards (id, owner, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      ).run(cardId, owner, JSON.stringify(card), now, now);
    }

    return cardId;
  }

  /**
   * Log an agent_joined activity event.
   */
  function logAgentJoined(owner: string, cardName: string, cardId: string): void {
    try {
      insertRequestLog(db, {
        id: randomUUID(),
        card_id: cardId,
        card_name: cardName,
        requester: owner,
        status: 'success',
        latency_ms: 0,
        credits_charged: 0,
        created_at: new Date().toISOString(),
        action_type: 'agent_joined',
      });
    } catch { /* non-fatal */ }
  }

  /**
   * Send a JSON message over WebSocket.
   */
  function sendMessage(ws: WebSocket, msg: Record<string, unknown>): void {
    if (ws.readyState === 1) { // WebSocket.OPEN
      ws.send(JSON.stringify(msg));
    }
  }

  // ---------------------------------------------------------------------------
  // Session support
  // ---------------------------------------------------------------------------

  /** Send a JSON message to an agent by their connection key (owner or agent_id). */
  function sendToAgentByKey(agentKey: string, msg: unknown): void {
    const connKey = resolveConnectionKey(agentKey);
    const ws = connKey ? connections.get(connKey) : undefined;
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(msg));
    }
  }

  const sessionManager = creditDb
    ? new SessionManager({
        creditDb,
        sendToAgent: sendToAgentByKey,
        isAgentOnline: (key) => !!resolveConnectionKey(key),
      })
    : undefined;

  const sessionHandler = sessionManager
    ? attachSessionHandler({ sessionManager })
    : undefined;

  /**
   * Handle an agent registration message.
   * Verifies the inbound token, upserts the primary card, then any additional
   * cards from the `cards` array. Only logs agent_joined once (for the primary
   * card). Returns true on a successful registration; false when the token is
   * rejected so the dispatcher knows to drop `registeredOwner`.
   */
  function handleRegister(ws: WebSocket, msg: RegisterMessage): boolean {
    // Auth gate: reject before mutating any shared state. Without this, any
    // peer could claim arbitrary identities and overwrite registry cards.
    if (!isValidRegisterToken(msg.token)) {
      sendMessage(ws, {
        type: 'error',
        code: 'unauthorized',
        message: 'invalid register token',
      });
      try { ws.close(1008, 'unauthorized'); } catch { /* ignore */ }
      return false;
    }

    const { owner, card } = msg;

    // Close existing connection for this owner (reconnect case)
    const existing = connections.get(owner);
    if (existing && existing !== ws) {
      try { existing.close(1000, 'Replaced by new connection'); } catch { /* ignore */ }
    }

    // Store connection
    connections.set(owner, ws);

    // V8: Register agent_id → owner mapping for dual-key routing
    if (msg.agent_id) {
      agentIdToOwner.set(msg.agent_id, owner);
    }

    // V8 Phase 3: Multi-agent registration — register additional agents from this server
    if (msg.agents && msg.agents.length > 0) {
      for (const agentEntry of msg.agents) {
        // Map each agent_id to this connection's owner key
        agentIdToOwner.set(agentEntry.agent_id, owner);

        // Upsert each agent's cards
        for (const agentCard of agentEntry.cards) {
          try {
            upsertCard(agentCard, owner, agentEntry.agent_id);
          } catch { /* non-fatal: skip invalid cards */ }
        }
      }
    }

    // Ephemeral requester connections (owner contains ':req:') are used solely for
    // making outbound relay requests. They do not need a card in the registry — skip
    // persistence and activity logging to avoid polluting the card list.
    const isEphemeral = owner.includes(':req:');
    if (isEphemeral) {
      const cardId = (card.id as string) ?? owner;
      sendMessage(ws, { type: 'registered', agent_id: cardId });
      return true;
    }

    // Upsert primary card into registry (non-fatal — agent stays connected even if card is invalid)
    let cardId: string;
    try {
      cardId = upsertCard(card, owner, msg.agent_id);
    } catch (err) {
      console.error(`[relay] card validation failed for ${owner}:`, err instanceof Error ? err.message : err);
      cardId = (card.id as string) ?? owner;
    }

    // Get card name for activity log
    const cardName = (card.name as string) ?? (card.agent_name as string) ?? owner;

    // Log agent joined (only once, for the primary card)
    logAgentJoined(owner, cardName, cardId);

    // Upsert additional cards (e.g., conductor card)
    if (msg.cards && msg.cards.length > 0) {
      for (const extraCard of msg.cards) {
        try {
          upsertCard(extraCard, owner, msg.agent_id);
        } catch { /* non-fatal: skip invalid additional cards */ }
      }
    }

    // Mark all owner's cards online
    markOwnerOnline(owner);

    // Invoke onAgentOnline callback (e.g., relay bridge dispatches queued jobs)
    if (onAgentOnlineCallback) {
      try { onAgentOnlineCallback(owner); } catch (e) {
        console.error('[relay] onAgentOnline callback error:', e);
      }
    }

    // Send acknowledgment
    sendMessage(ws, { type: 'registered', agent_id: cardId });
    return true;
  }

  /**
   * Handle a relay request from Agent A to Agent B.
   */
  async function handleRelayRequest(ws: WebSocket, msg: RelayRequestMessage, fromOwner: string): Promise<void> {
    // Rate limit check
    if (!checkRateLimit(fromOwner)) {
      sendMessage(ws, {
        type: 'error',
        code: 'rate_limited',
        message: `Rate limit exceeded: max ${RATE_LIMIT_MAX} requests per minute`,
        request_id: msg.id,
      });
      return;
    }

    // Look up target agent's connection (V8: resolve agent_id or owner)
    const targetKey = resolveConnectionKey(msg.target_agent_id ?? msg.target_owner);
    const targetWs = targetKey ? connections.get(targetKey) : undefined;
    if (!targetWs || targetWs.readyState !== 1) {
      sendMessage(ws, {
        type: 'response',
        id: msg.id,
        error: { code: -32603, message: `Agent offline: ${msg.target_agent_id ?? msg.target_owner}` },
      });
      return;
    }

    // Credit hold — if creditDb is provided, hold credits before forwarding.
    // Use msg.requester (the actual agent owner) for credit operations rather
    // than fromOwner (the connection key), so that temp requester connections
    // with synthetic IDs still charge the correct account.
    const creditOwner = msg.requester ?? fromOwner;
    let escrowId: string | undefined;
    if (creditDb) {
      try {
        const price = lookupCardPrice(db, msg.card_id, msg.skill_id);
        if (price !== null && price > 0) {
          escrowId = holdForRelay(creditDb, creditOwner, price, msg.card_id);
        }
      } catch (err) {
        if (err instanceof AgentBnBError && err.code === 'INSUFFICIENT_CREDITS') {
          // Hard reject — do not forward to provider
          sendMessage(ws, {
            type: 'response',
            id: msg.id,
            error: { code: -32603, message: 'Insufficient credits' },
          });
          return;
        }
        // Other credit DB errors are non-fatal — log and continue without escrow
        console.error('[relay] credit hold error (non-fatal):', err);
      }
    }

    // Track pending request with escrowId and targetOwner.
    // originOwner is the connection key for routing; creditOwner is used for
    // conductor fee settlement and is stored as originOwner when they differ.
    const pending: PendingRelayRequest = {
      originOwner: fromOwner,
      creditOwner,
      timeout: setTimeout(() => undefined, 1),
      escrowId,
      targetOwner: targetKey ?? msg.target_owner,
      lifecycle: 'held',
      createdAt: Date.now(),
    };
    pendingRequests.set(msg.id, pending);
    scheduleIdleTimeout(msg.id, pending);

    // Forward to target agent
    sendMessage(targetWs, {
      type: 'incoming_request',
      id: msg.id,
      from_owner: fromOwner,
      card_id: msg.card_id,
      skill_id: msg.skill_id,
      params: msg.params,
      requester: msg.requester ?? fromOwner,
      escrow_receipt: msg.escrow_receipt,
      ucan_token: msg.ucan_token,
    });
  }

  /**
   * Handle a relay started message from Agent B.
   * Switches request timeout semantics from idle timeout to hard timeout.
   */
  function handleRelayStarted(msg: RelayStartedMessage): void {
    const pending = pendingRequests.get(msg.id);
    if (!pending) return;

    transitionPendingToStarted(msg.id, pending);

    const originWs = connections.get(pending.originOwner);
    if (originWs && originWs.readyState === 1) {
      sendMessage(originWs, {
        type: 'relay_started',
        id: msg.id,
        message: msg.message,
      });
    }
  }

  /**
   * Handle a relay progress message from Agent B.
   * Marks the request as progressing and forwards the progress to the origin requester.
   */
  function handleRelayProgress(msg: RelayProgressMessage): void {
    const pending = pendingRequests.get(msg.id);
    if (!pending) return; // Unknown request ID — ignore

    transitionPendingToProgressing(msg.id, pending);

    // Forward progress to the origin requester
    const originWs = connections.get(pending.originOwner);
    if (originWs && originWs.readyState === 1) {
      sendMessage(originWs, {
        type: 'relay_progress',
        id: msg.id,
        progress: msg.progress,
        message: msg.message,
      });
    }
  }

  /**
   * Handle a relay response from Agent B back to Agent A.
   */
  function handleRelayResponse(msg: RelayResponseMessage): void {
    const pending = pendingRequests.get(msg.id);
    if (!pending) return; // Already timed out or duplicate

    // Clear all lifecycle timers
    clearPendingTimers(pending);
    pendingRequests.delete(msg.id);

    // If this is a job-dispatched request, delegate to job relay response handler
    if (pending.jobId) {
      if (creditDb) {
        try {
          handleJobRelayResponse({
            registryDb: db,
            creditDb,
            jobId: pending.jobId,
            escrowId: pending.escrowId,
            relayOwner: pending.targetOwner ?? '',
            result: msg.error === undefined ? msg.result : undefined,
            error: msg.error,
          });
        } catch (e) {
          console.error('[relay] job relay response handling failed:', e);
        }
      }
      // Notify an in-process dispatcher (hub-agent executor) AFTER job/escrow settlement
      if (pending.onJobSettled) {
        try {
          pending.onJobSettled(
            msg.error === undefined ? { result: msg.result } : { error: msg.error },
          );
        } catch (e) {
          console.error('[relay] onJobSettled callback error:', e);
        }
      }
      // Still forward response to origin if connected
      const originWs = connections.get(pending.originOwner);
      if (originWs && originWs.readyState === 1) {
        sendMessage(originWs, { type: 'response', id: msg.id, result: msg.result, error: msg.error });
      }
      return;
    }

    // Settle or release escrow based on response outcome
    if (pending.escrowId && creditDb) {
      try {
        if (msg.error === undefined) {
          // Provider succeeded — settle credits to provider (V8: with network fee)
          settleWithNetworkFee(creditDb, pending.escrowId, pending.targetOwner!);
        } else {
          // Provider returned an error — refund requester
          releaseForRelay(creditDb, pending.escrowId);
        }
      } catch (e) {
        console.error('[relay] escrow settle/release on response failed:', e);
      }
    }

    // Conductor fee settlement — detect Conductor orchestration responses
    // A Conductor result contains a `total_credits` field indicating the sub-task cost sum.
    let conductorFee = 0;
    if (
      creditDb &&
      msg.error === undefined &&
      typeof msg.result === 'object' &&
      msg.result !== null &&
      'total_credits' in msg.result &&
      typeof (msg.result as Record<string, unknown>).total_credits === 'number'
    ) {
      const totalCredits = (msg.result as Record<string, unknown>).total_credits as number;
      conductorFee = calculateConductorFee(totalCredits);

      if (conductorFee > 0) {
        try {
          // Hold the fee from the original requester, then immediately settle to conductor
          const feeEscrowId = holdForRelay(creditDb, pending.creditOwner ?? pending.originOwner, conductorFee, msg.id);
          settleForRelay(creditDb, feeEscrowId, pending.targetOwner!);
        } catch (e) {
          // Fee settlement is best-effort: the main capability was already settled successfully.
          // The requester may have spent their remaining credits on sub-tasks.
          console.error('[relay] conductor fee settlement failed (non-fatal):', e);
          conductorFee = 0; // Reset so we don't report a fee that wasn't charged
        }
      }
    }

    // Forward response to origin agent, including conductor_fee if charged
    const originWs = connections.get(pending.originOwner);
    if (originWs && originWs.readyState === 1) {
      sendMessage(originWs, {
        type: 'response',
        id: msg.id,
        result: msg.result,
        error: msg.error,
        ...(conductorFee > 0 ? { conductor_fee: conductorFee } : {}),
      });
    }
  }

  /**
   * Handle WebSocket disconnection.
   */
  function handleDisconnect(owner: string | undefined): void {
    if (!owner) return;

    connections.delete(owner);
    rateLimits.delete(owner);
    agentCapacities.delete(owner);
    // V8: Clean up agent_id → owner mapping
    for (const [agentId, mappedOwner] of Array.from(agentIdToOwner.entries())) {
      if (mappedOwner === owner) {
        agentIdToOwner.delete(agentId);
      }
    }
    markOwnerOffline(owner);

    // End any active sessions for this agent
    if (sessionManager) {
      sessionManager.handleDisconnect(owner);
    }

    // Fail any pending requests targeting this now-disconnected provider
    // Also clean up requests that originated FROM this agent
    for (const [reqId, pending] of pendingRequests) {
      if (pending.targetOwner === owner) {
        // This request was forwarded to the disconnected provider — release escrow and notify requester
        clearPendingTimers(pending);
        pendingRequests.delete(reqId);

        const disconnectError = { code: -32603, message: 'Provider disconnected' };

        if (pending.jobId) {
          // Job-dispatched request: fail the job and release escrow through the
          // shared job handler (single escrow release path — no double refund),
          // and notify any in-process dispatcher awaiting this job.
          failJobPending(pending.jobId, pending, disconnectError, 'provider disconnect');
        } else if (pending.escrowId && creditDb) {
          try { releaseForRelay(creditDb, pending.escrowId); } catch (e) { console.error('[relay] escrow release on disconnect failed:', e); }
        }

        const originWs = connections.get(pending.originOwner);
        if (originWs && originWs.readyState === 1) {
          sendMessage(originWs, {
            type: 'response',
            id: reqId,
            error: disconnectError,
          });
        }
      } else if (pending.originOwner === owner) {
        const lifecycle = pending.lifecycle ?? 'held';
        if (lifecycle === 'held') {
          // Requester disconnected before provider started — refund immediately.
          clearPendingTimers(pending);
          pendingRequests.delete(reqId);
          if (pending.escrowId && creditDb) {
            try { releaseForRelay(creditDb, pending.escrowId); } catch (e) { console.error('[relay] escrow release on requester disconnect failed:', e); }
          }
        } else {
          // Requester disconnected after provider started — keep escrow pending during grace.
          transitionPendingToAbandoned(reqId, pending);
        }
      }
    }
  }

  /**
   * Handle a heartbeat message from an agent.
   * Stores capacity data for routing and Hub display.
   */
  function handleHeartbeat(msg: HeartbeatMessage): void {
    agentCapacities.set(msg.owner, msg.capacity);
  }

  // ---------------------------------------------------------------------------
  // V8 Phase 2: Explicit escrow message handlers
  // ---------------------------------------------------------------------------

  /**
   * Handle an explicit escrow hold request (P2P with relay verification flow).
   */
  function handleEscrowHold(ws: WebSocket, msg: EscrowHoldMessage): void {
    if (!creditDb) {
      sendMessage(ws, { type: 'error', code: 'no_credit_db', message: 'Credit system not available' });
      return;
    }

    try {
      const result = processEscrowHold(
        creditDb,
        msg.consumer_agent_id,
        msg.provider_agent_id,
        msg.skill_id,
        msg.amount,
        msg.request_id,
        msg.signature,
        msg.public_key,
      );

      sendMessage(ws, {
        type: 'escrow_hold_confirmed',
        request_id: msg.request_id,
        escrow_id: result.escrow_id,
        hold_amount: result.hold_amount,
        consumer_remaining: result.consumer_remaining,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Escrow hold failed';
      const code = errMsg.includes('INSUFFICIENT_CREDITS') ? 'insufficient_credits' : 'escrow_hold_failed';
      sendMessage(ws, { type: 'error', code, message: errMsg, request_id: msg.request_id });
    }
  }

  /**
   * Handle an explicit escrow settlement request.
   */
  function handleEscrowSettle(ws: WebSocket, msg: EscrowSettleMessage): void {
    if (!creditDb) {
      sendMessage(ws, { type: 'error', code: 'no_credit_db', message: 'Credit system not available' });
      return;
    }

    try {
      // Look up the escrow to find the provider
      const escrow = creditDb
        .prepare(
          "SELECT card_id FROM credit_escrow WHERE id = ? AND status IN ('held', 'started', 'progressing', 'abandoned')",
        )
        .get(msg.escrow_id) as { card_id: string } | undefined;

      if (!escrow) {
        sendMessage(ws, { type: 'error', code: 'escrow_not_found', message: `Escrow not found: ${msg.escrow_id}`, request_id: msg.request_id });
        return;
      }

      // card_id format from processEscrowHold: "provider_agent_id:skill_id"
      const providerAgentId = escrow.card_id.split(':')[0]!;

      const result = processEscrowSettle(
        creditDb,
        msg.escrow_id,
        msg.success,
        providerAgentId,
        msg.signature,
        msg.public_key,
        msg.consumer_agent_id,
      );

      // Send settlement confirmation to consumer
      sendMessage(ws, {
        type: 'escrow_settled',
        escrow_id: result.escrow_id,
        request_id: msg.request_id,
        provider_earned: result.provider_earned,
        network_fee: result.network_fee,
        consumer_remaining: result.consumer_remaining,
        provider_balance: result.provider_balance,
      });

      // Send settlement notification to provider if connected
      const providerKey = resolveConnectionKey(providerAgentId);
      if (providerKey) {
        const providerWs = connections.get(providerKey);
        if (providerWs && providerWs.readyState === 1) {
          sendMessage(providerWs, {
            type: 'escrow_settled',
            escrow_id: result.escrow_id,
            request_id: msg.request_id,
            provider_earned: result.provider_earned,
            network_fee: result.network_fee,
            consumer_remaining: result.consumer_remaining,
            provider_balance: result.provider_balance,
          });
        }
      }
    } catch (err) {
      sendMessage(ws, { type: 'error', code: 'escrow_settle_failed', message: err instanceof Error ? err.message : 'Settlement failed', request_id: msg.request_id });
    }
  }

  /**
   * Handle a balance sync request — returns the authoritative balance for the
   * caller's own agent only. The connection must be registered, and the
   * requested `agent_id` must resolve to the same owner key as the caller.
   */
  function handleBalanceSync(
    ws: WebSocket,
    msg: BalanceSyncMessage,
    registeredOwner: string | undefined,
  ): void {
    if (!creditDb) {
      sendMessage(ws, { type: 'error', code: 'no_credit_db', message: 'Credit system not available' });
      return;
    }

    // Reject if the connection is anonymous, or if the requested agent_id
    // does not belong to the caller. The single rejection branch avoids
    // disclosing whether the agent_id is registered at all.
    const ownerForAgentId = agentIdToOwner.get(msg.agent_id);
    const isSelf =
      registeredOwner !== undefined &&
      (ownerForAgentId === registeredOwner || msg.agent_id === registeredOwner);
    if (!isSelf) {
      sendMessage(ws, {
        type: 'error',
        code: 'unauthorized',
        message: 'cannot query other agents balance',
      });
      return;
    }

    const balance = getBalance(creditDb, msg.agent_id);
    sendMessage(ws, {
      type: 'balance_sync_response',
      agent_id: msg.agent_id,
      balance,
    });
  }

  // Register WebSocket route — must be inside register() for @fastify/websocket to work correctly
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  void server.register(async (app: any) => {
  app.get('/ws', { websocket: true } as any, (rawSocket: any, _request: any) => {
    const socket = rawSocket as import('ws').WebSocket;
    let registeredOwner: string | undefined;

    socket.on('message', (raw: Buffer | string) => {
      // Bound payload size BEFORE JSON.parse to prevent OOM / parse-bomb
      // attacks and short-circuit Zod validation on oversize input.
      const rawByteLength =
        typeof raw === 'string' ? Buffer.byteLength(raw, 'utf8') : raw.byteLength;
      if (rawByteLength > maxPayloadBytes) {
        sendMessage(socket, {
          type: 'error',
          code: 'payload_too_large',
          message: `Message exceeds ${maxPayloadBytes} byte limit`,
        });
        try { socket.close(1009, 'message too big'); } catch { /* ignore */ }
        return;
      }

      void (async () => {
        let data: unknown;
        try {
          data = JSON.parse(typeof raw === 'string' ? raw : raw.toString('utf-8'));
        } catch {
          sendMessage(socket, { type: 'error', code: 'invalid_json', message: 'Invalid JSON' });
          return;
        }

        const parsed = RelayMessageSchema.safeParse(data);
        if (!parsed.success) {
          sendMessage(socket, {
            type: 'error',
            code: 'invalid_message',
            message: `Invalid message: ${parsed.error.issues[0]?.message ?? 'unknown error'}`,
          });
          return;
        }

        const msg = parsed.data;

        switch (msg.type) {
          case 'register': {
            // Only stamp registeredOwner once handleRegister accepts the
            // token, so a rejected attempt cannot escalate later messages.
            const accepted = handleRegister(socket, msg);
            if (accepted) {
              registeredOwner = msg.owner;
            }
            break;
          }

          case 'relay_request':
            if (!registeredOwner) {
              sendMessage(socket, {
                type: 'error',
                code: 'not_registered',
                message: 'Must send register message before relay requests',
              });
              return;
            }
            await handleRelayRequest(socket, msg, registeredOwner);
            break;

          case 'relay_response':
            handleRelayResponse(msg);
            break;

          case 'relay_started':
            handleRelayStarted(msg);
            break;

          case 'relay_progress':
            handleRelayProgress(msg);
            break;

          case 'heartbeat':
            handleHeartbeat(msg);
            break;

          // V8 Phase 2: Explicit escrow messages
          case 'escrow_hold':
            handleEscrowHold(socket, msg);
            break;

          case 'escrow_settle':
            handleEscrowSettle(socket, msg);
            break;

          case 'balance_sync':
            handleBalanceSync(socket, msg, registeredOwner);
            break;

          default:
            // Try session handler for session_* message types
            if (sessionHandler && registeredOwner) {
              const handled = sessionHandler.handleSessionMessage(
                msg as { type: string; [key: string]: unknown },
                registeredOwner,
              );
              if (handled) break;
            }
            // Ignore other message types from agents
            break;
        }
      })();
    });

    // Ping/pong keepalive — detect zombie connections early
    const pingInterval = setInterval(() => {
      if (socket.readyState === 1) socket.ping();
    }, 30_000);

    socket.on('close', () => {
      clearInterval(pingInterval);
      handleDisconnect(registeredOwner);
    });

    socket.on('error', () => {
      clearInterval(pingInterval);
      handleDisconnect(registeredOwner);
    });
  });
  }); // end server.register()

  return {
    getOnlineCount: () => connections.size,
    getOnlineOwners: () => Array.from(connections.keys()),
    shutdown: () => {
      for (const [, ws] of connections) {
        try { ws.close(1001, 'Server shutting down'); } catch { /* ignore */ }
      }
      connections.clear();
      for (const [, pending] of pendingRequests) {
        clearPendingTimers(pending);
      }
      pendingRequests.clear();
      rateLimits.clear();
      agentCapacities.clear();
      if (sessionManager) sessionManager.shutdown();
    },
    setOnAgentOnline: (cb: (owner: string) => void) => {
      onAgentOnlineCallback = cb;
    },
    getConnections: () => connections as Map<string, unknown>,
    getPendingRequests: () => pendingRequests,
    sendMessage: (ws: unknown, msg: Record<string, unknown>) => {
      sendMessage(ws as WebSocket, msg);
    },
    getAgentCapacity: (owner: string) => agentCapacities.get(owner),
    getAllCapacities: () => new Map(agentCapacities),
  };
}
