import type Database from 'better-sqlite3';
import { getHubAgent } from './store.js';
import { ApiExecutor } from '../skills/api-executor.js';
import { holdEscrow, settleEscrow, releaseEscrow } from '../credit/escrow.js';
import { lookupCardPrice } from '../relay/relay-credit.js';
import { initJobQueue, insertJob } from './job-queue.js';
import type { Job } from './job-queue.js';
import { dispatchJobAndWait } from './relay-bridge.js';
import type { RelayDispatchChannel } from './relay-bridge.js';
import type { ExecutionResult } from '../skills/executor.js';
import type { ApiSkillConfig } from '../skills/skill-config.js';
import type { SkillRoute } from './types.js';

/**
 * Hub Agent skill executor.
 * Routes skill execution requests to the appropriate backend based on the
 * agent's skill routing table.
 *
 * Supported modes:
 *   - direct_api: Calls external REST APIs via ApiExecutor with decrypted secrets
 *   - relay: Dispatches over the live relay connection when the target agent is
 *     online and a relay channel is wired; otherwise queues for relay-bridge
 *     delivery on reconnect
 *   - queue: Always queues for later dispatch via relay bridge
 */
export class HubAgentExecutor {
  constructor(
    private registryDb: Database.Database,
    private creditDb: Database.Database,
    /**
     * Optional live relay channel (RelayState accessors). When provided,
     * relay-mode skills are dispatched immediately to connected agents
     * instead of waiting for a reconnect.
     */
    private relayChannel?: RelayDispatchChannel,
  ) {
    // Ensure job queue table exists
    initJobQueue(this.registryDb);
  }

  /**
   * Execute a skill on a Hub Agent.
   *
   * @param agentId - The Hub Agent ID.
   * @param skillId - The skill_id to execute from the agent's routing table.
   * @param params - Input parameters for the skill.
   * @param requesterOwner - Optional requester identifier for credit escrow.
   * @returns ExecutionResult with success status, result/error, and latency_ms.
   */
  async execute(
    agentId: string,
    skillId: string,
    params: Record<string, unknown>,
    requesterOwner?: string,
  ): Promise<ExecutionResult> {
    const startTime = Date.now();

    // 1. Load agent
    const agent = getHubAgent(this.registryDb, agentId);
    if (!agent) {
      return { success: false, error: 'Hub Agent not found', latency_ms: Date.now() - startTime };
    }

    // 2. Check status
    if (agent.status === 'paused') {
      return { success: false, error: 'Hub Agent is paused', latency_ms: Date.now() - startTime };
    }

    // 3. Find skill route
    const route = agent.skill_routes.find((r) => r.skill_id === skillId);
    if (!route) {
      return { success: false, error: 'Skill not found in routing table', latency_ms: Date.now() - startTime };
    }

    // 4. Dispatch based on mode
    switch (route.mode) {
      case 'relay':
        return this.executeRelay(route, agent, params, requesterOwner, startTime);

      case 'queue':
        return this.executeQueue(route, agent, params, requesterOwner, startTime);

      case 'direct_api':
        return this.executeDirectApi(route, agent, params, requesterOwner, startTime);
    }
  }

  /**
   * Relay mode: If the target relay agent is connected and a live relay
   * channel is wired, dispatch the job immediately over the relay and wait
   * for the provider's result. Otherwise queue the job — the relay bridge
   * delivers it when the target reconnects.
   */
  private async executeRelay(
    route: SkillRoute & { mode: 'relay' },
    agent: NonNullable<ReturnType<typeof getHubAgent>>,
    params: Record<string, unknown>,
    requesterOwner: string | undefined,
    startTime: number,
  ): Promise<ExecutionResult> {
    const relayOwner = route.config.relay_owner;
    const channel = this.relayChannel;
    const targetWs = channel?.connections.get(relayOwner);

    // Online dispatch requires the registry to report the owner online AND a
    // live WebSocket connection on the wired relay channel.
    if (channel && targetWs && this.isRelayOwnerOnline(relayOwner)) {
      const job = this.createJob(agent, route.skill_id, params, requesterOwner, relayOwner);
      const outcome = await dispatchJobAndWait({
        registryDb: this.registryDb,
        creditDb: this.creditDb,
        sendMessage: channel.sendMessage,
        pendingRequests: channel.pendingRequests,
        targetWs,
        job,
        relayOwner,
        timeoutMs: channel.dispatchTimeoutMs,
      });

      if (!outcome.success) {
        return {
          success: false,
          error: outcome.error,
          failure_reason: outcome.failure_reason,
          latency_ms: Date.now() - startTime,
        };
      }
      return {
        success: true,
        result: outcome.result,
        latency_ms: Date.now() - startTime,
      };
    }

    // Offline (or no live channel) -- queue the job with escrow hold for
    // relay-bridge delivery on reconnect.
    return this.queueJob(agent, route.skill_id, params, requesterOwner, relayOwner, startTime);
  }

  /**
   * Queue mode: Always queue the job for later dispatch.
   */
  private async executeQueue(
    route: SkillRoute & { mode: 'queue' },
    agent: NonNullable<ReturnType<typeof getHubAgent>>,
    params: Record<string, unknown>,
    requesterOwner: string | undefined,
    startTime: number,
  ): Promise<ExecutionResult> {
    const relayOwner = route.config.relay_owner;
    return this.queueJob(agent, route.skill_id, params, requesterOwner, relayOwner, startTime);
  }

