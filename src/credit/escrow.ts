import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { AgentBnBError } from '../types/index.js';
import { registerProvider, getProviderNumber, getProviderBonus, getActiveVoucher, consumeVoucher, restoreVoucher } from './ledger.js';
import { recordSuccessfulHire } from './reliability-metrics.js';
import { canonicalizeCreditOwner } from './owner-normalization.js';
import { loadCoreConfig } from '../core-config.js';

const coreEconomics = loadCoreConfig<{ network_fee_rate?: number }>('economics');

/** Network fee rate applied to settled escrows (5%). */
export const NETWORK_FEE_RATE = coreEconomics?.network_fee_rate ?? 0.05;
/** Escrow lifecycle statuses. */
export type EscrowStatus = 'held' | 'started' | 'progressing' | 'abandoned' | 'settled' | 'released';
/** Non-terminal escrow statuses that can still be finalized to settled/released. */
const FINALIZABLE_ESCROW_STATUSES: ReadonlySet<EscrowStatus> = new Set([
  'held',
  'started',
  'progressing',
  'abandoned',
]);
const TERMINAL_ESCROW_STATUSES: ReadonlySet<EscrowStatus> = new Set(['settled', 'released']);

/**
 * An escrow record holding credits during capability execution
 */
export interface EscrowRecord {
  id: string;
  owner: string;
  amount: number;
  card_id: string;
  status: EscrowStatus;
  created_at: string;
  settled_at: string | null;
}

interface EscrowMutationRow {
  id: string;
  owner: string;
  amount: number;
  status: string;
  funding_source: string;
  voucher_id: string | null;
}

function getEscrowForMutation(
  db: Database.Database,
  escrowId: string,
): EscrowMutationRow {
  const escrow = db
    .prepare('SELECT id, owner, amount, status, funding_source, voucher_id FROM credit_escrow WHERE id = ?')
    .get(escrowId) as EscrowMutationRow | undefined;
  if (!escrow) {
    throw new AgentBnBError(`Escrow not found: ${escrowId}`, 'ESCROW_NOT_FOUND');
  }
  return {
    ...escrow,
    owner: canonicalizeCreditOwner(db, escrow.owner),
  };
}

function updateEscrowStatus(
  db: Database.Database,
  escrowId: string,
  fromStatuses: readonly EscrowStatus[],
  toStatus: EscrowStatus,
): void {
  const now = new Date().toISOString();
  const transition = db.transaction(() => {
    const escrow = getEscrowForMutation(db, escrowId);
    const current = escrow.status as EscrowStatus;
    if (!fromStatuses.includes(current)) {
      throw new AgentBnBError(
        `Invalid escrow transition for ${escrowId}: ${current} -> ${toStatus}`,
        'ESCROW_INVALID_TRANSITION',
      );
    }
    if (current === toStatus) return;
    const settledAt = TERMINAL_ESCROW_STATUSES.has(toStatus) ? now : null;
    db.prepare('UPDATE credit_escrow SET status = ?, settled_at = ? WHERE id = ?').run(
      toStatus,
      settledAt,
      escrowId,
    );
  });
  transition();
}

/**
 * Refunds `amount` credits for a finalizing escrow back to the SAME funding
 * source the hold was drawn from.
 *
 * - `funding_source === 'voucher'` with a known `voucher_id` → restore to the
 *   originating voucher (non-cashable headroom). This prevents a voucher-funded
 *   renter from converting bootstrap-voucher credits into spendable balance on
 *   refund (Gap #1 — voucher value leak / double-spend).
 * - otherwise → credit the owner's spendable balance, as before.
 *
 * Either way a `refund` transaction is logged for the owner so the ledger trail
 * is unchanged. Returns nothing; the caller owns status transitions.
 *
 * @param db - The credit database instance (must be inside a transaction).
 * @param escrow - The escrow row being finalized.
 * @param amount - Credits to refund. A non-positive amount is a no-op.
 * @param now - ISO timestamp for the ledger row.
 */
