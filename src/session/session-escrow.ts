import type Database from 'better-sqlite3';
import { holdEscrow, settleEscrowPartial, releaseEscrow } from '../credit/escrow.js';
import type { SessionPricingModel } from './session-types.js';

/**
 * Structured record emitted when a money-relevant escrow anomaly is detected
 * (e.g. lost in-memory tracking forcing a safe full-refund). Carries the escrow
 * boundary facts needed to reconcile against the persisted spend ledger — never
 * conversation content (ADR-024).
 */
export interface SessionEscrowAnomaly {
  readonly event: 'lost_tracking_full_refund';
  readonly escrowId: string;
  readonly providerOwner: string;
  readonly detail: string;
}

/**
 * Sink for {@link SessionEscrowAnomaly} records. Injected so the money path emits
 * structured, queryable telemetry instead of `console.warn`. Defaults to a sink
 * that forwards through `process.emitWarning` with a stable structured type, so
 * anomalies remain observable without an ad-hoc `console` call.
 */
export type SessionEscrowAnomalySink = (anomaly: SessionEscrowAnomaly) => void;

/**
 * Default anomaly sink: forward through `process.emitWarning` with a stable type
 * tag so lost-tracking events are surfaced via the Node diagnostics channel
 * (capturable by `process.on('warning')`) rather than raw stdout logging.
 */
const defaultAnomalySink: SessionEscrowAnomalySink = (anomaly) => {
  process.emitWarning(
    `${anomaly.detail} (escrow=${anomaly.escrowId}, provider=${anomaly.providerOwner})`,
    { type: 'AgentBnBSessionEscrowAnomaly', code: anomaly.event },
  );
};

/**
 * Session-specific credit escrow.
 *
 * Wraps the existing escrow system to support incremental deduction during
 * a multi-turn session. Full budget is held upfront; spent amount is tracked
 * in-memory. On session end, the actual cost is settled and the remainder
 * is refunded.
 */
export class SessionEscrow {
  /** escrowId → { budget, spent } */
  private tracking = new Map<string, { budget: number; spent: number }>();

  /**
   * @param creditDb - Open credit ledger database.
   * @param onAnomaly - Optional structured sink for money-relevant anomalies
   *   (lost tracking forcing a safe full refund). Defaults to a
   *   `process.emitWarning`-backed sink so production never depends on `console`.
   */
  constructor(
    private creditDb: Database.Database,
    private onAnomaly: SessionEscrowAnomalySink = defaultAnomalySink,
  ) {}

  /**
   * Hold the full session budget in escrow.
   * @returns The escrow ID for tracking.
   */
  holdBudget(owner: string, budget: number, cardId: string): string {
    const escrowId = holdEscrow(this.creditDb, owner, budget, cardId);
    this.tracking.set(escrowId, { budget, spent: 0 });
    return escrowId;
  }

  /**
   * Record a per-message deduction against the session budget.
   * Does not touch the DB — tracking is in-memory until settle.
   */
  deductMessage(escrowId: string, rate: number): { spent: number; remaining: number } {
    return this.deduct(escrowId, rate);
  }

  /**
   * Record a per-minute deduction against the session budget.
   */
  deductMinute(escrowId: string, rate: number): { spent: number; remaining: number } {
    return this.deduct(escrowId, rate);
  }

  /**
   * Settle the session escrow. Pays the provider the actual cost (spent portion
   * net of the network fee) and refunds the unspent remainder to the requester.
   *
   * Issue #93 fix: previously this settled the renter's ENTIRE held budget to the
   * provider whenever `spent > 0`, contradicting the documented behaviour. It now
   * routes through {@link settleEscrowPartial} so the spent/refund split is honoured.
   *
   * @param escrowId - The escrow ID to settle.
   * @param providerOwner - Agent identifier who receives the spent credits.
   */
  settle(escrowId: string, providerOwner: string): void {
    const t = this.tracking.get(escrowId);
    if (!t) {
      // No tracking (e.g. process restart lost in-memory state) — refund in full
      // rather than over-pay the provider. The REST lifecycle persists spend in
      // the DB and is the canonical money path; this in-memory wrapper must never
      // settle more than it can prove was spent.
      //
      // MONEY OUTCOME: provider receives 0, renter is refunded the full budget.
      // This is the safe default (never over-pay), but it under-pays the provider
      // for any work whose spend was only tracked in memory. Surface it through
      // the structured anomaly sink so a lost-tracking event is queryable
      // alongside the credit ledger telemetry and never silently misread as a
      // correct settlement (no `console.*` in the production money path).
      this.onAnomaly({
        event: 'lost_tracking_full_refund',
        escrowId,
        providerOwner,
        detail:
          'SessionEscrow.settle: no in-memory tracking — refunding renter in full, ' +
          'provider paid 0. Lost tracking likely from a process restart; ' +
          'reconcile via the REST spend ledger.',
      });
      releaseEscrow(this.creditDb, escrowId);
      return;
    }

    if (t.spent <= 0) {
      // Nothing spent — full refund
      releaseEscrow(this.creditDb, escrowId);
    } else {
      // Settle only the spent portion; refund the remainder to the requester.
      settleEscrowPartial(this.creditDb, escrowId, providerOwner, t.spent);
    }
    this.tracking.delete(escrowId);
  }

  /**
   * Release the escrow entirely — full refund to requester.
   */
  refund(escrowId: string): void {
    releaseEscrow(this.creditDb, escrowId);
    this.tracking.delete(escrowId);
  }

  /**
   * Get remaining budget for a session escrow.
   */
  getRemainingBudget(escrowId: string): number {
    const t = this.tracking.get(escrowId);
    if (!t) return 0;
    return t.budget - t.spent;
  }

  /**
   * Get total spent for a session escrow.
   */
  getSpent(escrowId: string): number {
    return this.tracking.get(escrowId)?.spent ?? 0;
  }

  /**
   * Check if the budget is exhausted.
   */
  isBudgetExhausted(escrowId: string): boolean {
    return this.getRemainingBudget(escrowId) <= 0;
  }

  /**
   * Calculate the cost for a single interaction based on pricing model.
   */
  calculateCost(
    pricingModel: SessionPricingModel,
    rate: number,
    durationMinutes?: number,
  ): number {
    switch (pricingModel) {
      case 'per_message':
        return rate;
      case 'per_minute':
        return Math.ceil(durationMinutes ?? 1) * rate;
      case 'per_session':
        return rate; // flat, charged once at open
    }
  }

  private deduct(escrowId: string, amount: number): { spent: number; remaining: number } {
    const t = this.tracking.get(escrowId);
    if (!t) {
      throw new Error(`No session escrow tracking for ${escrowId}`);
    }
    t.spent += amount;
    return { spent: t.spent, remaining: t.budget - t.spent };
  }
}
