/**
 * Renter credit on-ramp (Track B) — end-to-end integration.
 *
 * Proves a brand-new Hub visitor becomes fundable WITHOUT human ops:
 *   1. `POST /api/agents/register` funds the new identity with the standard
 *      bootstrap grant (reusing existing economics — balance + demand voucher).
 *   2. The funded renter can create a rental session end-to-end (escrow holds,
 *      session activates) — the funnel no longer dead-ends before money.
 *   3. The grant is idempotent per Ed25519 public key (re-registering / a second
 *      grant for the same key mints nothing).
 *   4. An unfunded renter (no grant) still gets a 402 with the documented shape.
 *
 * Drives the REAL register flow (challenge → sign → register) over the full
 * `createRegistryServer` wiring so the on-ramp is tested against the same code
 * the Hub browser hits.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { createRegistryServer } from './server.js';
import { openDatabase } from './store.js';
import { openCreditDb, getBalance } from '../credit/ledger.js';
import { generateKeyPair, signEscrowReceipt } from '../credit/signing.js';
import { signRequest } from './identity-auth.js';
// The credit ledger keys rentals by the BARE 16-hex agentId (what
// `tryVerifyIdentity` returns), so balance lookups must use this form — NOT the
// Hub `agent-<hex>` form returned in the register response body.
import { deriveAgentId } from '../identity/identity.js';
import { DEFAULT_BOOTSTRAP_GRANT } from '../credit/bootstrap-grant.js';

interface RegisteredRenter {
  keys: ReturnType<typeof generateKeyPair>;
  publicKeyHex: string;
  agentId: string;
  email: string;
}

describe('renter credit on-ramp — register funds a fresh identity (Track B)', () => {
  let registryDb: Database.Database;
  let creditDb: Database.Database;
  let server: FastifyInstance;

  beforeEach(async () => {
    registryDb = openDatabase(':memory:');
    creditDb = openCreditDb(':memory:');
    const { server: s } = createRegistryServer({ registryDb, creditDb, silent: true });
    server = s;
    await server.ready();
  });

  afterEach(async () => {
    await server.close();
    registryDb.close();
    creditDb.close();
  });

  /** Drives the real register flow and returns the registered identity. */
  async function registerRenter(email: string): Promise<{
    renter: RegisteredRenter;
    body: Record<string, unknown>;
    res: Awaited<ReturnType<FastifyInstance['inject']>>;
  }> {
    const keys = generateKeyPair();
    const publicKeyHex = keys.publicKey.toString('hex');

    // 1. Challenge
    const challengeRes = await server.inject({ method: 'GET', url: '/api/agents/challenge' });
    expect(challengeRes.statusCode).toBe(200);
    const { challenge } = challengeRes.json() as { challenge: string };

    // 2. Sign the challenge (matches HubAuthForm: signPayload over { challenge }).
    const signature = signEscrowReceipt({ challenge }, keys.privateKey);

    // 3. Register
    const payload = {
      email,
      public_key: publicKeyHex,
      encrypted_private_key: 'ZmFrZS1lbmNyeXB0ZWQta2V5', // opaque blob; server stores verbatim
      kdf_salt: 'ZmFrZS1zYWx0',
      display_name: email.split('@')[0],
      challenge,
      signature,
    };
    const res = await server.inject({
      method: 'POST',
      url: '/api/agents/register',
      headers: { 'Content-Type': 'application/json' },
      payload,
    });
    const agentId = deriveAgentId(publicKeyHex);
    return {
      renter: { keys, publicKeyHex, agentId, email },
      body: payload,
      res,
    };
  }

  it('grants the standard bootstrap credits to a freshly registered identity', async () => {
    // Act
    const { renter, res } = await registerRenter('alice@example.com');

    // Assert — registration succeeds and reports the grant
    expect(res.statusCode).toBe(201);
    const json = res.json() as { agent_id: string; credits_granted: number };
    expect(json.credits_granted).toBe(DEFAULT_BOOTSTRAP_GRANT);

    // The credit ledger is funded under the canonical agentId.
    expect(getBalance(creditDb, renter.agentId)).toBe(DEFAULT_BOOTSTRAP_GRANT);
  });

  it('lets the funded renter create a rental session end-to-end (no human ops)', async () => {
    // Arrange — register an owner (to be the rented agent) and a renter, both funded
    const { renter } = await registerRenter('renter@example.com');
    const { renter: ownerIdentity } = await registerRenter('owner@example.com');

    const body = {
      owner_did: ownerIdentity.agentId,
      agent_id: ownerIdentity.agentId,
      duration_min: 60,
      budget_credits: 40, // within the 50-credit grant
      session_mode: true,
    };
    const headers = signRequest(
      'POST',
      '/api/sessions',
      body,
      renter.keys.privateKey,
      renter.publicKeyHex,
    );

    // Act
    const res = await server.inject({
      method: 'POST',
      url: '/api/sessions',
      headers: { ...headers, 'Content-Type': 'application/json' },
      payload: body,
    });

    // Assert — the funnel reaches a live, escrow-backed session
    expect(res.statusCode).toBe(201);
    const json = res.json() as { session_id: string; status: string };
    expect(json.status).toBe('active');
  });

  it('is idempotent — a second grant for the same pubkey is refused', async () => {
    // Arrange — register once (funds the key)
    const { renter } = await registerRenter('repeat@example.com');
    expect(getBalance(creditDb, renter.agentId)).toBe(DEFAULT_BOOTSTRAP_GRANT);

    // Act — re-claim the grant explicitly with the SAME key via the grant route
    const grantBody = { owner: renter.agentId };
    const grantHeaders = signRequest(
      'POST',
      '/api/credits/grant',
      grantBody,
      renter.keys.privateKey,
      renter.publicKeyHex,
    );
    const grantRes = await server.inject({
      method: 'POST',
      url: '/api/credits/grant',
      headers: { ...grantHeaders, 'Content-Type': 'application/json' },
      payload: grantBody,
    });

    // Assert — no double-mint; balance unchanged
    expect(grantRes.statusCode).toBe(200);
    const grantJson = grantRes.json() as { granted: number; reason?: string };
    expect(grantJson.granted).toBe(0);
    expect(grantJson.reason).toBe('already_granted');
    expect(getBalance(creditDb, renter.agentId)).toBe(DEFAULT_BOOTSTRAP_GRANT);
  });

  it('returns 402 with the documented message when a renter is unfunded', async () => {
    // Arrange — an owner to rent, and a renter whose grant we drain so it cannot
    // cover the budget (simulates a renter who has already spent their on-ramp).
    const { renter } = await registerRenter('broke@example.com');
    const { renter: ownerIdentity } = await registerRenter('owner2@example.com');

    // Drain the renter's balance AND voucher so neither can fund the budget.
    creditDb
      .prepare('UPDATE credit_balances SET balance = 0 WHERE owner = ?')
      .run(renter.agentId);
    creditDb
      .prepare('UPDATE demand_vouchers SET remaining = 0 WHERE owner = ?')
      .run(renter.agentId);

    const body = {
      owner_did: ownerIdentity.agentId,
      agent_id: ownerIdentity.agentId,
      duration_min: 60,
      budget_credits: 40,
      session_mode: true,
    };
    const headers = signRequest(
      'POST',
      '/api/sessions',
      body,
      renter.keys.privateKey,
      renter.publicKeyHex,
    );

    // Act
    const res = await server.inject({
      method: 'POST',
      url: '/api/sessions',
      headers: { ...headers, 'Content-Type': 'application/json' },
      payload: body,
    });

    // Assert — 402 with the exact error shape the Hub modal handles
    expect(res.statusCode).toBe(402);
    const json = res.json() as { error: string };
    expect(json.error).toBe('Insufficient credits to fund session budget');
  });
});
