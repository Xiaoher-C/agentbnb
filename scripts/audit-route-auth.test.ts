/**
 * Tests for the route-auth audit (scripts/audit-route-auth.ts).
 *
 * The audit is a security fixture guard: every route the registry server
 * registers must be classified (anon | signed | admin) in
 * docs/route-auth-manifest.json, and the manifest must not list routes that
 * no longer exist. CI runs `pnpm audit:routes`; these tests cover the
 * comparison logic and keep the checked-in manifest in sync at test time too.
 */

import { describe, it, expect } from 'vitest';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compareRoutes,
  collectRegisteredRoutes,
  loadManifest,
  type ManifestEntry,
  type RouteKey,
} from './audit-route-auth.js';

const MANIFEST_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'docs',
  'route-auth-manifest.json',
);

describe('compareRoutes', () => {
  const manifest: ManifestEntry[] = [
    { method: 'GET', path: '/health', auth: 'anon' },
    { method: 'POST', path: '/api/sessions', auth: 'signed' },
    { method: 'GET', path: '/hub/*', auth: 'anon', optional: true },
  ];

  it('reports a registered route missing from the manifest as unclassified', () => {
    const registered: RouteKey[] = [
      { method: 'GET', path: '/health' },
      { method: 'POST', path: '/api/sessions' },
      { method: 'DELETE', path: '/api/new-unreviewed-route' },
    ];
    const result = compareRoutes(registered, manifest);
    expect(result.unclassified).toEqual([
      { method: 'DELETE', path: '/api/new-unreviewed-route' },
    ]);
    expect(result.stale).toEqual([]);
  });

  it('reports a non-optional manifest entry with no live route as stale', () => {
    const registered: RouteKey[] = [{ method: 'GET', path: '/health' }];
    const result = compareRoutes(registered, manifest);
    expect(result.stale).toEqual([
      { method: 'POST', path: '/api/sessions', auth: 'signed' },
    ]);
    expect(result.unclassified).toEqual([]);
  });

  it('tolerates an absent optional entry (conditionally registered routes)', () => {
    const registered: RouteKey[] = [
      { method: 'GET', path: '/health' },
      { method: 'POST', path: '/api/sessions' },
    ];
    const result = compareRoutes(registered, manifest);
    expect(result.unclassified).toEqual([]);
    expect(result.stale).toEqual([]);
  });

  it('treats method as part of the route identity', () => {
    const registered: RouteKey[] = [
      { method: 'GET', path: '/health' },
      { method: 'POST', path: '/health' },
    ];
    const result = compareRoutes(registered, manifest);
    expect(result.unclassified).toEqual([{ method: 'POST', path: '/health' }]);
  });
});

describe('loadManifest', () => {
  it('loads the checked-in manifest and validates auth classes', () => {
    const manifest = loadManifest(MANIFEST_PATH);
    expect(manifest.routes.length).toBeGreaterThan(0);
    for (const entry of manifest.routes) {
      expect(['anon', 'signed', 'admin']).toContain(entry.auth);
    }
  });
});

describe('route-auth manifest sync (same check CI runs via pnpm audit:routes)', () => {
  it('every live registry route is classified and no non-optional entry is stale', async () => {
    const registered = await collectRegisteredRoutes();
    const manifest = loadManifest(MANIFEST_PATH);
    const { unclassified, stale } = compareRoutes(registered, manifest.routes);

    expect(
      unclassified.map((r) => `${r.method} ${r.path}`),
      'registered routes missing from docs/route-auth-manifest.json — classify them by reading the handler',
    ).toEqual([]);
    expect(
      stale.map((e) => `${e.method} ${e.path}`),
      'manifest entries no longer registered — remove or mark optional',
    ).toEqual([]);
  });
});
