import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import {
  type Session,
  type SessionMessage,
  type SessionConfig,
  type SessionOpenMessage,
  type SessionMessageMessage,
  type SessionEndMessage,
  type SessionEndReason,
  loadSessionConfig,
} from './session-types.js';
import { SessionEscrow } from './session-escrow.js';
import { emitProviderEvent } from '../registry/provider-events.js';
import { notifyProviderEvent } from '../gateway/provider-notifier.js';
import { canonicalizeAgentId } from '../identity/agent-identity.js';

/**
 * Options for constructing a SessionManager.
 */
export interface SessionManagerOptions {
  creditDb: Database.Database;
  /** Registry database for provider event logging. */
  registryDb?: Database.Database;
  /** Send a JSON message to an agent identified by connection key. */
  sendToAgent: (agentKey: string, msg: unknown) => void;
  /** Check if an agent is currently connected. */
  isAgentOnline?: (agentKey: string) => boolean;
  /** Override session config (for testing). */
  config?: SessionConfig;
}

/**
 * Manages the lifecycle of agent-to-agent interactive sessions.
 *
 * Runs on the relay side. Handles:
 * - Session open with escrow hold
 * - Message routing between requester and provider
 * - Credit metering (per_message / per_minute / per_session)
 * - Idle and max-duration timeouts
 * - Budget enforcement
 * - Session end and credit settlement
 */
export class SessionManager {
  private sessions = new Map<string, Session>();
  private idleTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private durationTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private escrow: SessionEscrow;
  private config: SessionConfig;
  private sendToAgent: (agentKey: string, msg: unknown) => void;
  private registryDb: Database.Database | null;

  /** Maps agent connection key → set of session IDs they participate in. */
  private agentSessions = new Map<string, Set<string>>();

  constructor(opts: SessionManagerOptions) {
    this.escrow = new SessionEscrow(opts.creditDb);
    this.config = opts.config ?? loadSessionConfig();
    this.sendToAgent = opts.sendToAgent;
    this.registryDb = opts.registryDb ?? null;
  }

  /**
   * Open a new session between requester and provider.
   *
   * @param msg - Validated session-open relay message.
   * @param requesterKey - Connection key of the requester.
   * @param opts - Optional flags. `sessionMode: true` marks a v10 rental session
   *   (ADR-023/ADR-024) whose money is owned exclusively by the REST lifecycle.
   *   For rental sessions this method holds NO legacy WS escrow — the REST
   *   `POST /api/sessions` path is the single owner of the renter's budget — so
   *   the WS path can never double-settle (see {@link endSessionInternal}). The
   *   flag arrives outside the Zod-parsed `msg` because the relay schema strips
   *   unknown keys; the relay adapter reads it from the raw payload and forwards
   *   it here explicitly.
   */
  openSession(
    msg: SessionOpenMessage,
    requesterKey: string,
    opts?: { sessionMode?: boolean },
  ): Session {
    // Check concurrent session limit
    const requesterSessions = this.agentSessions.get(requesterKey);
    if (requesterSessions && requesterSessions.size >= this.config.abuse.max_concurrent_sessions_per_agent) {
      this.sendToAgent(requesterKey, {
        type: 'session_error',
        session_id: msg.session_id,
        code: 'MAX_CONCURRENT_SESSIONS',
        message: `Maximum concurrent sessions (${this.config.abuse.max_concurrent_sessions_per_agent}) reached`,
      });
      throw new Error('Max concurrent sessions reached');
    }

    const isRental = opts?.sessionMode === true;

    // Hold escrow for the full budget — but ONLY for legacy capability-call
    // sessions. Rental (session_mode) sessions: the REST lifecycle holds the
    // escrow, so the WS path must not open a second one (would double-settle).
    // Leaving escrow_id empty makes every downstream escrow op a no-op for
    // rentals (see deductMessage guards + endSessionInternal gate).
    const escrowId = isRental
      ? ''
      : this.escrow.holdBudget(msg.requester_id, msg.budget, msg.card_id);

    const now = new Date().toISOString();
    const session: Session = {
      id: msg.session_id,
      requester_id: msg.requester_id,
      provider_id: msg.provider_id,
      skill_id: msg.skill_id,
      card_id: msg.card_id,
      status: 'open',
      escrow_id: escrowId,
      budget: msg.budget,
      spent: 0,
      pricing_model: msg.pricing_model,
      messages: [],
      created_at: now,
      updated_at: now,
      // Privacy / money invariant: rental sessions never touch the WS ledger.
      ...(isRental ? { isolated_memory: true as const } : {}),
    };

    this.sessions.set(session.id, session);
    this.trackAgentSession(requesterKey, session.id);
    this.trackAgentSession(msg.provider_id, session.id);

    // Send ack to requester
    this.sendToAgent(requesterKey, {
      type: 'session_ack',
      session_id: session.id,
      escrow_id: escrowId,
      status: 'open',
    });

    // Forward initial message to provider
    const initialMsg = this.createMessage(session.id, 'requester', msg.initial_message);
    session.messages.push(initialMsg);
    session.status = 'active';
    session.updated_at = new Date().toISOString();

    this.sendToAgent(msg.provider_id, {
      type: 'session_message',
      session_id: session.id,
      sender: 'requester',
      content: msg.initial_message,
    });

    // For per_session pricing, charge the flat rate immediately — legacy path
    // only. Rental sessions never debit the WS ledger (REST owns the money), so
    // skip the deduction; `session.spent` stays 0 on the WS path for rentals.
    if (session.pricing_model === 'per_session' && !this.isRentalSession(session)) {
      const cost = this.config.pricing.per_session_flat_rate;
      this.escrow.deductMessage(escrowId, cost);
      session.spent = cost;
    }

    // Start timers
    this.resetIdleTimer(session.id);
    this.startDurationTimer(session.id);

    // Emit session.opened event
    this.emitEvent(session, {
      event_type: 'session.opened',
      skill_id: session.skill_id,
      session_id: session.id,
      requester: session.requester_id,
      credits: session.budget,
      duration_ms: 0,
      metadata: { engine: 'session', pricing_model: session.pricing_model },
    });

    return session;
  }

