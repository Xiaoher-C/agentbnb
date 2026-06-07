import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type Database from 'better-sqlite3';
import { openCreditDb, bootstrapAgent, getBalance } from './ledger.js';
import {
  holdEscrow,
  getEscrowStatus,
  settleEscrow,
  settleEscrowPartial,
  NETWORK_FEE_RATE,
} from './escrow.js';

/**
 * Tests for the `settleEscrowPartial` primitive (Issue #93 money-path fix).
 *
 * Invariants under test:
 * - provider is paid only the SPENT portion (net of network fee)
 * - renter is refunded the unspent remainder
 * - the network fee is taken from the spent portion only
 * - zero spend behaves like a full release (refund), no fee, no provider credit
 * - full spend is equivalent to {@link settleEscrow}
 * - double-settle is rejected
 */
describe('settleEscrowPartial', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = openCreditDb(':memory:');
    bootstrapAgent(db, 'requester-1', 100);
    bootstrapAgent(db, 'provider-1', 0);
    // Deactivate vouchers so balance is used directly.
    db.prepare('UPDATE demand_vouchers SET is_active = 0').run();
  });

  afterEach(() => {
    db.close();
  });

  it('settles the spent portion to provider and refunds the remainder to renter', () => {
    const escrowId = holdEscrow(db, 'requester-1', 20, 'card-1');
    expect(getBalance(db, 'requester-1')).toBe(80); // 100 - 20 held

    const result = settleEscrowPartial(db, escrowId, 'provider-1', 6);

    // Fee on spent: floor(6 * 0.05) = 0 → providerAmount = 6.
    // First-provider bonus (2.0x): 6 + 6 = 12.
    expect(result.fee).toBe(0);
    expect(result.settled).toBe(6);
    expect(result.refunded).toBe(14);
    expect(getBalance(db, 'provider-1')).toBe(12);

    // Renter refunded the remainder: 80 (after hold) + 14 = 94.
    expect(getBalance(db, 'requester-1')).toBe(94);

    expect(getEscrowStatus(db, escrowId)?.status).toBe('settled');
  });

  it('applies the network fee on the spent portion only, not the held budget', () => {
    // Spend 100 of a 200 budget so the fee is non-zero and observable.
    bootstrapAgent(db, 'requester-fee', 300);
    db.prepare('UPDATE demand_vouchers SET is_active = 0 WHERE owner = ?').run('requester-fee');
    bootstrapAgent(db, 'provider-fee', 0);

    const escrowId = holdEscrow(db, 'requester-fee', 200, 'card-fee');
    const spent = 100;
    const result = settleEscrowPartial(db, escrowId, 'provider-fee', spent);

    const expectedFee = Math.floor(spent * NETWORK_FEE_RATE); // floor(100 * 0.05) = 5
    expect(result.fee).toBe(expectedFee);
    expect(result.settled).toBe(spent - expectedFee); // 95
    expect(result.refunded).toBe(200 - spent); // 100

    // Fee is on spent (5), NOT on the full held budget (which would be 10).
    expect(getBalance(db, 'platform_treasury')).toBe(expectedFee);

    // provider-fee is not provider #1 here (provider-1 may be unregistered), but the
    // bonus is deterministic per registration order; assert the floor: at least the
    // net providerAmount lands.
    expect(getBalance(db, 'provider-fee')).toBeGreaterThanOrEqual(spent - expectedFee);
  });

  it('refunds the full budget when nothing was spent (release semantics)', () => {
    const escrowId = holdEscrow(db, 'requester-1', 20, 'card-1');
    expect(getBalance(db, 'requester-1')).toBe(80);

    const result = settleEscrowPartial(db, escrowId, 'provider-1', 0);

    expect(result).toEqual({ settled: 0, refunded: 20, fee: 0 });
    expect(getBalance(db, 'requester-1')).toBe(100); // full refund
    expect(getBalance(db, 'provider-1')).toBe(0); // provider untouched
    expect(getEscrowStatus(db, escrowId)?.status).toBe('released');
  });

  it('clamps negative spend to zero (full refund)', () => {
    const escrowId = holdEscrow(db, 'requester-1', 20, 'card-1');

    const result = settleEscrowPartial(db, escrowId, 'provider-1', -5);

    expect(result).toEqual({ settled: 0, refunded: 20, fee: 0 });
    expect(getBalance(db, 'requester-1')).toBe(100);
    expect(getEscrowStatus(db, escrowId)?.status).toBe('released');
  });

  it('is equivalent to settleEscrow when the full budget is spent', () => {
    // Partial settle of the full amount.
    const partialEscrow = holdEscrow(db, 'requester-1', 20, 'card-1');
    const result = settleEscrowPartial(db, partialEscrow, 'provider-1', 20);
    const provider1Balance = getBalance(db, 'provider-1');

    // Full settle via the original primitive on a parallel ledger.
    const db2 = openCreditDb(':memory:');
    bootstrapAgent(db2, 'requester-1', 100);
    bootstrapAgent(db2, 'provider-1', 0);
    db2.prepare('UPDATE demand_vouchers SET is_active = 0').run();
    const fullEscrow = holdEscrow(db2, 'requester-1', 20, 'card-1');
    settleEscrow(db2, fullEscrow, 'provider-1');
    const provider1BalanceFull = getBalance(db2, 'provider-1');
    db2.close();

    // Same provider payout, no refund.
    expect(provider1Balance).toBe(provider1BalanceFull);
    expect(result.refunded).toBe(0);
    expect(getBalance(db, 'requester-1')).toBe(80); // 100 - 20 held, nothing refunded
  });

  it('clamps over-spend to the held amount (cannot pay more than was held)', () => {
    const escrowId = holdEscrow(db, 'requester-1', 20, 'card-1');

    const result = settleEscrowPartial(db, escrowId, 'provider-1', 999);

    // Clamped to budget 20 → identical to full spend.
    expect(result.refunded).toBe(0);
    expect(result.settled + result.fee).toBe(20);
    expect(getBalance(db, 'requester-1')).toBe(80);
  });

  it('rejects a second settle on an already-finalized escrow (double-settle protection)', () => {
    const escrowId = holdEscrow(db, 'requester-1', 20, 'card-1');
    settleEscrowPartial(db, escrowId, 'provider-1', 6);

    expect(() => settleEscrowPartial(db, escrowId, 'provider-1', 6)).toThrow(/already settled/i);
  });

  it('rejects settle on an already-released (zero-spend) escrow', () => {
    const escrowId = holdEscrow(db, 'requester-1', 20, 'card-1');
    settleEscrowPartial(db, escrowId, 'provider-1', 0); // → released

    expect(() => settleEscrowPartial(db, escrowId, 'provider-1', 6)).toThrow(/already/i);
  });

  it('throws ESCROW_NOT_FOUND for an unknown escrow', () => {
    expect(() => settleEscrowPartial(db, 'nonexistent', 'provider-1', 5)).toThrow(/Escrow not found/i);
  });
});
