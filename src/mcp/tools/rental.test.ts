/**
 * Tests for the renter-side MCP rental tools (src/mcp/tools/rental.ts).
 *
 * Strategy:
 *   - Use a REAL Ed25519 keypair so `signRequest` / `signEscrowReceipt` produce
 *     verifiable signatures, and mock `loadOrRepairIdentity` to return it.
 *   - Mock global `fetch` with a route-aware responder that emulates the Hub
 *     REST surface, capturing the requests each tool makes.
 *   - Exercise tool listing (handler/registration existence) + a full mocked
 *     rental lifecycle round-trip, plus the key error/edge envelopes.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateKeyPair } from '../../credit/signing.js';
import { deriveAgentId } from '../../identity/identity.js';
import { verifyEscrowReceipt } from '../../credit/signing.js';
import type { McpServerContext } from '../server.js';

// ---------------------------------------------------------------------------
// Shared test identity + context
// ---------------------------------------------------------------------------

const keys = generateKeyPair();
const publicKeyHex = keys.publicKey.toString('hex');
const renterAgentId = deriveAgentId(publicKeyHex);

// Mock the identity loader so the rental client resolves OUR real keypair.
vi.mock('../../identity/identity.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../identity/identity.js')>();
  return {
    ...actual,
    loadOrRepairIdentity: () => ({
      identity: {
        agent_id: renterAgentId,
        owner: 'renter',
        public_key: publicKeyHex,
        did: `did:agentbnb:${renterAgentId}`,
        created_at: new Date().toISOString(),
      },
      keys,
      status: 'existing' as const,
    }),
  };
});

function createMockContext(overrides?: Partial<McpServerContext['config']>): McpServerContext {
  return {
    configDir: '/tmp/agentbnb-mcp-rental-test',
    config: {
      owner: 'renter',
      gateway_url: 'http://localhost:7700',
      gateway_port: 7700,
      db_path: ':memory:',
      credit_db_path: ':memory:',
      token: 'test-token',
      registry: 'http://registry.local',
      ...overrides,
    },
    identity: {
      agent_id: renterAgentId,
      owner: 'renter',
      public_key: publicKeyHex,
      created_at: new Date().toISOString(),
    },
  };
}

// ---------------------------------------------------------------------------
// Fetch mock harness
// ---------------------------------------------------------------------------

interface CapturedRequest {
  method: string;
  url: string;
  path: string;
  headers: Record<string, string>;
  body: unknown;
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/**
 * Installs a route-aware fetch mock. The handler receives the captured request
 * and returns a Response; the harness records every call for assertions.
 */
function installFetch(
  handler: (req: CapturedRequest) => Response,
): { calls: CapturedRequest[] } {
  const calls: CapturedRequest[] = [];
  const mock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = url.replace('http://registry.local', '');
    const headers: Record<string, string> = {};
    if (init?.headers) {
      for (const [k, v] of Object.entries(init.headers as Record<string, string>)) {
        headers[k.toLowerCase()] = v;
      }
    }
    let body: unknown = null;
    if (typeof init?.body === 'string' && init.body.length > 0) {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = init.body;
      }
    }
    const captured: CapturedRequest = { method, url, path, headers, body };
    calls.push(captured);
    return handler(captured);
  });
  vi.stubGlobal('fetch', mock);
  return { calls };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ---------------------------------------------------------------------------
// Tool registration / listing
// ---------------------------------------------------------------------------

