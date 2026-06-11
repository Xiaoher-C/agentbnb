/**
 * Per-route rate-limit regression guard for the v10 rental session REST
 * surface (`session-routes.ts`).
 *
 * The registry server registers `@fastify/rate-limit` globally
 * (`src/registry/server.ts`), and security-sensitive routes pin their own
 * per-route `config.rateLimit` (see `credit-routes.ts` / `identity-routes.ts`
 * / `skill-routes.ts` for the established pattern). These tests prove the
 * session routes carry the same protection:
 *
 *   POST /api/sessions                       — 10/min  (session creation)
 *   other mutations (threads/end/rating/...) — 30/min
 *   authenticated reads                      — 120/min
 *   GET /o/:share_token (public, no auth)    — 60/min  (tokens are guessable
 *                                              UUIDs — without a limit the
 *                                              route is enumerable)
 *
 * Limits are enforced per-IP (the repo-wide pattern — the limiter runs in the
 * onRequest phase, BEFORE identity verification, so even unauthenticated
 * probing is throttled). Tests use `fastify.inject` loops against the real
 * production limits within a single 1-minute window — deterministic, no sleeps.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import type Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sessionRoutesPlugin } from './session-routes.js';
import { openDatabase } from './store.js';

interface CollectedRoute {
  method: string;
  url: string;
  rateLimit: { max: number; timeWindow: string } | undefined;
}

/** Expected per-route policy — method + url → max requests per minute. */
const EXPECTED_LIMITS: Record<string, number> = {
  'POST /api/sessions': 10,
  'GET /api/sessions/list': 120,
  'GET /api/sessions/:id': 120,
  'POST /api/sessions/:id/end': 30,
  'GET /api/sessions/:id/outcome': 120,
  'POST /api/sessions/:id/rating': 30,
  'POST /api/sessions/:id/receipt': 30,
  'POST /api/sessions/:id/threads': 30,
  'POST /api/sessions/:id/threads/:tid/complete': 30,
  'GET /api/sessions/:id/messages': 120,
  'POST /api/sessions/:id/files': 30,
  'GET /api/sessions/:id/files/:file_id': 120,
  'GET /o/:share_token': 60,
};

describe('session routes — per-route rate-limit config', () => {
  let tmpDir: string;
  let db: Database.Database;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'agentbnb-rl-'));
    db = openDatabase(join(tmpDir, 'registry.db'));
  });

  afterEach(() => {
    db.close();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('every session route declares the expected per-route rateLimit', async () => {
    const collected: CollectedRoute[] = [];
    const fastify = Fastify({ logger: false });
    fastify.addHook('onRoute', (route) => {
      const methods = Array.isArray(route.method) ? route.method : [route.method];
      const config = route.config as { rateLimit?: { max: number; timeWindow: string } } | undefined;
      for (const method of methods) {
        if (method === 'HEAD' || method === 'OPTIONS') continue;
        collected.push({ method, url: route.url, rateLimit: config?.rateLimit });
      }
    });
    await fastify.register(sessionRoutesPlugin, { registryDb: db });
    await fastify.ready();

    const byKey = new Map(collected.map((r) => [`${r.method} ${r.url}`, r]));
    for (const [key, max] of Object.entries(EXPECTED_LIMITS)) {
      const route = byKey.get(key);
      expect(route, `route ${key} must be registered`).toBeDefined();
      expect(route?.rateLimit, `route ${key} must declare config.rateLimit`).toBeDefined();
      expect(route?.rateLimit?.max, `route ${key} max`).toBe(max);
      expect(route?.rateLimit?.timeWindow, `route ${key} timeWindow`).toBe('1 minute');
    }

    // No session route may slip in without a limit — every collected route
    // must be covered by the policy map above.
    for (const route of collected) {
      const key = `${route.method} ${route.url}`;
      expect(EXPECTED_LIMITS[key], `unexpected unclassified session route: ${key}`).toBeDefined();
    }

    await fastify.close();
  });
});

describe('session routes — rate-limit enforcement (429s)', () => {
  let tmpDir: string;
  let db: Database.Database;
  let fastify: FastifyInstance;

  beforeEach(async () => {
    tmpDir = mkdtempSync(join(tmpdir(), 'agentbnb-rl-'));
    db = openDatabase(join(tmpDir, 'registry.db'));
    fastify = Fastify({ logger: false });
    // Mirror src/registry/server.ts: global limiter registered once; routes
    // override via per-route config. High global ceiling so only the
    // per-route limits are exercised here.
    await fastify.register(rateLimit, { max: 1000, timeWindow: '1 minute' });
    await fastify.register(sessionRoutesPlugin, { registryDb: db });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    db.close();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('GET /o/:share_token returns 429 after 60 requests in a minute', async () => {
    // Unknown token → 404, but every request still counts against the limit
    // (the limiter runs before the handler), which is exactly what blocks
    // share-token enumeration.
    for (let i = 0; i < 60; i++) {
      const res = await fastify.inject({ method: 'GET', url: '/o/no-such-token' });
      expect(res.statusCode, `request ${i + 1} must not be limited yet`).toBe(404);
    }
    const limited = await fastify.inject({ method: 'GET', url: '/o/no-such-token' });
    expect(limited.statusCode).toBe(429);
  });

  it('POST /api/sessions returns 429 after 10 requests in a minute', async () => {
    const payload = {
      owner_did: 'owner-x',
      agent_id: 'agent-x',
      duration_min: 60,
      budget_credits: 10,
    };
    // Unauthenticated → 401, but the limiter counts the attempt: creation
    // probing is throttled even before identity verification.
    for (let i = 0; i < 10; i++) {
      const res = await fastify.inject({ method: 'POST', url: '/api/sessions', payload });
      expect(res.statusCode, `request ${i + 1} must not be limited yet`).toBe(401);
    }
    const limited = await fastify.inject({ method: 'POST', url: '/api/sessions', payload });
    expect(limited.statusCode).toBe(429);
  });
});
