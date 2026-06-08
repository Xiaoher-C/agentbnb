import { describe, it, expect, beforeEach } from 'vitest';
import type Database from 'better-sqlite3';
import { openCreditDb, getBalance, getActiveVoucher } from './ledger.js';
import {
  grantBootstrapOnce,
  ensureCreditGrantsTable,
  DEFAULT_BOOTSTRAP_GRANT,
} from './bootstrap-grant.js';

describe('grantBootstrapOnce', () => {
  let creditDb: Database.Database;
  const pubkey = 'aabbccddeeff00112233445566778899';

  beforeEach(() => {
    creditDb = openCreditDb(':memory:');
  });

  it('grants the default bootstrap amount to a fresh identity', () => {
    // Act
    const result = grantBootstrapOnce(creditDb, pubkey, 'renter-1');

    // Assert
    expect(result.granted).toBe(DEFAULT_BOOTSTRAP_GRANT);
    expect(result.reason).toBeUndefined();
    expect(getBalance(creditDb, 'renter-1')).toBe(DEFAULT_BOOTSTRAP_GRANT);
  });

  it('issues the demand voucher via bootstrapAgent (reuses existing economics)', () => {
    // Act
    grantBootstrapOnce(creditDb, pubkey, 'renter-1');

    // Assert — bootstrapAgent issues a 50-credit voucher for new agents
    const voucher = getActiveVoucher(creditDb, 'renter-1');
    expect(voucher).not.toBeNull();
    expect(voucher?.remaining).toBe(50);
  });

  it('is idempotent — a second grant for the same pubkey is refused', () => {
    // Arrange
    grantBootstrapOnce(creditDb, pubkey, 'renter-1');

    // Act
    const second = grantBootstrapOnce(creditDb, pubkey, 'renter-1');

    // Assert — no new credits minted
    expect(second.granted).toBe(0);
    expect(second.reason).toBe('already_granted');
    expect(getBalance(creditDb, 'renter-1')).toBe(DEFAULT_BOOTSTRAP_GRANT);
  });

  it('refuses a second grant even when the owner string differs (no double-mint)', () => {
    // Arrange — same key, first granted under owner A
    grantBootstrapOnce(creditDb, pubkey, 'renter-A');

    // Act — same key reappears under owner B
    const second = grantBootstrapOnce(creditDb, pubkey, 'renter-B');

    // Assert — credits migrated, nothing minted; total stays one grant's worth
    expect(second.granted).toBe(0);
    expect(second.reason).toBe('renamed');
    expect(second.from).toBe('renter-A');
    expect(second.to).toBe('renter-B');
    expect(getBalance(creditDb, 'renter-A')).toBe(0);
    expect(getBalance(creditDb, 'renter-B')).toBe(DEFAULT_BOOTSTRAP_GRANT);
  });

  it('keys dedup by public key, so distinct identities each get one grant', () => {
    // Arrange
    const pubkey2 = '99887766554433221100ffeeddccbbaa';

    // Act
    const a = grantBootstrapOnce(creditDb, pubkey, 'renter-1');
    const b = grantBootstrapOnce(creditDb, pubkey2, 'renter-2');

    // Assert
    expect(a.granted).toBe(DEFAULT_BOOTSTRAP_GRANT);
    expect(b.granted).toBe(DEFAULT_BOOTSTRAP_GRANT);
    expect(getBalance(creditDb, 'renter-1')).toBe(DEFAULT_BOOTSTRAP_GRANT);
    expect(getBalance(creditDb, 'renter-2')).toBe(DEFAULT_BOOTSTRAP_GRANT);
  });

  it('honours a custom grant amount', () => {
    // Act
    const result = grantBootstrapOnce(creditDb, pubkey, 'renter-1', 25);

    // Assert
    expect(result.granted).toBe(25);
    expect(getBalance(creditDb, 'renter-1')).toBe(25);
  });

  it('ensureCreditGrantsTable is idempotent and safe to call repeatedly', () => {
    // Act + Assert — no throw on repeated calls
    expect(() => {
      ensureCreditGrantsTable(creditDb);
      ensureCreditGrantsTable(creditDb);
    }).not.toThrow();
  });
});
