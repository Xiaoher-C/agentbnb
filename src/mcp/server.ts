/**
 * AgentBnB MCP Server
 *
 * Exposes AgentBnB over stdio transport so any agent harness (Claude Code,
 * Cursor, Windsurf, Cline, Hermes, Codex) can interact with the AgentBnB
 * network natively. The MCP server is the cross-harness DEMAND surface: it runs
 * on the renter's machine with the renter's local key and acts as a renter-side
 * client of the Hub REST API.
 *
 * Tool families:
 *   - Capability tools (legacy P2P skill calls): discover, status, publish,
 *     request, conduct, serve_skill.
 *   - Rental tools (v10 Agent Maturity Rental — the canonical product): a full
 *     renter-side lifecycle over the REST surface (`src/registry/session-routes.ts`):
 *     rental_discover, rental_view_agent, rental_create, rental_add_task,
 *     rental_complete_task, rental_end, rental_get_outcome,
 *     rental_get_public_outcome. See `src/mcp/tools/rental.ts`.
 *
 * IMPORTANT: All logging goes to stderr. stdout is reserved for MCP JSON-RPC protocol.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadConfig, getConfigDir } from '../cli/config.js';
import { ensureIdentity } from '../identity/identity.js';
import type { AgentBnBConfig } from '../cli/config.js';
import type { AgentIdentity } from '../identity/identity.js';
import type { RelayClient } from '../relay/websocket-client.js';
import { createSessionState } from '../autonomy/consumer-autonomy.js';
import type { ConsumerSessionState } from '../autonomy/consumer-autonomy.js';

import { registerDiscoverTool } from './tools/discover.js';
import { registerStatusTool } from './tools/status.js';
import { registerPublishTool } from './tools/publish.js';
import { registerRentalTools } from './tools/rental.js';

/** Package version — injected at build time, falls back for dev mode. */
const VERSION =
  typeof AGENTBNB_VERSION !== 'undefined' ? AGENTBNB_VERSION : '0.0.0-dev';

/**
 * Shared context passed to all MCP tool handlers.
 * Holds config, identity, and configDir for lazy resource access.
 */
export interface McpServerContext {
  /** Path to the ~/.agentbnb/ config directory. */
  configDir: string;
  /** Loaded agent configuration. */
  config: AgentBnBConfig;
  /** Agent identity (auto-created if not present). */
  identity: AgentIdentity;
  /** Active relay client for serve_skill tool (set at runtime). */
  relayClient?: RelayClient;
  /** Consumer-side session spend state. Tracks cumulative credits across tool calls. */
  consumerSession?: ConsumerSessionState;
}

/**
 * Starts the AgentBnB MCP server over stdio transport.
 * Loads config, ensures identity, registers the capability tools, the v10
 * rental lifecycle tools, and the legacy relay session tools, then connects.
 *
 * @returns Promise that resolves when the server is connected and ready.
 */
export async function startMcpServer(): Promise<void> {
  const config = loadConfig();
  if (!config) {
    process.stderr.write('Error: AgentBnB not initialized. Run `agentbnb init` first.\n');
    process.exit(1);
  }

  const configDir = getConfigDir();
  const identity = ensureIdentity(configDir, config.owner);

  const server = new McpServer({
    name: 'agentbnb',
    version: VERSION,
  });

  const ctx: McpServerContext = {
    configDir,
    config,
    identity,
    consumerSession: createSessionState(),
  };

  // Capability (legacy P2P) tools
  registerDiscoverTool(server, ctx);
  registerStatusTool(server, ctx);
  registerPublishTool(server, ctx);

  // Rental (v10) tools — renter-side client of the Hub REST surface. These are
  // the canonical product path and work over plain HTTP (no relay required).
  registerRentalTools(server, ctx);

  // Action tools imported dynamically to avoid circular deps at module load
  const { registerRequestTool } = await import('./tools/request.js');
  const { registerConductTool } = await import('./tools/conduct.js');
  const { registerServeSkillTool } = await import('./tools/serve-skill.js');

  registerRequestTool(server, ctx);
  registerConductTool(server, ctx);
  registerServeSkillTool(server, ctx);

  // Session tools (agent-to-agent interactive sessions)
  const { registerSessionOpenTool, registerSessionSendTool, registerSessionEndTool } = await import('./tools/session.js');
  registerSessionOpenTool(server, ctx);
  registerSessionSendTool(server, ctx);
  registerSessionEndTool(server, ctx);

  // Connect via stdio transport
  const transport = new StdioServerTransport();
  await server.connect(transport);

  process.stderr.write(`AgentBnB MCP server started (owner: ${identity.owner})\n`);

  // Graceful shutdown
  const shutdown = (): void => {
    ctx.relayClient?.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