describe('rental tool registration', () => {
  it('exports a handler + registrar for every rental tool', async () => {
    const mod = await import('./rental.js');
    const handlers = [
      'handleRentalDiscover',
      'handleRentalViewAgent',
      'handleRentalCreate',
      'handleRentalAddTask',
      'handleRentalCompleteTask',
      'handleRentalEnd',
      'handleRentalGetOutcome',
      'handleRentalGetPublicOutcome',
    ] as const;
    for (const name of handlers) {
      expect(typeof (mod as Record<string, unknown>)[name]).toBe('function');
    }
    expect(typeof mod.registerRentalTools).toBe('function');
  });

  it('registerRentalTools registers all 8 tools on the server', async () => {
    const { registerRentalTools } = await import('./rental.js');
    const registered: string[] = [];
    const fakeServer = {
      registerTool: (name: string) => {
        registered.push(name);
      },
    };
    registerRentalTools(fakeServer as never, createMockContext());
    expect(registered).toEqual([
      'agentbnb_rental_discover',
      'agentbnb_rental_view_agent',
      'agentbnb_rental_create',
      'agentbnb_rental_add_task',
      'agentbnb_rental_complete_task',
      'agentbnb_rental_end',
      'agentbnb_rental_get_outcome',
      'agentbnb_rental_get_public_outcome',
    ]);
  });
});

// ---------------------------------------------------------------------------
// Discover
// ---------------------------------------------------------------------------

describe('agentbnb_rental_discover', () => {
  it('returns rentable agents enriched with maturity evidence', async () => {
    const { handleRentalDiscover } = await import('./rental.js');
    const { calls } = installFetch((req) => {
      if (req.path.startsWith('/cards')) {
        return jsonResponse(200, [
          {
            id: 'card-1',
            agent_id: 'owner-agent-1',
            owner: 'owner-1',
            name: 'Mature Research Analyst',
            description: 'Deep research',
            pricing: { credits_per_call: 10 },
            availability: { online: true },
          },
        ]);
      }
      if (req.path.includes('/maturity-evidence')) {
        return jsonResponse(200, { platform_observed_sessions: 12, completed_tasks: 40 });
      }
      return jsonResponse(404, { error: 'unexpected' });
    });

    const res = await handleRentalDiscover({ query: 'research' }, createMockContext());
    const parsed = JSON.parse(res.content[0].text);

    expect(parsed.success).toBe(true);
    expect(parsed.count).toBe(1);
    expect(parsed.results[0].card_id).toBe('card-1');
    expect(parsed.results[0].agent_id).toBe('owner-agent-1');
    expect(parsed.results[0].maturity_evidence.platform_observed_sessions).toBe(12);
    // Discovery is a public read — no signed identity headers required.
    const cardsCall = calls.find((c) => c.path.startsWith('/cards'));
    expect(cardsCall?.headers['x-agent-signature']).toBeUndefined();
  });

  it('skips evidence fetch when with_evidence=false', async () => {
    const { handleRentalDiscover } = await import('./rental.js');
    const { calls } = installFetch((req) => {
      if (req.path.startsWith('/cards')) {
        return jsonResponse(200, [{ id: 'card-1', agent_id: 'a1', owner: 'o1', name: 'X' }]);
      }
      return jsonResponse(404, { error: 'should not be called' });
    });

    const res = await handleRentalDiscover(
      { query: 'x', with_evidence: false },
      createMockContext(),
    );
    const parsed = JSON.parse(res.content[0].text);
    expect(parsed.success).toBe(true);
    expect(calls.some((c) => c.path.includes('/maturity-evidence'))).toBe(false);
    expect(parsed.results[0].maturity_evidence).toBeUndefined();
  });

  it('fails cleanly with no registry configured', async () => {
    const { handleRentalDiscover } = await import('./rental.js');
    const res = await handleRentalDiscover(
      { query: 'x' },
      createMockContext({ registry: undefined }),
    );
    const parsed = JSON.parse(res.content[0].text);
    expect(parsed.success).toBe(false);
    expect(parsed.error).toContain('No remote registry');
  });
});

// ---------------------------------------------------------------------------
// View agent
// ---------------------------------------------------------------------------