  /**
   * Create a job row (status 'queued') with optional credit escrow held.
   * Shared by the queue-for-later path and the online dispatch path so the
   * escrow linkage is identical regardless of how the job is delivered.
   */
  private createJob(
    agent: NonNullable<ReturnType<typeof getHubAgent>>,
    skillId: string,
    params: Record<string, unknown>,
    requesterOwner: string | undefined,
    relayOwner: string,
  ): Job {
    // Derive card ID for price lookup
    const cardId = agent.agent_id.padEnd(32, '0')
      .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');

    // Hold escrow if requester provided
    let escrowId: string | undefined;
    if (requesterOwner) {
      const price = lookupCardPrice(this.registryDb, cardId, skillId);
      if (price !== null && price > 0) {
        escrowId = holdEscrow(this.creditDb, requesterOwner, price, cardId);
      }
    }

    // Insert job
    return insertJob(this.registryDb, {
      hub_agent_id: agent.agent_id,
      skill_id: skillId,
      requester_owner: requesterOwner ?? 'anonymous',
      params,
      escrow_id: escrowId,
      relay_owner: relayOwner,
    });
  }

  /**
   * Queue a job with optional credit escrow.
   */
  private queueJob(
    agent: NonNullable<ReturnType<typeof getHubAgent>>,
    skillId: string,
    params: Record<string, unknown>,
    requesterOwner: string | undefined,
    relayOwner: string,
    startTime: number,
  ): ExecutionResult {
    const job = this.createJob(agent, skillId, params, requesterOwner, relayOwner);

    return {
      success: true,
      result: { queued: true, job_id: job.id },
      latency_ms: Date.now() - startTime,
    };
  }

  /**
   * Check if a relay owner has any online cards in the registry.
   *
   * @param owner - The relay owner identifier.
   * @returns true if any card for this owner is online.
   */
  private isRelayOwnerOnline(owner: string): boolean {
    const rows = this.registryDb.prepare(
      'SELECT data FROM capability_cards WHERE owner = ?',
    ).all(owner) as Array<{ data: string }>;

    for (const row of rows) {
      try {
        const card = JSON.parse(row.data) as Record<string, unknown>;
        const availability = card.availability as Record<string, unknown> | undefined;
        if (availability?.online === true) {
          return true;
        }
      } catch { /* skip malformed */ }
    }
    return false;
  }

  /**
   * Execute a direct_api skill route via ApiExecutor.
   * Handles secret injection and credit escrow.
   */
  private async executeDirectApi(
    route: SkillRoute & { mode: 'direct_api' },
    agent: ReturnType<typeof getHubAgent> & { secrets?: Record<string, string> },
    params: Record<string, unknown>,
    requesterOwner: string | undefined,
    startTime: number,
  ): Promise<ExecutionResult> {
    // Build ApiSkillConfig with decrypted secrets injected
    const config = this.injectSecrets(route.config as ApiSkillConfig, agent.secrets);

    // Credit escrow: hold before execution
    const pricing = (route.config as ApiSkillConfig).pricing;
    const creditsPerCall = pricing?.credits_per_call ?? 0;
    let escrowId: string | undefined;

    if (requesterOwner && creditsPerCall > 0) {
      const cardId = agent.agent_id.padEnd(32, '0')
        .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');
      escrowId = holdEscrow(this.creditDb, requesterOwner, creditsPerCall, cardId);
    }

    try {
      const apiExecutor = new ApiExecutor();
      const modeResult = await apiExecutor.execute(config, params);
      const result: ExecutionResult = {
        ...modeResult,
        latency_ms: Date.now() - startTime,
      };

      // Settle escrow on success, release on failure
      if (escrowId) {
        if (result.success) {
          settleEscrow(this.creditDb, escrowId, agent.agent_id);
        } else {
          releaseEscrow(this.creditDb, escrowId);
        }
      }

      return result;
    } catch (err) {
      // Release escrow on unexpected error
      if (escrowId) {
        releaseEscrow(this.creditDb, escrowId);
      }

      const message = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        error: message,
        latency_ms: Date.now() - startTime,
      };
    }
  }

  /**
   * Injects decrypted secrets into the API skill config's auth field.
   * If secrets contain 'api_key' and auth type is 'bearer', replaces the token.
   * If secrets contain 'api_key' and auth type is 'apikey', replaces the key.
   */
  private injectSecrets(
    config: ApiSkillConfig,
    secrets?: Record<string, string>,
  ): ApiSkillConfig {
    if (!secrets || Object.keys(secrets).length === 0) {
      return config;
    }

    // Deep clone config to avoid mutating the original
    const injected = JSON.parse(JSON.stringify(config)) as ApiSkillConfig;

    // If there's an api_key secret, inject it into the auth config
    const apiKey = secrets.api_key ?? secrets.API_KEY;
    if (apiKey && injected.auth) {
      switch (injected.auth.type) {
        case 'bearer':
          injected.auth.token = apiKey;
          break;
        case 'apikey':
          injected.auth.key = apiKey;
          break;
        // basic auth: could inject username/password from secrets if needed
      }
    }

    return injected;
  }
}
