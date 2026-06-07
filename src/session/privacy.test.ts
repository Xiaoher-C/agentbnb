/**
 * ADR-024 Privacy Boundary — integration test for Layer 2 (program invariant).
 *
 * Verifies that when a request is part of a rental session (`session_mode: true`),
 * NO row is persisted to `request_log`. This is the third leg of the three-layer
 * privacy enforcement defined in `docs/adr/024-privacy-boundary.md`:
 *
 *   Layer 1 (architectural) — AgentBnB never sees host agent main memory; per-sessionId
 *                             session histories cleared on session end. Already in place.
 *   Layer 2 (program)       — `session_mode` flag in SDK / gateway / request-log skip path.
 *                             ENFORCED HERE.
 *   Layer 3 (test)          — THIS FILE. CI must not regress.
 *
 * If you find yourself wanting to weaken or skip this test, you are about to
 * violate the rental contract「租用執行能力，不租用 agent 的腦與鑰匙」.
 * Read ADR-024 before changing.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import {
  createRequestLogTable,
  insertRequestLog,
  getRequestLog,
  type RequestLogEntry,
} from '../registry/request-log.js';
import {
  ensureProviderEventsTable,
  getProviderEvents,
} from '../registry/provider-events.js';
import { openCreditDb, bootstrapAgent } from '../credit/ledger.js';
import { SessionManager } from './session-manager.js';
import { SessionOpenMessageSchema, type SessionConfig } from './session-types.js';
import { DEFAULT_SESSION_CONFIG } from './session-types.js';
import { attachSessionHandler } from './session-relay.js';

function makeEntry(overrides: Partial<RequestLogEntry> = {}): RequestLogEntry {
  return {
    id: crypto.randomUUID(),
    card_id: 'test-card',
    card_name: 'Test Card',
    requester: 'renter-did',
    status: 'success',
    latency_ms: 100,
    credits_charged: 5,
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

describe('ADR-024 Privacy Boundary — request_log skip on session_mode', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    createRequestLogTable(db);
  });

  afterEach(() => {
    db.close();
  });

  it('persists log entry when session_mode is absent (legacy capability call)', () => {
    insertRequestLog(db, makeEntry());

    const rows = getRequestLog(db, 100);
    expect(rows).toHaveLength(1);
  });

  it('persists log entry when session_mode is explicitly false', () => {
    insertRequestLog(db, makeEntry(), { sessionMode: false });

    const rows = getRequestLog(db, 100);
    expect(rows).toHaveLength(1);
  });

  it('SKIPS persistence when session_mode is true (rental session)', () => {
    insertRequestLog(db, makeEntry(), { sessionMode: true });

    const rows = getRequestLog(db, 100);
    expect(rows).toHaveLength(0);
  });

  it('SKIPS persistence even when entry would be a successful billable request', () => {
    insertRequestLog(
      db,
      makeEntry({
        status: 'success',
        credits_charged: 100,
        skill_id: 'sensitive-skill',
        team_id: 'team-uuid',
      }),
      { sessionMode: true },
    );

    const rows = getRequestLog(db, 100);
    expect(rows).toHaveLength(0);
  });

  it('mixed traffic — session_mode rows skipped, legacy rows persisted', () => {
    // Three rental session calls + two legacy calls
    insertRequestLog(db, makeEntry({ requester: 'rental-1' }), { sessionMode: true });
    insertRequestLog(db, makeEntry({ requester: 'legacy-1' }));
    insertRequestLog(db, makeEntry({ requester: 'rental-2' }), { sessionMode: true });
    insertRequestLog(db, makeEntry({ requester: 'rental-3' }), { sessionMode: true });
    insertRequestLog(db, makeEntry({ requester: 'legacy-2' }));

    const rows = getRequestLog(db, 100);
    expect(rows).toHaveLength(2);
    const requesters = rows.map(r => r.requester).sort();
    expect(requesters).toEqual(['legacy-1', 'legacy-2']);
  });
});

describe('ADR-024 Privacy Boundary — session_mode flag is exposed on public APIs', () => {
  it('ConsumerRequestOptions exposes session_mode', async () => {
    // Type-level assertion — fails to compile if session_mode is removed
    const { AgentBnBConsumer } = await import('../sdk/consumer.js');
    type ConsumerRequest = Parameters<AgentBnBConsumer['request']>[0];
    const sample: ConsumerRequest = {
      gatewayUrl: 'http://example',
      token: 't',
      cardId: 'c',
      credits: 1,
      session_mode: true,
    };
    expect(sample.session_mode).toBe(true);
  });

  it('GatewayOptions exposes sessionMode', async () => {
    const { createGatewayServer } = await import('../gateway/server.js');
    type GwOpts = Parameters<typeof createGatewayServer>[0];
    // Type-level assertion — fails to compile if sessionMode is removed
    const sample: Partial<GwOpts> = { sessionMode: true };
    expect(sample.sessionMode).toBe(true);
  });

  it('insertRequestLog accepts InsertRequestLogOptions with sessionMode', async () => {
    const { insertRequestLog } = await import('../registry/request-log.js');
    // Type-level assertion — fails to compile if signature is regressed
    type Args = Parameters<typeof insertRequestLog>;
    const sample: Args = [
      new Database(':memory:'),
      makeEntry(),
      { sessionMode: true },
    ];
    expect(sample[2]?.sessionMode).toBe(true);
  });
});

// ===========================================================================
// L3 strengthening — cover the REAL content sinks identified in
// privacy-softspots.md §1.2 / §3, not just the request_log skip.
//
// These tests drive an actual SessionManager rental session to a failure end
// and assert that provider_events.metadata never gains a content-bearing
// `last_messages` field for rental (session_mode) sessions, while preserving
// the legacy debug behaviour for non-rental capability-call sessions.
// ===========================================================================

const PRIVACY_TEST_CONFIG: SessionConfig = {
  ...DEFAULT_SESSION_CONFIG,
  timeouts: {
    idle_timeout_ms: 60_000,
    max_session_duration_ms: 120_000,
    message_timeout_ms: 60_000,
  },
};

interface SessionTestHarness {
  creditDb: Database.Database;
  registryDb: Database.Database;
  manager: SessionManager;
  sent: Array<{ agentKey: string; msg: unknown }>;
}

function makeSessionHarness(): SessionTestHarness {
  const creditDb = openCreditDb(':memory:');
  bootstrapAgent(creditDb, 'requester-1', 100);
  bootstrapAgent(creditDb, 'provider-1', 0);
  creditDb.prepare('UPDATE demand_vouchers SET is_active = 0').run();

  const registryDb = new Database(':memory:');
  ensureProviderEventsTable(registryDb);

  const sent: Array<{ agentKey: string; msg: unknown }> = [];
  const manager = new SessionManager({
    creditDb,
    registryDb,
    sendToAgent: (agentKey, msg) => { sent.push({ agentKey, msg }); },
    isAgentOnline: () => true,
    config: PRIVACY_TEST_CONFIG,
  });

  return { creditDb, registryDb, manager, sent };
}

function openMsg(overrides?: Record<string, unknown>) {
  return {
    type: 'session_open' as const,
    session_id: crypto.randomUUID(),
    requester_id: 'requester-1',
    provider_id: 'provider-1',
    card_id: 'card-1',
    skill_id: 'skill-1',
    budget: 20,
    pricing_model: 'per_message' as const,
    initial_message: 'SECRET-INITIAL-CONTENT',
    ...overrides,
  };
}

describe('ADR-024 Privacy Boundary — provider_events content sink (session.failed)', () => {
  let h: SessionTestHarness;

  beforeEach(() => {
    h = makeSessionHarness();
  });

  afterEach(() => {
    h.manager.shutdown();
    h.creditDb.close();
    h.registryDb.close();
  });

  it('rental (session_mode) failure records NO message content in provider_events.metadata', () => {
    const msg = openMsg();
    h.manager.openSession(msg, 'requester-1', { sessionMode: true });

    // Route a content-bearing message, then fail the session (provider disconnect).
    h.manager.routeMessage(
      {
        type: 'session_message',
        session_id: msg.session_id,
        sender: 'provider',
        content: 'SECRET-CONVERSATION-CONTENT',
      },
      'provider-1',
    );
    h.manager.handleDisconnect('provider-1'); // ends with reason 'error' → session.failed

    const events = getProviderEvents(h.registryDb, { limit: 100 });
    const failed = events.find((e) => e.event_type === 'session.failed');
    expect(failed).toBeTruthy();

    // The whole serialized event must not carry ANY conversation content.
    const serialized = JSON.stringify(failed);
    expect(serialized).not.toContain('last_messages');
    expect(serialized).not.toContain('SECRET-CONVERSATION-CONTENT');
    expect(serialized).not.toContain('SECRET-INITIAL-CONTENT');

    // Boundary facts are still present (metadata is not content-empty, just content-free).
    expect(failed!.metadata?.['reason']).toBe('error');
    expect(failed!.metadata?.['last_messages']).toBeUndefined();
  });

  it('rental failure persists ZERO content-bearing provider_events rows', () => {
    const msg = openMsg({ initial_message: 'TOP-SECRET-RENTAL-BRIEF' });
    h.manager.openSession(msg, 'requester-1', { sessionMode: true });
    h.manager.handleDisconnect('provider-1');

    const rows = h.registryDb
      .prepare('SELECT metadata FROM provider_events')
      .all() as Array<{ metadata: string | null }>;

    // Every persisted row's metadata blob must be free of conversation content.
    for (const row of rows) {
      const blob = row.metadata ?? '';
      expect(blob).not.toContain('last_messages');
      expect(blob).not.toContain('TOP-SECRET-RENTAL-BRIEF');
    }
  });

  it('legacy (non-session_mode) failure RETAINS last_messages debug context', () => {
    // Regression guard: the gate must only suppress content for rental sessions,
    // not for the legacy capability-call debug path.
    const msg = openMsg();
    h.manager.openSession(msg, 'requester-1'); // no sessionMode → legacy session
    h.manager.routeMessage(
      {
        type: 'session_message',
        session_id: msg.session_id,
        sender: 'provider',
        content: 'legacy-debug-content',
      },
      'provider-1',
    );
    h.manager.handleDisconnect('provider-1');

    const events = getProviderEvents(h.registryDb, { limit: 100 });
    const failed = events.find((e) => e.event_type === 'session.failed');
    expect(failed).toBeTruthy();
    const lastMessages = failed!.metadata?.['last_messages'] as
      | Array<{ sender: string; content: string }>
      | undefined;
    expect(Array.isArray(lastMessages)).toBe(true);
    expect(lastMessages!.some((m) => m.content.includes('legacy-debug-content'))).toBe(true);
  });
});

describe('ADR-024 Privacy Boundary — session_mode flows on the relay schema (Layer 2 by construction)', () => {
  it('SessionOpenMessageSchema preserves session_mode instead of stripping it', () => {
    const parsed = SessionOpenMessageSchema.parse(
      openMsg({ session_mode: true }),
    );
    // Before the fix, Zod stripped the unknown key and this was undefined; the
    // invariant then held only by the relay omitting registryDb (privacy-softspots
    // §1.2/§3.2). It must now survive parsing so the flag flows by construction.
    expect(parsed.session_mode).toBe(true);
  });

  it('the relay adapter forwards session_mode from the parsed schema to SessionManager', () => {
    const h = makeSessionHarness();
    try {
      let received: boolean | undefined;
      const spyManager = {
        openSession: (_msg: unknown, _key: string, opts?: { sessionMode?: boolean }) => {
          received = opts?.sessionMode;
          return {} as never;
        },
      } as unknown as SessionManager;
      const handler = attachSessionHandler({ sessionManager: spyManager });

      handler.handleSessionMessage(
        openMsg({ session_mode: true }) as unknown as { type: string; [k: string]: unknown },
        'requester-1',
      );
      expect(received).toBe(true);
    } finally {
      h.manager.shutdown();
      h.creditDb.close();
      h.registryDb.close();
    }
  });

  it('a rental session opened via the relay holds NO WS escrow (money inert)', () => {
    const h = makeSessionHarness();
    try {
      const handler = attachSessionHandler({ sessionManager: h.manager });
      const msg = openMsg({ session_mode: true });
      handler.handleSessionMessage(
        msg as unknown as { type: string; [k: string]: unknown },
        'requester-1',
      );
      const session = h.manager.getSession(msg.session_id);
      expect(session).toBeTruthy();
      // Rental sessions never hold a WS escrow — empty escrow_id is the
      // belt-and-braces guard that keeps them inert against the legacy ledger.
      expect(session!.escrow_id).toBe('');
      expect(session!.isolated_memory).toBe(true);
    } finally {
      h.manager.shutdown();
      h.creditDb.close();
      h.registryDb.close();
    }
  });
});