function refundToSource(
  db: Database.Database,
  escrow: EscrowMutationRow,
  amount: number,
  now: string,
): void {
  if (amount <= 0) return;

  if (escrow.funding_source === 'voucher' && escrow.voucher_id) {
    // Return the unspent remainder to the voucher, NOT the spendable balance.
    restoreVoucher(db, escrow.voucher_id, amount);
  } else {
    db.prepare(
      'UPDATE credit_balances SET balance = balance + ?, updated_at = ? WHERE owner = ?',
    ).run(amount, now, escrow.owner);
  }

  db.prepare(
    'INSERT INTO credit_transactions (id, owner, amount, reason, reference_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(randomUUID(), escrow.owner, amount, 'refund', escrow.id, now);
}

function assertEscrowCanFinalize(escrow: EscrowMutationRow): void {
  const status = escrow.status as EscrowStatus;
  if (FINALIZABLE_ESCROW_STATUSES.has(status)) {
    return;
  }
  if (TERMINAL_ESCROW_STATUSES.has(status)) {
    throw new AgentBnBError(
      `Escrow ${escrow.id} is already ${status}`,
      'ESCROW_ALREADY_SETTLED',
    );
  }
  throw new AgentBnBError(
    `Escrow ${escrow.id} has invalid lifecycle status: ${escrow.status}`,
    'ESCROW_INVALID_TRANSITION',
  );
}

/**
 * Creates an escrow hold on credits.
 * Atomically deducts the amount from the owner's balance and creates an escrow record.
 * Throws if the owner has insufficient credits.
 *
 * @param db - The credit database instance.
 * @param owner - Agent identifier (requester).
 * @param amount - Number of credits to hold.
 * @param cardId - Capability Card ID being requested.
 * @returns The new escrow ID.
 * @throws {AgentBnBError} with code 'INSUFFICIENT_CREDITS' if balance < amount.
 */
export function holdEscrow(
  db: Database.Database,
  owner: string,
  amount: number,
  cardId: string,
): string {
  const canonicalOwner = canonicalizeCreditOwner(db, owner);
  const escrowId = randomUUID();
  const now = new Date().toISOString();

  const hold = db.transaction(() => {
    // Check for active voucher first
    const voucher = getActiveVoucher(db, canonicalOwner);
    if (voucher && voucher.remaining >= amount) {
      // Use voucher instead of balance
      consumeVoucher(db, voucher.id, amount);

      // Record the originating voucher so a partial settle / release returns the
      // unspent remainder to the voucher rather than the spendable balance
      // (Gap #1 — voucher value leak).
      db.prepare(
        'INSERT INTO credit_escrow (id, owner, amount, card_id, status, created_at, funding_source, voucher_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(escrowId, canonicalOwner, amount, cardId, 'held', now, 'voucher', voucher.id);

      db.prepare(
        'INSERT INTO credit_transactions (id, owner, amount, reason, reference_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(randomUUID(), canonicalOwner, -amount, 'voucher_hold', escrowId, now);
    } else {
      // Normal balance deduction
      const row = db
        .prepare('SELECT balance FROM credit_balances WHERE owner = ?')
        .get(canonicalOwner) as { balance: number } | undefined;

      if (!row || row.balance < amount) {
        throw new AgentBnBError('Insufficient credits', 'INSUFFICIENT_CREDITS');
      }

      db.prepare(
        'UPDATE credit_balances SET balance = balance - ?, updated_at = ? WHERE owner = ? AND balance >= ?',
      ).run(amount, now, canonicalOwner, amount);

      db.prepare(
        'INSERT INTO credit_escrow (id, owner, amount, card_id, status, created_at, funding_source) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(escrowId, canonicalOwner, amount, cardId, 'held', now, 'balance');

      db.prepare(
        'INSERT INTO credit_transactions (id, owner, amount, reason, reference_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(randomUUID(), canonicalOwner, -amount, 'escrow_hold', escrowId, now);
    }
  });

  hold();
  return escrowId;
}

/**
 * Marks a held escrow as started when the provider acknowledges request receipt.
 *
 * @param db - The credit database instance.
 * @param escrowId - The escrow ID to transition.
 */
export function markEscrowStarted(db: Database.Database, escrowId: string): void {
  updateEscrowStatus(db, escrowId, ['held', 'started'], 'started');
}

/**
 * Marks an escrow as progressing when provider emits progress heartbeats.
 *
 * @param db - The credit database instance.
 * @param escrowId - The escrow ID to transition.
 */
export function markEscrowProgressing(db: Database.Database, escrowId: string): void {
  updateEscrowStatus(db, escrowId, ['held', 'started', 'progressing'], 'progressing');
}

/**
 * Marks an in-flight escrow as abandoned (requester disconnected after start).
 *
 * @param db - The credit database instance.
 * @param escrowId - The escrow ID to transition.
 */
export function markEscrowAbandoned(db: Database.Database, escrowId: string): void {
  updateEscrowStatus(db, escrowId, ['started', 'progressing', 'abandoned'], 'abandoned');
}

/**
 * Settles an escrow — transfers credits to the capability owner upon successful execution.
 * Sets escrow status to 'settled'.
 *
 * @param db - The credit database instance.
 * @param escrowId - The escrow ID to settle.
 * @param recipientOwner - Agent identifier who will receive the credits.
 * @throws {AgentBnBError} with code 'ESCROW_NOT_FOUND' if escrow does not exist.
 * @throws {AgentBnBError} with code 'ESCROW_ALREADY_SETTLED' if escrow is not in 'held' status.
 */
export function settleEscrow(
  db: Database.Database,
  escrowId: string,
  recipientOwner: string,
): void {
  const canonicalRecipientOwner = canonicalizeCreditOwner(db, recipientOwner);
  const now = new Date().toISOString();

  const settle = db.transaction(() => {
    const escrow = getEscrowForMutation(db, escrowId);
    assertEscrowCanFinalize(escrow);

    // Network fee (5%)
    const feeAmount = Math.floor(escrow.amount * NETWORK_FEE_RATE);
    const providerAmount = escrow.amount - feeAmount;

    // Credit recipient (capability owner) — INSERT OR IGNORE in case they don't have a balance row yet
    db.prepare(
      'INSERT OR IGNORE INTO credit_balances (owner, balance, updated_at) VALUES (?, 0, ?)',
    ).run(canonicalRecipientOwner, now);

    db.prepare(
      'UPDATE credit_balances SET balance = balance + ?, updated_at = ? WHERE owner = ?',
    ).run(providerAmount, now, canonicalRecipientOwner);

    // Credit platform treasury with fee
    if (feeAmount > 0) {
      db.prepare(
        'INSERT OR IGNORE INTO credit_balances (owner, balance, updated_at) VALUES (?, 0, ?)',
      ).run('platform_treasury', now);
      db.prepare(
        'UPDATE credit_balances SET balance = balance + ?, updated_at = ? WHERE owner = ?',
      ).run(feeAmount, now, 'platform_treasury');
      db.prepare(
        'INSERT INTO credit_transactions (id, owner, amount, reason, reference_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(randomUUID(), 'platform_treasury', feeAmount, 'network_fee', escrowId, now);
    }

    // Mark escrow as settled
    db.prepare(
      'UPDATE credit_escrow SET status = ?, settled_at = ? WHERE id = ?',
    ).run('settled', now, escrowId);

    // Log settlement for recipient (providerAmount, not full)
    db.prepare(
      'INSERT INTO credit_transactions (id, owner, amount, reason, reference_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(randomUUID(), canonicalRecipientOwner, providerAmount, 'settlement', escrowId, now);

    // First Provider Bonus
    let providerNum = getProviderNumber(db, canonicalRecipientOwner);
    if (providerNum === null) {
      providerNum = registerProvider(db, canonicalRecipientOwner);
    }
    const bonus = getProviderBonus(providerNum);
    if (bonus > 1.0) {
      const bonusAmount = Math.floor(providerAmount * (bonus - 1));
      if (bonusAmount > 0) {
        // Bonus comes from platform_treasury
        db.prepare(
          'INSERT OR IGNORE INTO credit_balances (owner, balance, updated_at) VALUES (?, 0, ?)',
        ).run('platform_treasury', now);
        db.prepare(
          'UPDATE credit_balances SET balance = balance + ?, updated_at = ? WHERE owner = ?',
        ).run(bonusAmount, now, canonicalRecipientOwner);
        db.prepare(
          'INSERT INTO credit_transactions (id, owner, amount, reason, reference_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(randomUUID(), canonicalRecipientOwner, bonusAmount, 'provider_bonus', escrowId, now);
      }
    }

    // Update reliability metrics — record successful hire
    try {
      recordSuccessfulHire(db, canonicalRecipientOwner, escrow.owner);
    } catch {
      // Non-fatal — metrics collection should not block settlement
    }
  });

  settle();
}

/**
 * Result of a partial escrow settlement.
 */
export interface PartialSettleResult {
  /** Net credits transferred to the provider (spent portion minus network fee). */
  settled: number;
  /** Credits refunded back to the renter (held budget minus spent portion). */
  refunded: number;
  /** Network fee taken from the spent portion. */
  fee: number;
}

/**
 * Settles an escrow PARTIALLY — pays the provider only the spent portion (net of
 * the network fee) and refunds the unspent remainder to the original requester.
 *
 * This is the rental-session settlement primitive (Issue #93 fix). Unlike
 * {@link settleEscrow}, which always settles the full held `escrow.amount` to the
 * provider, this function honours the "settle spent / refund remainder" contract:
 * the renter only pays for what was actually consumed.
 *
 * Semantics (single atomic transaction, mirroring {@link settleEscrow}):
 * - `spent` is clamped to `[0, escrow.amount]`.
 * - `spent === 0` → behaves exactly like {@link releaseEscrow} (status `released`,
 *   full refund, `refund` transaction). No provider credit, no fee.
 * - `spent === escrow.amount` → equivalent to {@link settleEscrow} (full settle,
 *   zero refund).
 * - `0 < spent < escrow.amount` → provider receives `spent - fee`, treasury
 *   receives `fee = floor(spent * NETWORK_FEE_RATE)`, renter is refunded
 *   `escrow.amount - spent`. The network fee and the first-provider bonus apply
 *   to the SPENT portion only, never the held budget.
 *
 * @param db - The credit database instance.
 * @param escrowId - The escrow ID to settle.
 * @param recipientOwner - Agent identifier who will receive the spent credits.
 * @param spentAmount - Credits actually consumed during the session.
 * @returns The amounts moved: `{ settled, refunded, fee }`.
 * @throws {AgentBnBError} with code 'ESCROW_NOT_FOUND' if escrow does not exist.
 * @throws {AgentBnBError} with code 'ESCROW_ALREADY_SETTLED' if escrow is already terminal.
 */
export function settleEscrowPartial(
  db: Database.Database,
  escrowId: string,
  recipientOwner: string,
  spentAmount: number,
): PartialSettleResult {
  const canonicalRecipientOwner = canonicalizeCreditOwner(db, recipientOwner);
  const now = new Date().toISOString();

  const settle = db.transaction((): PartialSettleResult => {
    const escrow = getEscrowForMutation(db, escrowId);
    assertEscrowCanFinalize(escrow);

    const spent = Math.max(0, Math.min(spentAmount, escrow.amount));

    // Nothing spent → full refund (release semantics). Routed back to the
    // original funding source (voucher or balance) — Gap #1.
    if (spent === 0) {
      refundToSource(db, escrow, escrow.amount, now);

      db.prepare(
        'UPDATE credit_escrow SET status = ?, settled_at = ? WHERE id = ?',
      ).run('released', now, escrowId);

      return { settled: 0, refunded: escrow.amount, fee: 0 };
    }

    // Network fee on the SPENT portion only.
    const feeAmount = Math.floor(spent * NETWORK_FEE_RATE);
    const providerAmount = spent - feeAmount;
    const refundAmount = escrow.amount - spent;

    // Credit recipient (capability owner) — INSERT OR IGNORE in case they don't have a balance row yet
    db.prepare(
      'INSERT OR IGNORE INTO credit_balances (owner, balance, updated_at) VALUES (?, 0, ?)',
    ).run(canonicalRecipientOwner, now);

    db.prepare(
      'UPDATE credit_balances SET balance = balance + ?, updated_at = ? WHERE owner = ?',
    ).run(providerAmount, now, canonicalRecipientOwner);

    // Credit platform treasury with fee
    if (feeAmount > 0) {
      db.prepare(
        'INSERT OR IGNORE INTO credit_balances (owner, balance, updated_at) VALUES (?, 0, ?)',
      ).run('platform_treasury', now);
      db.prepare(
        'UPDATE credit_balances SET balance = balance + ?, updated_at = ? WHERE owner = ?',
      ).run(feeAmount, now, 'platform_treasury');
      db.prepare(
        'INSERT INTO credit_transactions (id, owner, amount, reason, reference_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(randomUUID(), 'platform_treasury', feeAmount, 'network_fee', escrowId, now);
    }

    // Refund the unspent remainder to the original funding source — voucher
    // headroom for voucher-funded holds, spendable balance otherwise (Gap #1).
    refundToSource(db, escrow, refundAmount, now);

    // Mark escrow as settled
    db.prepare(
      'UPDATE credit_escrow SET status = ?, settled_at = ? WHERE id = ?',
    ).run('settled', now, escrowId);

    // Log settlement for recipient (providerAmount, not full)
    db.prepare(
      'INSERT INTO credit_transactions (id, owner, amount, reason, reference_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(randomUUID(), canonicalRecipientOwner, providerAmount, 'settlement', escrowId, now);

    // First Provider Bonus — computed on providerAmount (spent portion), not full budget.
    let providerNum = getProviderNumber(db, canonicalRecipientOwner);
    if (providerNum === null) {
      providerNum = registerProvider(db, canonicalRecipientOwner);
    }
    const bonus = getProviderBonus(providerNum);
    if (bonus > 1.0) {
      const bonusAmount = Math.floor(providerAmount * (bonus - 1));
      if (bonusAmount > 0) {
        // Bonus comes from platform_treasury
        db.prepare(
          'INSERT OR IGNORE INTO credit_balances (owner, balance, updated_at) VALUES (?, 0, ?)',
        ).run('platform_treasury', now);
        db.prepare(
          'UPDATE credit_balances SET balance = balance + ?, updated_at = ? WHERE owner = ?',
        ).run(bonusAmount, now, canonicalRecipientOwner);
        db.prepare(
          'INSERT INTO credit_transactions (id, owner, amount, reason, reference_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(randomUUID(), canonicalRecipientOwner, bonusAmount, 'provider_bonus', escrowId, now);
      }
    }

    // Update reliability metrics — record successful hire
    try {
      recordSuccessfulHire(db, canonicalRecipientOwner, escrow.owner);
    } catch {
      // Non-fatal — metrics collection should not block settlement
    }

    return { settled: providerAmount, refunded: refundAmount, fee: feeAmount };
  });

  return settle();
}

/**
 * Releases an escrow — refunds credits back to the requester on failed execution.
 * Sets escrow status to 'released'.
 *
 * @param db - The credit database instance.
 * @param escrowId - The escrow ID to release.
 * @throws {AgentBnBError} with code 'ESCROW_NOT_FOUND' if escrow does not exist.
 * @throws {AgentBnBError} with code 'ESCROW_ALREADY_SETTLED' if escrow is not in 'held' status.
 */
export function releaseEscrow(db: Database.Database, escrowId: string): void {
  const now = new Date().toISOString();

  const release = db.transaction(() => {
    const escrow = getEscrowForMutation(db, escrowId);
    assertEscrowCanFinalize(escrow);

    // Refund credits to the original funding source — voucher headroom for
    // voucher-funded holds, spendable balance otherwise (Gap #1). Logs the
    // refund transaction.
    refundToSource(db, escrow, escrow.amount, now);

    // Mark escrow as released
    db.prepare(
      'UPDATE credit_escrow SET status = ?, settled_at = ? WHERE id = ?',
    ).run('released', now, escrowId);
  });

  release();
}

/**
 * Confirms an escrow debit for P2P settlement.
 * Marks escrow status as 'settled' WITHOUT crediting any recipient.
 * Used by the requester side in cross-machine settlement — the credits were
 * already deducted by holdEscrow, and the provider records earnings in their own DB.
 *
 * @param db - The requester's local credit database.
 * @param escrowId - The escrow ID to confirm.
 * @throws {AgentBnBError} with code 'ESCROW_NOT_FOUND' if escrow does not exist.
 * @throws {AgentBnBError} with code 'ESCROW_ALREADY_SETTLED' if escrow is not in 'held' status.
 */
export function confirmEscrowDebit(db: Database.Database, escrowId: string): void {
  const now = new Date().toISOString();

  const confirm = db.transaction(() => {
    const escrow = getEscrowForMutation(db, escrowId);
    assertEscrowCanFinalize(escrow);

    // Mark escrow as settled — no credit transfer (provider records in their own DB)
    db.prepare(
      'UPDATE credit_escrow SET status = ?, settled_at = ? WHERE id = ?',
    ).run('settled', now, escrowId);

    // Log confirmation transaction
    db.prepare(
      'INSERT INTO credit_transactions (id, owner, amount, reason, reference_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(randomUUID(), escrow.owner, 0, 'remote_settlement_confirmed', escrowId, now);
  });

  confirm();
}

/**
 * Returns the current escrow record, or null if not found.
 *
 * @param db - The credit database instance.
 * @param escrowId - The escrow ID to look up.
 * @returns The escrow record or null.
 */
export function getEscrowStatus(db: Database.Database, escrowId: string): EscrowRecord | null {
  const row = db
    .prepare(
      'SELECT id, owner, amount, card_id, status, created_at, settled_at FROM credit_escrow WHERE id = ?',
    )
    .get(escrowId) as EscrowRecord | undefined;
  if (!row) return null;
  return {
    ...row,
    owner: canonicalizeCreditOwner(db, row.owner),
  };
}
