import type Database from 'better-sqlite3';
import { bootstrapAgent, migrateOwner } from './ledger.js';

/**
 * The standard one-time bootstrap grant size, in credits.
 *
 * This is the same 50-credit figure the `POST /api/credits/grant` route has
 * always used and that `src/hub-agent/routes.ts` bootstraps managed agents
 * with. It is centralised here so the renter on-ramp (`POST /api/agents/register`)
 * and the explicit grant route fund identities with an identical, single
 * source-of-truth amount rather than two drifting literals.
 */
export const DEFAULT_BOOTSTRAP_GRANT = 50;

/**
 * Outcome of a {@link grantBootstrapOnce} call.
 *
 * `granted` is the number of credits actually added to the owner's balance:
 *   - the grant amount on a first-ever grant for this public key,
 *   - `0` when the key was already granted (idempotent no-op) or when the
 *     existing grant was migrated to a renamed owner.
 */
export interface BootstrapGrantResult {
  /** Credits added to the owner's balance on this call (0 when deduped). */
  granted: number;
  /**
   * Why nothing was granted, when `granted === 0`:
   *   - `'already_granted'` — this public key claimed its grant before;
   *   - `'renamed'` — the key was granted under a different owner string, and
   *     the existing credits were migrated to the new owner instead;
   *   - `undefined` — a fresh grant was issued (`granted > 0`).
   */
  reason?: 'already_granted' | 'renamed';
  /** Previous owner string, only set when `reason === 'renamed'`. */
  from?: string;
  /** New owner string, only set when `reason === 'renamed'`. */
  to?: string;
}

/**
 * Ensures the `credit_grants` deduplication table exists.
 *
 * Keyed by Ed25519 public key so each identity can claim the initial grant
 * exactly once regardless of the owner string it presents. Mirrors the schema
 * created inline by `creditRoutesPlugin` — idempotent, safe to call repeatedly,
 * and safe to call before the route plugin has run (registration can fund a
 * brand-new identity at signup time).
 *
 * @param creditDb - The credit database instance.
 */
export function ensureCreditGrantsTable(creditDb: Database.Database): void {
  creditDb.exec(`
    CREATE TABLE IF NOT EXISTS credit_grants (
      public_key TEXT PRIMARY KEY,
      granted_at TEXT NOT NULL,
      owner TEXT
    )
  `);
  // Add owner column if missing (migration for older tables).
  try {
    creditDb.exec('ALTER TABLE credit_grants ADD COLUMN owner TEXT');
  } catch {
    // Column already exists — ignore.
  }
}

/**
 * Grants the one-time bootstrap credit allotment to an identity, deduplicated
 * by Ed25519 public key.
 *
 * This is the single honest on-ramp primitive shared by the explicit grant
 * route (`POST /api/credits/grant`) and the renter signup hook
 * (`POST /api/agents/register`). It reuses the existing bootstrap economics —
 * {@link bootstrapAgent} (which itself issues the demand voucher and is
 * idempotent on the balance row) — and the existing `credit_grants` pubkey
 * dedup table. It invents no new economy.
 *
 * Idempotency / Sybil resistance:
 *   - One grant per Ed25519 public key. A second call with the same key is a
 *     no-op returning `{ granted: 0, reason: 'already_granted' }`.
 *   - If the same key reappears under a different owner string, the prior
 *     grant's credits are migrated to the new owner (no new credits minted),
 *     returning `{ granted: 0, reason: 'renamed' }`.
 *   - Callers remain responsible for per-IP rate limiting at the HTTP edge
 *     (the register and grant routes already apply Fastify rate limits).
 *
 * The dedup read + grant + ledger write run inside one SQLite transaction so a
 * concurrent double-submit for the same key cannot double-fund.
 *
 * @param creditDb - The credit database instance.
 * @param publicKey - The registrant's Ed25519 public key (hex). The dedup key.
 * @param owner - The credit-ledger owner identifier to fund (canonical agentId).
 * @param amount - Credits to grant on a first grant. Defaults to
 *   {@link DEFAULT_BOOTSTRAP_GRANT}.
 * @returns A {@link BootstrapGrantResult} describing what happened.
 */
export function grantBootstrapOnce(
  creditDb: Database.Database,
  publicKey: string,
  owner: string,
  amount: number = DEFAULT_BOOTSTRAP_GRANT,
): BootstrapGrantResult {
  ensureCreditGrantsTable(creditDb);

  const trimmedOwner = owner.trim();
  const now = new Date().toISOString();

  // Serialize the dedup check and the grant so two concurrent first-time
  // submits for the same public key cannot both pass the existence check.
  const run = creditDb.transaction((): BootstrapGrantResult => {
    const existing = creditDb
      .prepare('SELECT public_key, owner FROM credit_grants WHERE public_key = ?')
      .get(publicKey) as { public_key: string; owner: string | null } | undefined;

    if (existing) {
      // Same key, new owner string → migrate the prior credits, mint nothing.
      if (existing.owner && existing.owner !== trimmedOwner) {
        migrateOwner(creditDb, existing.owner, trimmedOwner);
        creditDb
          .prepare('UPDATE credit_grants SET owner = ? WHERE public_key = ?')
          .run(trimmedOwner, publicKey);
        return { granted: 0, reason: 'renamed', from: existing.owner, to: trimmedOwner };
      }
      return { granted: 0, reason: 'already_granted' };
    }

    bootstrapAgent(creditDb, trimmedOwner, amount);
    creditDb
      .prepare('INSERT INTO credit_grants (public_key, granted_at, owner) VALUES (?, ?, ?)')
      .run(publicKey, now, trimmedOwner);

    return { granted: amount };
  });

  return run();
}