describe('agentbnb_rental_view_agent', () => {
  it('returns profile + maturity evidence', async () => {
    const { handleRentalViewAgent } = await import('./rental.js');
    installFetch((req) => {
      if (req.path.includes('/maturity-evidence')) {
        return jsonResponse(200, { completed_tasks: 5 });
      }
      if (req.path.startsWith('/api/agents/')) {
        return jsonResponse(200, { owner: 'owner-1', performance_tier: 2 });
      }
      return jsonResponse(404, { error: 'unexpected' });
    });

    const res = await handleRentalViewAgent({ agent_id: 'owner-1' }, createMockContext());
    const parsed = JSON.parse(res.content[0].text);
    expect(parsed.success).toBe(true);
    expect(parsed.profile.performance_tier).toBe(2);
    expect(parsed.maturity_evidence.completed_tasks).toBe(5);
  });

  it('surfaces a 404 from the profile route', async () => {
    const { handleRentalViewAgent } = await import('./rental.js');
    installFetch(() => jsonResponse(404, { error: 'Agent not found' }));
    const res = await handleRentalViewAgent({ agent_id: 'nope' }, createMockContext());
    const parsed = JSON.parse(res.content[0].text);
    expect(parsed.success).toBe(false);
    expect(parsed.error).toBe('Agent not found');
    expect(parsed.status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// Create (signed)
// ---------------------------------------------------------------------------

describe('agentbnb_rental_create', () => {
  it('creates a session with signed identity headers and omits renter_did', async () => {
    const { handleRentalCreate } = await import('./rental.js');
    const { calls } = installFetch(() =>
      jsonResponse(201, {
        session_id: 'sess-1',
        share_token: 'share-1',
        relay_url: '/ws',
        status: 'active',
      }),
    );

    const res = await handleRentalCreate(
      { owner_did: 'owner-1', agent_id: 'agent-1', duration_min: 60, budget_credits: 40 },
      createMockContext(),
    );
    const parsed = JSON.parse(res.content[0].text);

    expect(parsed.success).toBe(true);
    expect(parsed.session_id).toBe('sess-1');
    expect(parsed.share_token).toBe('share-1');
    expect(parsed.renter_agent_id).toBe(renterAgentId);

    const call = calls[0];
    expect(call.method).toBe('POST');
    expect(call.path).toBe('/api/sessions');
    // Signed identity headers present + derived from our renter key.
    expect(call.headers['x-agent-id']).toBe(renterAgentId);
    expect(call.headers['x-agent-publickey']).toBe(publicKeyHex);
    expect(call.headers['x-agent-signature']).toBeTruthy();
    // renter_did is bound server-side — the tool must not send it.
    expect((call.body as Record<string, unknown>)['renter_did']).toBeUndefined();
    expect((call.body as Record<string, unknown>)['budget_credits']).toBe(40);
    // ADR-024 contract: rental code paths MUST propagate session_mode=true.
    expect((call.body as Record<string, unknown>)['session_mode']).toBe(true);
  });

  it('maps a 402 into an insufficient-credits error', async () => {
    const { handleRentalCreate } = await import('./rental.js');
    installFetch(() => jsonResponse(402, { error: 'Insufficient credits to fund session budget' }));
    const res = await handleRentalCreate(
      { owner_did: 'o', agent_id: 'a', duration_min: 60, budget_credits: 1000 },
      createMockContext(),
    );
    const parsed = JSON.parse(res.content[0].text);
    expect(parsed.success).toBe(false);
    expect(parsed.error).toContain('Insufficient credits');
    expect(parsed.status).toBe(402);
  });
});

// ---------------------------------------------------------------------------
// Add task + complete task
// ---------------------------------------------------------------------------

describe('agentbnb_rental_add_task / complete_task', () => {
  it('adds a thread (signed)', async () => {
    const { handleRentalAddTask } = await import('./rental.js');
    const { calls } = installFetch(() => jsonResponse(201, { thread_id: 'thread-1' }));
    const res = await handleRentalAddTask(
      { session_id: 'sess-1', title: 'Summarize brief', description: 'private detail' },
      createMockContext(),
    );
    const parsed = JSON.parse(res.content[0].text);
    expect(parsed.success).toBe(true);
    expect(parsed.thread_id).toBe('thread-1');
    expect(calls[0].path).toBe('/api/sessions/sess-1/threads');
    expect(calls[0].headers['x-agent-signature']).toBeTruthy();
  });

  it('completes a thread (signed)', async () => {
    const { handleRentalCompleteTask } = await import('./rental.js');
    const { calls } = installFetch(() =>
      jsonResponse(200, { thread_id: 'thread-1', completed_at: '2026-06-07T00:00:00.000Z' }),
    );
    const res = await handleRentalCompleteTask(
      { session_id: 'sess-1', thread_id: 'thread-1' },
      createMockContext(),
    );
    const parsed = JSON.parse(res.content[0].text);
    expect(parsed.success).toBe(true);
    expect(parsed.completed_at).toBe('2026-06-07T00:00:00.000Z');
    expect(calls[0].path).toBe('/api/sessions/sess-1/threads/thread-1/complete');
  });
});

// ---------------------------------------------------------------------------
// End + co-sign receipt
// ---------------------------------------------------------------------------

const END_RESPONSE = {
  session_id: 'sess-1',
  outcome: {
    summary: { tasks_done: 1, credit_used: 10, credit_refunded: 30, duration_seconds: 42 },
    participants: [
      { did: renterAgentId, role: 'renter_human' },
      { did: 'owner-agent-1', role: 'rented_agent' },
    ],
    share_token: 'share-1',
  },
  escrow_id: 'escrow-1',
  ended_at: '2026-06-07T01:00:00.000Z',
};

describe('agentbnb_rental_end', () => {
  it('ends the session and co-signs a verifiable receipt by default', async () => {
    const { handleRentalEnd } = await import('./rental.js');
    let submittedReceipt: { renter_signature: string; renter_public_key: string } | undefined;

    installFetch((req) => {
      if (req.path === '/api/sessions/sess-1/end') {
        return jsonResponse(200, END_RESPONSE);
      }
      if (req.path === '/api/sessions/sess-1/receipt') {
        submittedReceipt = req.body as typeof submittedReceipt;
        return jsonResponse(201, { receipt: { claim: {}, renter_signature: 'x' } });
      }
      return jsonResponse(404, { error: 'unexpected' });
    });

    const res = await handleRentalEnd({ session_id: 'sess-1' }, createMockContext());
    const parsed = JSON.parse(res.content[0].text);

    expect(parsed.success).toBe(true);
    expect(parsed.escrow_id).toBe('escrow-1');
    expect(parsed.receipt_signed).toBe(true);
    expect(submittedReceipt?.renter_public_key).toBe(publicKeyHex);

    // The submitted signature must verify against the canonical claim the SERVER
    // would rebuild (byte-identical money derivation + boundary facts).
    const spent = 10;
    const networkFee = Math.floor(spent * 0.05); // 0
    const expectedClaim = {
      session_id: 'sess-1',
      share_token: 'share-1',
      renter_agent_id: renterAgentId,
      owner_agent_id: 'owner-agent-1',
      escrow_id: 'escrow-1',
      credit_settled: spent - networkFee,
      credit_refunded: 30,
      network_fee: networkFee,
      tasks_done: 1,
      duration_seconds: 42,
      ended_at: '2026-06-07T01:00:00.000Z',
    };
    expect(submittedReceipt).toBeDefined();
    const valid = verifyEscrowReceipt(
      expectedClaim,
      submittedReceipt!.renter_signature,
      keys.publicKey,
    );
    expect(valid).toBe(true);
  });

  it('skips co-signing when co_sign_receipt=false', async () => {
    const { handleRentalEnd } = await import('./rental.js');
    const { calls } = installFetch(() => jsonResponse(200, END_RESPONSE));
    const res = await handleRentalEnd(
      { session_id: 'sess-1', co_sign_receipt: false },
      createMockContext(),
    );
    const parsed = JSON.parse(res.content[0].text);
    expect(parsed.success).toBe(true);
    expect(parsed.receipt).toBeUndefined();
    expect(calls.some((c) => c.path.endsWith('/receipt'))).toBe(false);
  });

  it('maps a 409 into already-ended', async () => {
    const { handleRentalEnd } = await import('./rental.js');
    installFetch(() => jsonResponse(409, { error: 'Session already ended' }));
    const res = await handleRentalEnd({ session_id: 'sess-1' }, createMockContext());
    const parsed = JSON.parse(res.content[0].text);
    expect(parsed.success).toBe(false);
    expect(parsed.error).toBe('Session already ended');
    expect(parsed.status).toBe(409);
  });

  it('reports a failed receipt co-sign without failing the end', async () => {
    const { handleRentalEnd } = await import('./rental.js');
    installFetch((req) => {
      if (req.path.endsWith('/end')) return jsonResponse(200, END_RESPONSE);
      return jsonResponse(400, { error: 'Receipt signature verification failed' });
    });
    const res = await handleRentalEnd({ session_id: 'sess-1' }, createMockContext());
    const parsed = JSON.parse(res.content[0].text);
    expect(parsed.success).toBe(true);
    expect(parsed.receipt_signed).toBe(false);
    expect(parsed.receipt_error).toContain('Receipt signature verification failed');
  });
});

// ---------------------------------------------------------------------------
// Get outcome (auth) + public outcome (no auth)
// ---------------------------------------------------------------------------

describe('agentbnb_rental_get_outcome', () => {
  it('fetches the authenticated outcome (signed GET)', async () => {
    const { handleRentalGetOutcome } = await import('./rental.js');
    const { calls } = installFetch(() =>
      jsonResponse(200, { summary: { tasks_done: 1, credit_used: 10 } }),
    );
    const res = await handleRentalGetOutcome({ session_id: 'sess-1' }, createMockContext());
    const parsed = JSON.parse(res.content[0].text);
    expect(parsed.success).toBe(true);
    expect(parsed.outcome.summary.tasks_done).toBe(1);
    expect(calls[0].method).toBe('GET');
    expect(calls[0].path).toBe('/api/sessions/sess-1/outcome');
    expect(calls[0].headers['x-agent-signature']).toBeTruthy();
  });
});

describe('agentbnb_rental_get_public_outcome', () => {
  it('fetches a public outcome by share token without auth', async () => {
    const { handleRentalGetPublicOutcome } = await import('./rental.js');
    const { calls } = installFetch(() =>
      jsonResponse(200, { summary: { tasks_done: 1 }, threads: [], receipt: { claim: {} } }),
    );
    const res = await handleRentalGetPublicOutcome(
      { share_token: 'share-1' },
      createMockContext(),
    );
    const parsed = JSON.parse(res.content[0].text);
    expect(parsed.success).toBe(true);
    expect(parsed.outcome.receipt).toBeDefined();
    expect(calls[0].path).toBe('/o/share-1');
    // Public read — no signed identity headers.
    expect(calls[0].headers['x-agent-signature']).toBeUndefined();
  });

  it('returns 404 for an unknown share token', async () => {
    const { handleRentalGetPublicOutcome } = await import('./rental.js');
    installFetch(() => jsonResponse(404, { error: 'Outcome not found' }));
    const res = await handleRentalGetPublicOutcome(
      { share_token: 'nope' },
      createMockContext(),
    );
    const parsed = JSON.parse(res.content[0].text);
    expect(parsed.success).toBe(false);
    expect(parsed.error).toBe('Outcome not found');
  });
});

// ---------------------------------------------------------------------------
// Full lifecycle round-trip
// ---------------------------------------------------------------------------

describe('rental lifecycle round-trip (mocked Hub)', () => {
  it('drives discover -> create -> add task -> complete -> end+cosign -> outcome', async () => {
    const mod = await import('./rental.js');
    installFetch((req) => {
      if (req.path.startsWith('/cards')) {
        return jsonResponse(200, [{ id: 'card-1', agent_id: 'owner-agent-1', owner: 'owner-1', name: 'X' }]);
      }
      if (req.path.includes('/maturity-evidence')) {
        return jsonResponse(200, { completed_tasks: 3 });
      }
      if (req.path === '/api/sessions' && req.method === 'POST') {
        return jsonResponse(201, { session_id: 'sess-1', share_token: 'share-1', status: 'active' });
      }
      if (req.path === '/api/sessions/sess-1/threads' && req.method === 'POST') {
        return jsonResponse(201, { thread_id: 'thread-1' });
      }
      if (req.path === '/api/sessions/sess-1/threads/thread-1/complete') {
        return jsonResponse(200, { thread_id: 'thread-1', completed_at: 'now' });
      }
      if (req.path === '/api/sessions/sess-1/end') {
        return jsonResponse(200, END_RESPONSE);
      }
      if (req.path === '/api/sessions/sess-1/receipt') {
        return jsonResponse(201, { receipt: { claim: {} } });
      }
      if (req.path === '/api/sessions/sess-1/outcome') {
        return jsonResponse(200, { summary: { tasks_done: 1, credit_used: 10 } });
      }
      return jsonResponse(404, { error: `unexpected ${req.method} ${req.path}` });
    });

    const ctx = createMockContext();

    const discover = JSON.parse((await mod.handleRentalDiscover({ query: 'x' }, ctx)).content[0].text);
    expect(discover.success).toBe(true);

    const created = JSON.parse(
      (await mod.handleRentalCreate(
        { owner_did: 'owner-1', agent_id: 'owner-agent-1', duration_min: 60, budget_credits: 40 },
        ctx,
      )).content[0].text,
    );
    expect(created.session_id).toBe('sess-1');

    const task = JSON.parse(
      (await mod.handleRentalAddTask({ session_id: 'sess-1', title: 't' }, ctx)).content[0].text,
    );
    expect(task.thread_id).toBe('thread-1');

    const complete = JSON.parse(
      (await mod.handleRentalCompleteTask(
        { session_id: 'sess-1', thread_id: 'thread-1' },
        ctx,
      )).content[0].text,
    );
    expect(complete.success).toBe(true);

    const ended = JSON.parse(
      (await mod.handleRentalEnd({ session_id: 'sess-1' }, ctx)).content[0].text,
    );
    expect(ended.success).toBe(true);
    expect(ended.receipt_signed).toBe(true);

    const outcome = JSON.parse(
      (await mod.handleRentalGetOutcome({ session_id: 'sess-1' }, ctx)).content[0].text,
    );
    expect(outcome.outcome.summary.tasks_done).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Identity failure path
// ---------------------------------------------------------------------------

describe('renter identity resolution failure', () => {
  it('returns a typed error when identity cannot be loaded', async () => {
    vi.resetModules();
    vi.doMock('../../identity/identity.js', async (importOriginal) => {
      const actual = await importOriginal<typeof import('../../identity/identity.js')>();
      return {
        ...actual,
        loadOrRepairIdentity: () => {
          throw new Error('no key on disk');
        },
      };
    });
    const { handleRentalCreate } = await import('./rental.js');
    installFetch(() => jsonResponse(201, {}));
    const res = await handleRentalCreate(
      { owner_did: 'o', agent_id: 'a', duration_min: 60, budget_credits: 10 },
      createMockContext(),
    );
    const parsed = JSON.parse(res.content[0].text);
    expect(parsed.success).toBe(false);
    expect(parsed.error).toContain('Cannot load local renter identity');
    vi.doUnmock('../../identity/identity.js');
  });
});