  /**
   * Route a message within an active session.
   */
  routeMessage(msg: SessionMessageMessage, senderKey: string): void {
    const session = this.sessions.get(msg.session_id);
    if (!session) {
      this.sendToAgent(senderKey, {
        type: 'session_error',
        session_id: msg.session_id,
        code: 'SESSION_NOT_FOUND',
        message: 'Session not found',
      });
      return;
    }

    if (session.status !== 'active') {
      this.sendToAgent(senderKey, {
        type: 'session_error',
        session_id: msg.session_id,
        code: 'SESSION_NOT_ACTIVE',
        message: `Session is ${session.status}, not active`,
      });
      return;
    }

    // Check message limit
    if (session.messages.length >= this.config.pricing.max_messages_per_session) {
      this.endSessionInternal(session, 'budget_exhausted');
      return;
    }

    // Per-message cost (charged on provider reply) — legacy path only.
    // Rental sessions are metered + settled by the REST lifecycle, never by the
    // WS ledger, so skip the deduction entirely for them.
    if (
      session.pricing_model === 'per_message' &&
      msg.sender === 'provider' &&
      !this.isRentalSession(session)
    ) {
      const rate = this.config.pricing.per_message_base_rate;
      const { remaining } = this.escrow.deductMessage(session.escrow_id, rate);
      session.spent += rate;

      if (remaining <= 0) {
        // Record the message first, then end
        const record = this.createMessage(session.id, msg.sender, msg.content, msg.metadata);
        session.messages.push(record);
        session.updated_at = new Date().toISOString();

        // Forward the last message before ending
        const targetKey = this.getCounterpartyKey(session, msg.sender);
        this.sendToAgent(targetKey, {
          type: 'session_message',
          session_id: session.id,
          sender: msg.sender,
          content: msg.content,
          metadata: msg.metadata,
        });

        this.endSessionInternal(session, 'budget_exhausted');
        return;
      }
    }

    // Record message
    const record = this.createMessage(session.id, msg.sender, msg.content, msg.metadata);
    session.messages.push(record);
    session.updated_at = new Date().toISOString();

    // Forward to counterparty
    const targetKey = this.getCounterpartyKey(session, msg.sender);
    this.sendToAgent(targetKey, {
      type: 'session_message',
      session_id: session.id,
      sender: msg.sender,
      content: msg.content,
      metadata: msg.metadata,
    });

    // Emit session.message event
    this.emitEvent(session, {
      event_type: 'session.message',
      skill_id: session.skill_id,
      session_id: session.id,
      requester: session.requester_id,
      credits: session.spent,
      duration_ms: Date.now() - new Date(session.created_at).getTime(),
      metadata: { message_count: session.messages.length, running_cost: session.spent, sender: msg.sender },
    });

    // Reset idle timer
    this.resetIdleTimer(session.id);
  }

