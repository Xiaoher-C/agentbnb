/**
 * Regression guard: per-IP rate limiting must key on the REAL client IP when
 * the registry runs behind a reverse proxy (production deploys sit behind the
 * Fly.io edge, which connects from its own address and forwards the client in
 * `X-Forwarded-For`).
 *
 * Without `trustProxy: true` on the Fastify factory, `request.ip` is the
 * proxy's socket address for EVERY request, so all per-IP rate-limit buckets
 * (`@fastify/rate-limit` global + per-route configs) collapse into one shared
 * bucket — one abusive client exhausts the limit for everyone, and the limits
 * stop being per-client at all.
 *
 * Uses the real `createRegistryServer` factory and the lowest-limit route
 * (POST /api/identity/register — 5/min, identity-routes.ts) so the bucket
 * boundary is provable in a handful of injected requests. The limiter runs in
 * the onRequest phase, so non-2xx handler outcomes still count.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
import { createRegistryServer } from './server.js';
import { openDatabase } from './store.js';

const LIMITED_ROUTE = { method: 'POST' as const, url: '/api/identity/register' };
const ROUTE_LIMIT = 5; // per minute — see identity-routes.ts

describe('registry server — trustProxy rate-limit keying', () => {
  let db: Database.Database;
  let server: FastifyInstance;

  beforeEach(async () => {
    db = openDatabase(':memory:');
    ({ server } = createRegistryServer({ registryDb: db, silent: true }));
    await server.ready();
  });

  afterEach(async () => {
    await server.close();
    db.close();
  });

  it('keys rate-limit buckets by X-Forwarded-For client IP, not the proxy socket', async () => {
    // Same proxy socket (light-my-request default remoteAddress 127.0.0.1),
    // two distinct forwarded client IPs — the Fly.io production shape.
    for (let i = 0; i < ROUTE_LIMIT; i++) {
      const res = await server.inject({
        ...LIMITED_ROUTE,
        headers: { 'x-forwarded-for': '198.51.100.1' },
        payload: { github_login: 'client-a' },
      });
      expect(res.statusCode, `client A request ${i + 1} must not be limited yet`).not.toBe(429);
    }

    // Client A exhausted its bucket.
    const limitedA = await server.inject({
      ...LIMITED_ROUTE,
      headers: { 'x-forwarded-for': '198.51.100.1' },
      payload: { github_login: 'client-a' },
    });
    expect(limitedA.statusCode).toBe(429);

    // Client B (different forwarded IP, same proxy socket) must have its OWN
    // bucket — without trustProxy both clients share one and this 429s.
    const freshB = await server.inject({
      ...LIMITED_ROUTE,
      headers: { 'x-forwarded-for': '198.51.100.2' },
      payload: { github_login: 'client-b' },
    });
    expect(freshB.statusCode).not.toBe(429);
  });

  it('keys direct connections (no X-Forwarded-For) by socket address, unchanged', async () => {
    for (let i = 0; i < ROUTE_LIMIT; i++) {
      const res = await server.inject({
        ...LIMITED_ROUTE,
        remoteAddress: '203.0.113.10',
        payload: { github_login: 'direct-a' },
      });
      expect(res.statusCode, `direct request ${i + 1} must not be limited yet`).not.toBe(429);
    }

    const limited = await server.inject({
      ...LIMITED_ROUTE,
      remoteAddress: '203.0.113.10',
      payload: { github_login: 'direct-a' },
    });
    expect(limited.statusCode).toBe(429);

    // A different direct client keeps its own bucket.
    const other = await server.inject({
      ...LIMITED_ROUTE,
      remoteAddress: '203.0.113.11',
      payload: { github_login: 'direct-b' },
    });
    expect(other.statusCode).not.toBe(429);
  });
});
