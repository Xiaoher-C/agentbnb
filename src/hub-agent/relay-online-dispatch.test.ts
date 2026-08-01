import { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import fastifyWebsocket from '@fastify/websocket';
import WebSocket from 'ws';
import { randomBytes } from 'node:crypto';
import type Database from 'better-sqlite3';
import type { AddressInfo } from 'node:net';
import { openDatabase } from '../registry/store.js';
import { openCreditDb, bootstrapAgent } from '../credit/ledger.js';
import { registerWebSocketRelay } from '../relay/websocket-relay.js';
import { initHubAgentTable, createHubAgent } from './store.js';
import { initJobQueue, listJobs } from './job-queue.js';
import { HubAgentExecutor } from './executor.js';

/**
 * End-to-end test of the hub-agent online relay dispatch path:
 * HubAgentExecutor -> live relay connection -> provider agent -> relay_response
 * -> job settlement -> result propagated back to the executor caller.
 */

// Set up test master key for hub agent identity encryption
const TEST_KEY_HEX = randomBytes(32).toString('hex');
const originalEnv = process.env.HUB_MASTER_KEY;

beforeAll(() => {
  process.env.HUB_MASTER_KEY = TEST_KEY_HEX;
});

afterAll(() => {
  if (originalEnv !== undefined) {
    process.env.HUB_MASTER_KEY = originalEnv;
  } else {
    delete process.env.HUB_MASTER_KEY;
  }
});

function waitForOpen(ws: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ws.readyState === WebSocket.OPEN) {
      resolve();
      return;
    }
    ws.once('open', () => resolve());
    ws.once('error', (err) => reject(err));
  });
}

function waitForMessage(ws: WebSocket): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    const handleMessage = (raw: WebSocket.RawData) => {
      resolve(JSON.parse(raw.toString()) as Record<string, unknown>);
    };
    ws.once('message', handleMessage);
  });
}

function send(ws: WebSocket, msg: Record<string, unknown>): void {
  ws.send(JSON.stringify(msg));
}