  /**
   * End a session at the request of either party.
   */
  endSession(msg: SessionEndMessage, _senderKey: string): void {
    const session = this.sessions.get(msg.session_id);
    if (!session) return;
    if (session.status === 'settled' || session.status === 'closed') return;

    this.endSessionInternal(session, msg.reason as SessionEndReason);
  }

  /**
   * Handle agent disconnection — end all their active sessions.
   */
  handleDisconnect(agentKey: string): void {
    const sessionIds = this.agentSessions.get(agentKey);
    if (!sessionIds) return;

    for (const sessionId of sessionIds) {
      const session = this.sessions.get(sessionId);
      if (session && session.status !== 'settled' && session.status !== 'closed') {
        this.endSessionInternal(session, 'error');
      }
    }
  }

  /** Get a session by ID. */
  getSession(sessionId: string): Session | undefined {
    return this.sessions.get(sessionId);
  }

  /** List sessions, optionally filtered by agent. */
  listSessions(agentId?: string): Session[] {
    if (!agentId) return Array.from(this.sessions.values());
    return Array.from(this.sessions.values()).filter(
      (s) => s.requester_id === agentId || s.provider_id === agentId,
    );
  }

  /** Clean up all timers (for graceful shutdown). */
  shutdown(): void {
    for (const timer of this.idleTimers.values()) clearTimeout(timer);
    for (const timer of this.durationTimers.values()) clearTimeout(timer);
    this.idleTimers.clear();
    this.durationTimers.clear();
  }

  // -------------------------------------------------------------------------
  // Event emission
  // -------------------------------------------------------------------------

  /**
   * Emit a provider event + Telegram notification. Silently no-ops on failure.
   *
   * Caller must pass the session so the canonical provider agent_id can be
   * stamped onto the event for per-identity scoping (audit P0). When the
   * caller supplies an `agent_id` directly on the event, it wins.
   */
  private emitEvent(
    session: Session,
    event: Parameters<typeof emitProviderEvent>[1],
  ): void {
    if (!this.registryDb) return;
    try {
      const providerAgentId = event.agent_id
        ?? canonicalizeAgentId(this.registryDb, session.provider_id);
      const emitted = emitProviderEvent(this.registryDb, {
        ...event,
        agent_id: providerAgentId,
      });
      notifyProviderEvent(emitted).catch(() => {});
    } catch { /* silent */ }
  }

  // -------------------------------------------------------------------------
  // Internal helpers
  // -------------------------------------------------------------------------

  /**
   * Whether a session is a v10 rental session whose money is owned by the REST
   * lifecycle and must never touch the legacy WS ledger.
   *
   * A rental session is flagged at open time via `isolated_memory: true`
   * (ADR-024 privacy invariant) and, by construction, holds no WS escrow
   * (`escrow_id === ''`). Either signal alone is sufficient — the empty escrow
   * is a defensive belt-and-braces guard so a rental session can never be
   * settled even if the flag were lost.
   */
  private isRentalSession(session: Session): boolean {
    return session.isolated_memory === true || session.escrow_id === '';
  }

