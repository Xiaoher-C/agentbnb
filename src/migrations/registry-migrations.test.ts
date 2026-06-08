import { describe, it, expect, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import { runPendingMigrations } from './runner.js';
import { registryMigrations } from './registry-migrations.js';

describe('registryMigrations — backfill behavior', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    // Create the base request_log table (matches createRequestLogTable minimal schema)
    db.exec(`
      CREATE TABLE request_log (
        id TEXT PRIMARY KEY,
        card_id TEXT NOT NULL,
        card_name TEXT NOT NULL,
        requester TEXT NOT NULL,
        status TEXT NOT NULL,
        latency_ms INTEGER NOT NULL,
        credits_charged INTEGER NOT NULL,
        created_at TEXT NOT NULL
      )
    `);
  });

  it('applies all column migrations on a fresh table', () => {
    runPendingMigrations(db, registryMigrations);

    const columns = db.prepare('PRAGMA table_info(request_log)').all() as Array<{ name: string }>;
    const names = columns.map((c) => c.name);

    expect(names).toContain('skill_id');
    expect(names).toContain('action_type');
    expect(names).toContain('tier_invoked');
    expect(names).toContain('failure_reason');
    expect(names).toContain('team_id');
    expect(names).toContain('role');
    expect(names).toContain('capability_type');
  });

  it('does not fail when columns already exist (production backfill)', () => {
    // Simulate production DB: columns were added by old try/catch pattern
    // but migration_metadata row is missing
    db.exec('ALTER TABLE request_log ADD COLUMN skill_id TEXT');
    db.exec('ALTER TABLE request_log ADD COLUMN action_type TEXT');
    db.exec('ALTER TABLE request_log ADD COLUMN tier_invoked INTEGER');

    // This should NOT throw "duplicate column name: skill_id"
    expect(() => runPendingMigrations(db, registryMigrations)).not.toThrow();

    // All migrations should be marked as applied
    const applied = db
      .prepare('SELECT key FROM migration_metadata WHERE key LIKE ?')
      .all('request_log_%') as Array<{ key: string }>;
    expect(applied.length).toBe(7);
  });

  it('is idempotent across multiple runs', () => {
    runPendingMigrations(db, registryMigrations);
    expect(() => runPendingMigrations(db, registryMigrations)).not.toThrow();

    // Verify migrations run exactly once (no duplicate columns, no errors)
    const columns = db.prepare('PRAGMA table_info(request_log)').all() as Array<{ name: string }>;
    const skillIdCount = columns.filter((c) => c.name === 'skill_id').length;
    expect(skillIdCount).toBe(1);
  });
});

describe('registryMigrations — rental_sessions receipt_json (Verified Outcome Receipt)', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    // request_log column migrations run as part of the full list; seed the base
    // table so they apply before the rental-session migrations under test.
    db.exec(`
      CREATE TABLE request_log (
        id TEXT PRIMARY KEY,
        card_id TEXT NOT NULL,
        card_name TEXT NOT NULL,
        requester TEXT NOT NULL,
        status TEXT NOT NULL,
        latency_ms INTEGER NOT NULL,
        credits_charged INTEGER NOT NULL,
        created_at TEXT NOT NULL
      )
    `);
  });

  it('adds receipt_json column to rental_sessions on a fresh DB', () => {
    runPendingMigrations(db, registryMigrations);

    const columns = db
      .prepare('PRAGMA table_info(rental_sessions)')
      .all() as Array<{ name: string }>;
    const names = columns.map((c) => c.name);

    expect(names).toContain('receipt_json');
  });

  it('records the receipt_json migration key exactly once', () => {
    runPendingMigrations(db, registryMigrations);

    const applied = db
      .prepare('SELECT key FROM migration_metadata WHERE key = ?')
      .all('rental_sessions_add_receipt_json') as Array<{ key: string }>;
    expect(applied.length).toBe(1);
  });

  it('is idempotent — re-running does not duplicate the column or error', () => {
    runPendingMigrations(db, registryMigrations);
    expect(() => runPendingMigrations(db, registryMigrations)).not.toThrow();

    const columns = db
      .prepare('PRAGMA table_info(rental_sessions)')
      .all() as Array<{ name: string }>;
    const receiptColCount = columns.filter((c) => c.name === 'receipt_json').length;
    expect(receiptColCount).toBe(1);
  });

  it('does not fail when receipt_json already exists (production backfill)', () => {
    // Apply the table-creating migrations first, then simulate a production DB
    // where the column was added out-of-band before the migration metadata row.
    runPendingMigrations(db, registryMigrations);
    db.prepare('DELETE FROM migration_metadata WHERE key = ?').run(
      'rental_sessions_add_receipt_json',
    );

    // Column is already present from the first run; re-running must not throw
    // "duplicate column name: receipt_json".
    expect(() => runPendingMigrations(db, registryMigrations)).not.toThrow();

    const applied = db
      .prepare('SELECT key FROM migration_metadata WHERE key = ?')
      .all('rental_sessions_add_receipt_json') as Array<{ key: string }>;
    expect(applied.length).toBe(1);
  });
});