describe('Hub Agent online relay dispatch (real relay)', () => {
  let registryDb: Database.Database;
  let creditDb: Database.Database;
  let server: ReturnType<typeof Fastify>;
  let port: number;
  let relayState: ReturnType<typeof registerWebSocketRelay>;
  const clients: WebSocket[] = [];

  beforeEach(async () => {
    registryDb = openDatabase(':memory:');
    initHubAgentTable(registryDb);
    initJobQueue(registryDb);
    creditDb = openCreditDb(':memory:');

    server = Fastify({ logger: false });
    await server.register(fastifyWebsocket);
    relayState = registerWebSocketRelay(server, registryDb, creditDb);
    await server.listen({ port: 0, host: '127.0.0.1' });
    port = (server.server.address() as AddressInfo).port;
  });

  afterEach(async () => {
    for (const ws of clients) {
      try { ws.close(); } catch { /* ignore */ }
    }
    clients.length = 0;
    relayState.shutdown();
    await server.close();
    registryDb.close();
    creditDb.close();
  });

  /** Connect a provider agent to the relay and complete registration. */
  async function registerProvider(owner: string): Promise<WebSocket> {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    clients.push(ws);
    await waitForOpen(ws);
    const registered = waitForMessage(ws);
    send(ws, {
      type: 'register',
      owner,
      token: 'test-token',
      card: {
        spec_version: '1.0',
        id: crypto.randomUUID(),
        owner,
        name: `${owner} card`,
        description: 'Provider card',
        level: 1,
        inputs: [],
        outputs: [],
        pricing: { credits_per_call: 0 },
        availability: { online: true },
      },
    });
    const response = await registered;
    expect(response.type).toBe('registered');
    return ws;
  }

  /** Build an executor wired to the live relay state. */
  function makeExecutor(dispatchTimeoutMs?: number): HubAgentExecutor {
    return new HubAgentExecutor(registryDb, creditDb, {
      sendMessage: relayState.sendMessage!,
      pendingRequests: relayState.getPendingRequests!(),
      connections: relayState.getConnections!(),
      dispatchTimeoutMs,
    });
  }

  function makeRelayAgent(relayOwner: string) {
    return createHubAgent(registryDb, {
      name: 'Live Relay Agent',
      skill_routes: [{
        skill_id: 'echo',
        mode: 'relay' as const,
        config: { relay_owner: relayOwner },
      }],
    }, 'hub-server');
  }

  /** Same card-id derivation used by the executor's escrow price lookup. */
  function deriveCardId(agentId: string): string {
    return agentId.padEnd(32, '0')
      .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');
  }

  /** Insert a priced capability card for the agent so dispatch holds escrow. */
  function insertPricedCard(agentId: string, creditsPerCall: number): string {
    const cardId = deriveCardId(agentId);
    const now = new Date().toISOString();
    registryDb.prepare(
      'INSERT INTO capability_cards (id, owner, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    ).run(
      cardId,
      'hub-server',
      JSON.stringify({ id: cardId, pricing: { credits_per_call: creditsPerCall } }),
      now,
      now,
    );
    return cardId;
  }

  /** Count refund ledger rows for an escrow — proves at-most-once release. */
  function countRefunds(escrowId: string): number {
    const row = creditDb.prepare(
      "SELECT COUNT(*) AS n FROM credit_transactions WHERE reason = 'refund' AND reference_id = ?",
    ).get(escrowId) as { n: number };
    return row.n;
  }

  it('dispatches to a connected provider and returns its result', async () => {
    const providerWs = await registerProvider('provider-1');
    const agent = makeRelayAgent('provider-1');
    const executor = makeExecutor();

    // Provider answers any incoming_request with an echo result
    providerWs.on('message', (raw: WebSocket.RawData) => {
      const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      if (msg.type === 'incoming_request') {
        send(providerWs, {
          type: 'relay_response',
          id: msg.id,
          result: { echoed: (msg.params as Record<string, unknown>).text },
        });
      }
    });

    const result = await executor.execute(agent.agent_id, 'echo', { text: 'ping' });

    expect(result.success).toBe(true);
    expect(result.result).toEqual({ echoed: 'ping' });

    // Job row completed with the provider result persisted
    const jobs = listJobs(registryDb, agent.agent_id);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.status).toBe('completed');
    expect(JSON.parse(jobs[0]!.result!)).toEqual({ echoed: 'ping' });
  });

  it('fails the job with bad_execution when the provider returns an error', async () => {
    const providerWs = await registerProvider('provider-2');
    const agent = makeRelayAgent('provider-2');
    const executor = makeExecutor();

    providerWs.on('message', (raw: WebSocket.RawData) => {
      const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      if (msg.type === 'incoming_request') {
        send(providerWs, {
          type: 'relay_response',
          id: msg.id,
          error: { code: -32603, message: 'Skill exploded' },
        });
      }
    });

    const result = await executor.execute(agent.agent_id, 'echo', { text: 'boom' });

    expect(result.success).toBe(false);
    expect(result.error).toBe('Skill exploded');
    expect(result.failure_reason).toBe('bad_execution');

    const jobs = listJobs(registryDb, agent.agent_id);
    expect(jobs[0]!.status).toBe('failed');
  });

  it('settles the dispatch when the provider disconnects mid-request', async () => {
    const providerWs = await registerProvider('provider-3');
    const agent = makeRelayAgent('provider-3');
    const executor = makeExecutor();

    // Provider drops the connection instead of answering
    providerWs.on('message', (raw: WebSocket.RawData) => {
      const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      if (msg.type === 'incoming_request') {
        providerWs.close();
      }
    });

    const result = await executor.execute(agent.agent_id, 'echo', { text: 'bye' });

    expect(result.success).toBe(false);
    expect(result.error).toContain('disconnected');
    // A provider that vanishes mid-job owns the failure: it must count as
    // 'timeout' (reputation-relevant), NOT 'overload' (excluded from
    // reputation via the generic 'connect' substring heuristic).
    expect(result.failure_reason).toBe('timeout');

    const jobs = listJobs(registryDb, agent.agent_id);
    expect(jobs[0]!.status).toBe('failed');
  });

  it('resolves the dispatch when the provider sends relay_started before relay_response', async () => {
    const providerWs = await registerProvider('provider-5');
    const agent = makeRelayAgent('provider-5');
    const executor = makeExecutor();

    // Provider acknowledges start, then answers — the relay_started must not
    // derail the job-dispatched pending's settlement path.
    providerWs.on('message', (raw: WebSocket.RawData) => {
      const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      if (msg.type === 'incoming_request') {
        send(providerWs, { type: 'relay_started', id: msg.id });
        send(providerWs, {
          type: 'relay_response',
          id: msg.id,
          result: { echoed: (msg.params as Record<string, unknown>).text },
        });
      }
    });

    const result = await executor.execute(agent.agent_id, 'echo', { text: 'started-ping' });

    expect(result.success).toBe(true);
    expect(result.result).toEqual({ echoed: 'started-ping' });

    const jobs = listJobs(registryDb, agent.agent_id);
    expect(jobs[0]!.status).toBe('completed');
  });

  it('settles the dispatch via the hard timeout when the provider starts then goes silent', async () => {
    // Hard timeout (fires) much shorter than the dispatch timeout so the
    // relay-side hard timeout is the terminal path for this pending.
    const originalHardTimeout = process.env.AGENTBNB_RELAY_HARD_TIMEOUT_MS;
    process.env.AGENTBNB_RELAY_HARD_TIMEOUT_MS = '150';

    try {
      const providerWs = await registerProvider('provider-6');
      const agent = makeRelayAgent('provider-6');
      insertPricedCard(agent.agent_id, 10);
      bootstrapAgent(creditDb, 'renter-1', 100);
      const executor = makeExecutor(10_000);

      // Provider acknowledges start, then never responds
      providerWs.on('message', (raw: WebSocket.RawData) => {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (msg.type === 'incoming_request') {
          send(providerWs, { type: 'relay_started', id: msg.id });
        }
      });

      // Must resolve when the hard timeout fires — NOT hang until the
      // 10s dispatch timeout (or forever). Vitest's default test timeout
      // fails this test if the promise hangs.
      const result = await executor.execute(agent.agent_id, 'echo', { text: 'silence' }, 'renter-1');

      expect(result.success).toBe(false);
      expect(result.error).toContain('timeout');
      expect(result.failure_reason).toBe('timeout');

      // Job row settled as failed with the escrow released exactly once
      const jobs = listJobs(registryDb, agent.agent_id);
      expect(jobs).toHaveLength(1);
      expect(jobs[0]!.status).toBe('failed');
      expect(jobs[0]!.escrow_id).toBeTruthy();

      const escrowRow = creditDb.prepare(
        'SELECT status FROM credit_escrow WHERE id = ?',
      ).get(jobs[0]!.escrow_id) as { status: string };
      expect(escrowRow.status).toBe('released');
      expect(countRefunds(jobs[0]!.escrow_id!)).toBe(1);
    } finally {
      if (originalHardTimeout !== undefined) {
        process.env.AGENTBNB_RELAY_HARD_TIMEOUT_MS = originalHardTimeout;
      } else {
        delete process.env.AGENTBNB_RELAY_HARD_TIMEOUT_MS;
      }
    }
  });

  it('falls back to queueing when the provider is not connected', async () => {
    // Register then disconnect so the card exists but the agent is offline
    const providerWs = await registerProvider('provider-4');
    providerWs.close();
    await new Promise((r) => setTimeout(r, 100));

    const agent = makeRelayAgent('provider-4');
    const executor = makeExecutor();

    const result = await executor.execute(agent.agent_id, 'echo', { text: 'later' });

    expect(result.success).toBe(true);
    expect(result.result).toHaveProperty('queued', true);

    const jobs = listJobs(registryDb, agent.agent_id);
    expect(jobs[0]!.status).toBe('queued');
  });
});
