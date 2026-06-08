/**
 * Receipt claim-builder tests.
 *
 * The single highest-risk correctness dependency of the Verified Outcome Receipt
 * is that the Hub-built `claim` is byte-identical (after canonicalization) to the
 * claim the server independently rebuilds in
 * `src/registry/session-routes.ts:buildReceiptClaim`. The server verifies the
 * renter's signature over its OWN reconstruction, so any drift in field set,
 * field name, value, or money derivation silently breaks verification.
 *
 * These tests lock:
 *   1. the exact field set + names + values (golden object),
 *   2. the money derivation (network fee on the spent portion, settled = spent -
 *      fee, refunded straight from the summary),
 *   3. the owner-id resolution from the participant list,
 *   4. canonicalJson parity — the same string the server's canonicalizer would
 *      produce for the golden claim (sorted keys, no whitespace).
 */
import { describe, it, expect } from 'vitest';
import {
  buildReceiptClaim,
  NETWORK_FEE_RATE,
  type ReceiptClaim,
  type ReceiptOutcomeSource,
  type ReceiptClaimContext,
} from './receipt.js';
import { canonicalJson } from './crypto.js';

const outcome: ReceiptOutcomeSource = {
  summary: {
    tasks_done: 2,
    credit_used: 40, // == spent (the /end handler sets credit_used = settled + fee)
    credit_refunded: 60,
    duration_seconds: 1234,
  },
  participants: [
    { did: 'aaaaaaaaaaaaaaaa', role: 'renter_human' },
    { did: 'bbbbbbbbbbbbbbbb', role: 'rented_agent' },
  ],
  share_token: 'tok_abc123',
};

const ctx: ReceiptClaimContext = {
  sessionId: 'sess_1',
  renterAgentId: 'aaaaaaaaaaaaaaaa',
  escrowId: 'esc_1',
  endedAt: '2026-06-07T10:00:00.000Z',
};

describe('buildReceiptClaim — claim shape (golden)', () => {
  it('produces exactly the server claim field set and values', () => {
    const claim = buildReceiptClaim(outcome, ctx);

    // spent = 40; fee = floor(40 * 0.05) = 2; settled = 40 - 2 = 38; refunded = 60.
    const golden: ReceiptClaim = {
      session_id: 'sess_1',
      share_token: 'tok_abc123',
      renter_agent_id: 'aaaaaaaaaaaaaaaa',
      owner_agent_id: 'bbbbbbbbbbbbbbbb',
      escrow_id: 'esc_1',
      credit_settled: 38,
      credit_refunded: 60,
      network_fee: 2,
      tasks_done: 2,
      duration_seconds: 1234,
      ended_at: '2026-06-07T10:00:00.000Z',
    };

    expect(claim).toEqual(golden);
    // Exact key set — guards against an extra/renamed field drifting from server.
    expect(Object.keys(claim).sort()).toEqual([
      'credit_refunded',
      'credit_settled',
      'duration_seconds',
      'ended_at',
      'escrow_id',
      'network_fee',
      'owner_agent_id',
      'renter_agent_id',
      'session_id',
      'share_token',
      'tasks_done',
    ]);
  });

  it('canonicalizes to the exact sorted-key string the server signs over', () => {
    const claim = buildReceiptClaim(outcome, ctx);
    // Hand-computed canonical form: keys sorted alphabetically, no whitespace.
    // MUST match `canonicalJsonForTest` (src/credit/signing.ts) for the same claim.
    const expected =
      '{"credit_refunded":60,' +
      '"credit_settled":38,' +
      '"duration_seconds":1234,' +
      '"ended_at":"2026-06-07T10:00:00.000Z",' +
      '"escrow_id":"esc_1",' +
      '"network_fee":2,' +
      '"owner_agent_id":"bbbbbbbbbbbbbbbb",' +
      '"renter_agent_id":"aaaaaaaaaaaaaaaa",' +
      '"session_id":"sess_1",' +
      '"share_token":"tok_abc123",' +
      '"tasks_done":2}';
    expect(canonicalJson(claim)).toBe(expected);
  });
});

describe('buildReceiptClaim — money derivation', () => {
  it('charges the network fee on the spent portion only', () => {
    const claim = buildReceiptClaim(
      { ...outcome, summary: { ...outcome.summary, credit_used: 100, credit_refunded: 0 } },
      ctx,
    );
    expect(claim.network_fee).toBe(Math.floor(100 * NETWORK_FEE_RATE)); // 5
    expect(claim.credit_settled).toBe(100 - 5); // 95
    expect(claim.credit_settled + claim.network_fee).toBe(100); // == spent
  });

  it('floors the network fee (no fractional credits)', () => {
    const claim = buildReceiptClaim(
      { ...outcome, summary: { ...outcome.summary, credit_used: 7, credit_refunded: 0 } },
      ctx,
    );
    // floor(7 * 0.05) = floor(0.35) = 0 → all 7 settles to provider.
    expect(claim.network_fee).toBe(0);
    expect(claim.credit_settled).toBe(7);
  });

  it('handles a zero-spend session (full refund, nothing settled)', () => {
    const claim = buildReceiptClaim(
      { ...outcome, summary: { ...outcome.summary, credit_used: 0, credit_refunded: 100 } },
      ctx,
    );
    expect(claim.network_fee).toBe(0);
    expect(claim.credit_settled).toBe(0);
    expect(claim.credit_refunded).toBe(100);
  });

  it('takes credit_refunded straight from the summary, not arithmetic', () => {
    const claim = buildReceiptClaim(
      { ...outcome, summary: { ...outcome.summary, credit_used: 40, credit_refunded: 55 } },
      ctx,
    );
    expect(claim.credit_refunded).toBe(55);
  });
});

describe('buildReceiptClaim — owner resolution', () => {
  it('resolves owner_agent_id from the rented_agent participant', () => {
    const claim = buildReceiptClaim(outcome, ctx);
    expect(claim.owner_agent_id).toBe('bbbbbbbbbbbbbbbb');
  });

  it('falls back to empty string when no rented_agent participant exists', () => {
    const claim = buildReceiptClaim(
      { ...outcome, participants: [{ did: 'aaaaaaaaaaaaaaaa', role: 'renter_human' }] },
      ctx,
    );
    expect(claim.owner_agent_id).toBe('');
  });
});
