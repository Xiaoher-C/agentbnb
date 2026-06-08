/**
 * Renter-side Hub REST client for the AgentBnB MCP rental tools.
 *
 * The MCP server runs on the RENTER's machine with the renter's local Ed25519
 * key (loaded from the same `~/.agentbnb` config dir the publish/request tools
 * use). This module is the single place that:
 *
 *   - resolves the local renter identity (agentId + hex public key + private key)
 *   - signs registry REST calls with the canonical Ed25519 scheme
 *     (`signRequest` — the exact headers `identity-auth.ts` verifies, where the
 *     signed `path` MUST equal `request.url`)
 *   - performs timeout-guarded `fetch` calls and parses the JSON envelope
 *
 * It targets the REST surface (`src/registry/session-routes.ts`) for the rental
 * lifecycle, NOT the relay — the relay is the live-message transport (Track A),
 * the REST surface is the lifecycle + money loop.
 *
 * ADR-024: these calls only ever carry boundary metadata. The renter co-signs a
 * content-free receipt `claim`; no conversation content is sent or stored here.
 */

import { loadOrRepairIdentity } from '../../identity/identity.js';
import { signRequest } from '../../registry/identity-auth.js';
import type { McpServerContext } from '../server.js';

/** Default per-request timeout for Hub REST calls (matches registry-credit-ledger). */
const HTTP_TIMEOUT_MS = 10_000;

/**
 * The resolved renter identity used to sign rental REST calls.
 */
export interface RenterIdentity {
  /** Canonical 16-hex agentId (what the registry binds the session renter to). */
  agentId: string;
  /** Hex-encoded Ed25519 public key (SPKI/DER), as the headers/receipt expect. */
  publicKeyHex: string;
  /** DER-encoded Ed25519 private key (PKCS8). */
  privateKey: Buffer;
}

/**
 * A normalized result from a Hub REST call.
 *
 * `ok` mirrors the HTTP 2xx status; `status` is the raw code; `body` is the
 * parsed JSON (or `{ error }` shape on a non-2xx the server produced).
 */
export interface HubResponse<T = unknown> {
  ok: boolean;
  status: number;
  body: T;
}

/**
 * Error thrown when the local renter identity cannot be resolved.
 *
 * Callers convert this into the agent-native JSON error envelope so the MCP tool
 * never throws across the protocol boundary.
 */
export class RentalIdentityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RentalIdentityError';
  }
}

/**
 * Resolves the local renter identity from the MCP server's config directory.
 *
 * Reuses {@link loadOrRepairIdentity} — the same self-healing loader the
 * `agentbnb_request` tool uses to mint signed/UCAN calls — so the rental tools
 * sign with the agent's real on-disk key rather than a separate code path. The
 * private key is read fresh from disk and never cached on the context.
 *
 * @param ctx - Shared MCP server context (provides `configDir` + `config.owner`).
 * @returns The renter's agentId, hex public key, and private key.
 * @throws {RentalIdentityError} when key material is missing or unreadable.
 */
export function resolveRenterIdentity(ctx: McpServerContext): RenterIdentity {
  try {
    const { identity, keys } = loadOrRepairIdentity(ctx.configDir, ctx.config.owner);
    return {
      agentId: identity.agent_id,
      publicKeyHex: identity.public_key,
      privateKey: keys.privateKey,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    throw new RentalIdentityError(
      `Cannot load local renter identity from ${ctx.configDir}: ${message}. Run \`agentbnb init\` first.`,
    );
  }
}

/**
 * Returns the configured registry base URL with any trailing slash stripped.
 *
 * @param ctx - Shared MCP server context.
 * @returns The registry base URL, or `null` when no registry is configured.
 */
export function registryBaseUrl(ctx: McpServerContext): string | null {
  const registry = ctx.config.registry;
  if (!registry) return null;
  return registry.replace(/\/$/, '');
}

/**
 * Makes a signed request to the Hub REST surface.
 *
 * Signs `path` + `body` with the renter key (canonical Ed25519 scheme), so the
 * server's `tryVerifyIdentity` binds the call to the renter. The signed `path`
 * MUST be exactly what the server sees as `request.url` — for GETs with a query
 * string the caller passes the full `path?query` here.
 *
 * Never throws on a non-2xx response — returns `{ ok:false, status, body }` so
 * the caller surfaces the server error in the tool envelope. Throws only on a
 * network/timeout failure (so the tool can report unreachable-registry).
 *
 * @param identity - Resolved renter identity (signer).
 * @param baseUrl - Registry base URL (no trailing slash).
 * @param method - HTTP method.
 * @param path - Request path including any query string (signed verbatim).
 * @param body - JSON body for POST/PUT; pass `null` (or omit) for GET.
 * @returns Normalized {@link HubResponse}.
 */
export async function signedRequest<T = unknown>(
  identity: RenterIdentity,
  baseUrl: string,
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
): Promise<HubResponse<T>> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), HTTP_TIMEOUT_MS);

  try {
    const signedBody = method === 'GET' ? null : (body ?? null);
    const authHeaders = signRequest(
      method,
      path,
      signedBody,
      identity.privateKey,
      identity.publicKeyHex,
    );
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...authHeaders,
    };

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: method === 'GET' ? undefined : JSON.stringify(signedBody),
      signal: controller.signal,
    });

    const parsed = await parseJsonBody<T>(res);
    return { ok: res.ok, status: res.status, body: parsed };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Makes an UNSIGNED GET to a public Hub endpoint (e.g. `/o/:share_token`).
 *
 * The public outcome page requires no auth (and intentionally redacts content
 * per ADR-024), so this path does not load or use any key material.
 *
 * @param baseUrl - Registry base URL (no trailing slash).
 * @param path - Request path including any query string.
 * @returns Normalized {@link HubResponse}.
 */
export async function publicGet<T = unknown>(
  baseUrl: string,
  path: string,
): Promise<HubResponse<T>> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), HTTP_TIMEOUT_MS);

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const parsed = await parseJsonBody<T>(res);
    return { ok: res.ok, status: res.status, body: parsed };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Parses a fetch Response body as JSON, tolerating empty/non-JSON bodies.
 *
 * @param res - The fetch response.
 * @returns The parsed body, or an `{ error }` fallback when the body is not JSON.
 */
async function parseJsonBody<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text) {
    return {} as T;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    return { error: text } as unknown as T;
  }
}