  private endSessionInternal(session: Session, reason: SessionEndReason): void {
    session.status = 'closing';
    session.end_reason = reason;
    session.ended_at = new Date().toISOString();

    // Clear timers
    this.clearTimers(session.id);

    // Settle credits — legacy capability-call path ONLY.
    //
    // The REST rental lifecycle (POST /api/sessions[/:id/end]) is the single
    // owner of a rental session's money (ADR-023). SessionRoom.endSessionAndNavigate
    // fires BOTH ws.endSession() and POST /end; if the WS path settled here too,
    // a rental session would be settled twice. Rental (session_mode) sessions
    // therefore never hold a WS escrow (escrow_id === '') and never settle/refund
    // on this path — they are inert against the ledger here by construction.
    if (!this.isRentalSession(session)) {
      if (session.spent > 0) {
        this.escrow.settle(session.escrow_id, session.provider_id);
      } else {
        this.escrow.refund(session.escrow_id);
      }
    }

    const durationMs = Date.now() - new Date(session.created_at).getTime();
    const settledMsg = {
      type: 'session_settled' as const,
      session_id: session.id,
      total_cost: session.spent,
      messages_count: session.messages.length,
      duration_seconds: Math.round(durationMs / 1000),
      refunded: session.budget - session.spent,
    };

    session.status = 'settled';
    session.updated_at = new Date().toISOString();

    // Emit session event. For legacy capability-call sessions, session.failed
    // includes the last 3 messages for debug context. For rental (session_mode)
    // sessions this is FORBIDDEN by ADR-024 Layer 1 — conversation content must
    // never be persisted server-side (provider_events.metadata is an ungated
    // durable column read back by owner dashboards). Rental failures therefore
    // record boundary facts only. This makes the privacy seal intentional rather
    // than relying on the relay omitting `registryDb` (privacy-softspots §1.2/§3).
    const isFailed = reason === 'error';
    const eventMetadata: Record<string, unknown> = {
      total_messages: session.messages.length,
      reason,
      refunded: session.budget - session.spent,
    };
    if (isFailed && !this.isRentalSession(session)) {
      eventMetadata['last_messages'] = session.messages.slice(-3).map((m) => ({
        sender: m.sender,
        content: m.content.slice(0, 200),
      }));
    }
    this.emitEvent(session, {
      event_type: isFailed ? 'session.failed' : 'session.ended',
      skill_id: session.skill_id,
      session_id: session.id,
      requester: session.requester_id,
      credits: session.spent,
      duration_ms: durationMs,
      metadata: eventMetadata,
    });

    // Notify both parties
    this.sendToAgent(session.requester_id, settledMsg);
    this.sendToAgent(session.provider_id, settledMsg);

    // Mark closed and clean up
    session.status = 'closed';
    this.untrackAgentSession(session.requester_id, session.id);
    this.untrackAgentSession(session.provider_id, session.id);
  }

  private resetIdleTimer(sessionId: string): void {
    const existing = this.idleTimers.get(sessionId);
    if (existing) clearTimeout(existing);

    const timer = setTimeout(() => {
      const session = this.sessions.get(sessionId);
      if (session && session.status === 'active') {
        this.endSessionInternal(session, 'timeout');
      }
    }, this.config.timeouts.idle_timeout_ms);

    this.idleTimers.set(sessionId, timer);
  }

  private startDurationTimer(sessionId: string): void {
    const timer = setTimeout(() => {
      const session = this.sessions.get(sessionId);
      if (session && session.status !== 'settled' && session.status !== 'closed') {
        this.endSessionInternal(session, 'timeout');
      }
    }, this.config.timeouts.max_session_duration_ms);

    this.durationTimers.set(sessionId, timer);
  }

  private clearTimers(sessionId: string): void {
    const idle = this.idleTimers.get(sessionId);
    if (idle) { clearTimeout(idle); this.idleTimers.delete(sessionId); }
    const dur = this.durationTimers.get(sessionId);
    if (dur) { clearTimeout(dur); this.durationTimers.delete(sessionId); }
  }

  private createMessage(
    sessionId: string,
    sender: 'requester' | 'provider',
    content: string,
    metadata?: SessionMessage['metadata'],
  ): SessionMessage {
    return {
      id: randomUUID(),
      session_id: sessionId,
      sender,
      content,
      timestamp: new Date().toISOString(),
      metadata,
    };
  }

  private getCounterpartyKey(session: Session, sender: 'requester' | 'provider'): string {
    return sender === 'requester' ? session.provider_id : session.requester_id;
  }

  private trackAgentSession(agentKey: string, sessionId: string): void {
    let set = this.agentSessions.get(agentKey);
    if (!set) { set = new Set(); this.agentSessions.set(agentKey, set); }
    set.add(sessionId);
  }

  private untrackAgentSession(agentKey: string, sessionId: string): void {
    const set = this.agentSessions.get(agentKey);
    if (set) { set.delete(sessionId); if (set.size === 0) this.agentSessions.delete(agentKey); }
  }
}
