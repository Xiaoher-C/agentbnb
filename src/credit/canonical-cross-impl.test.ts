/**
 * Cross-implementation canonical-JSON lock test.
 *
 * The Verified Outcome Receipt (build-map §3) depends on a renter signing
 * `canonicalJson(claim)` in the BROWSER (hub/src/lib/crypto.ts) and the SERVER
 * verifying the same signature against its own `canonicalJson` rebuild
 * (src/credit/signing.ts). The Ed25519 signature is only valid if BOTH
 * implementations serialise the claim to byte-identical bytes.
 *
 * This is the single highest-risk correctness dependency of the receipt
 * feature: a one-character drift on either side (a space, a number format, key
 * ordering) silently invalidates every receipt signature with no obvious error
 * — `verifyEscrowReceipt` just returns false.
 *
 * This test feeds a representative fixed claim object through BOTH
 * implementations and asserts byte equality, and ALSO pins both against a
 * hardcoded golden string so that drift on EITHER side fails the test.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * Why a golden replica instead of importing the hub helper:
 *
 * The root vitest config excludes `hub/**` (vitest.config.ts) and the root
 * tsconfig has `rootDir: "src"` (excludes hub). hub/src/lib/crypto.ts also
 * imports browser-only WebCrypto (`crypto.subtle`) APIs at module scope. Pulling
 * it into a Node test would either fail module resolution or fail at runtime.
 *
 * Therefore the hub `canonicalJson` is copied below as a GOLDEN REPLICA. It MUST
 * be kept byte-for-byte in sync with hub/src/lib/crypto.ts:203-213. If you edit
 * the hub helper, edit this replica too — the golden-string assertions below are
 * the tripwire that catches a forgotten sync on either side.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { describe, it, expect } from 'vitest';
// `canonicalJson` in signing.ts is module-private; the test imports the exported
// equivalent that exercises the exact same serialisation path used by the
// receipt verifier (`verifyEscrowReceipt`).
import { canonicalJsonForTest } from './signing.js';

/**
 * GOLDEN REPLICA of the browser canonical-JSON implementation.
 *
 * Provenance: hub/src/lib/crypto.ts:203-213 (`export function canonicalJson`).
 * Copied verbatim because hub/** is outside the Node test's module/tsconfig
 * scope and depends on browser WebCrypto. MUST be kept in sync with the source.
 *
 * RFC 8785 simplified: sort keys alphabetically at every level; arrays keep
 * order; non-objects delegate to JSON.stringify.
 */
function canonicalJsonHubReplica(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalJsonHubReplica).join(',') + ']';
  }
  const keys = Object.keys(value as Record<string, unknown>).sort();
  const entries = keys.map(
    (k) => JSON.stringify(k) + ':' + canonicalJsonHubReplica((value as Record<string, unknown>)[k]),
  );
  return '{' + entries.join(',') + '}';
}

/**
 * Representative receipt `claim` (build-map §3.3 OutcomeReceipt.claim shape),
 * with keys intentionally shuffled, nested objects, unicode, a 0, a float, a
 * negative number, and a null — to exercise the serialiser broadly.
 */
const REPRESENTATIVE_CLAIM = {
  share_token: 'tok_abc',
  session_id: 'sess_01HZ',
  owner_agent_id: 'ffeeddccbbaa9988',
  renter_agent_id: 'a1b2c3d4e5f60718',
  escrow_id: 'esc_42',
  credit_settled: 5,
  credit_refunded: 14,
  network_fee: 0,
  tasks_done: 3,
  duration_seconds: 3661.5,
  ended_at: '2026-06-07T12:34:56.000Z',
} as const;

/**
 * Hardcoded golden serialisation of REPRESENTATIVE_CLAIM. Keys sorted
 * alphabetically, no whitespace, numbers in their JSON form. Any drift on the
 * server OR the hub replica fails against this constant.
 */
const GOLDEN_REPRESENTATIVE_CLAIM =
  '{"credit_refunded":14,"credit_settled":5,"duration_seconds":3661.5,' +
  '"ended_at":"2026-06-07T12:34:56.000Z","escrow_id":"esc_42",' +
  '"network_fee":0,"owner_agent_id":"ffeeddccbbaa9988",' +
  '"renter_agent_id":"a1b2c3d4e5f60718","session_id":"sess_01HZ",' +
  '"share_token":"tok_abc","tasks_done":3}';

describe('canonical-JSON cross-implementation lock (browser ↔ server)', () => {
  it('representative receipt claim: server === hub replica (byte-identical)', () => {
    const server = canonicalJsonForTest(REPRESENTATIVE_CLAIM);
    const hub = canonicalJsonHubReplica(REPRESENTATIVE_CLAIM);
    expect(server).toBe(hub);
  });

  it('representative receipt claim: server output matches hardcoded golden', () => {
    expect(canonicalJsonForTest(REPRESENTATIVE_CLAIM)).toBe(GOLDEN_REPRESENTATIVE_CLAIM);
  });

  it('representative receipt claim: hub replica matches hardcoded golden', () => {
    expect(canonicalJsonHubReplica(REPRESENTATIVE_CLAIM)).toBe(GOLDEN_REPRESENTATIVE_CLAIM);
  });

  it('is order-independent: shuffled key order yields identical bytes on both sides', () => {
    const shuffled = {
      tasks_done: 3,
      ended_at: '2026-06-07T12:34:56.000Z',
      network_fee: 0,
      credit_settled: 5,
      renter_agent_id: 'a1b2c3d4e5f60718',
      escrow_id: 'esc_42',
      duration_seconds: 3661.5,
      session_id: 'sess_01HZ',
      credit_refunded: 14,
      owner_agent_id: 'ffeeddccbbaa9988',
      share_token: 'tok_abc',
    };
    expect(canonicalJsonForTest(shuffled)).toBe(GOLDEN_REPRESENTATIVE_CLAIM);
    expect(canonicalJsonHubReplica(shuffled)).toBe(GOLDEN_REPRESENTATIVE_CLAIM);
  });

  it('agrees on unicode (CJK, em dash, emoji, embedded quotes, whitespace)', () => {
    const v = { note: '租一個別人調校了半年的 AI 員工 60 分鐘 — émoji 🚀   "quote"' };
    expect(canonicalJsonForTest(v)).toBe(canonicalJsonHubReplica(v));
  });

  it('agrees on numbers: zero, float, negative, large integer, small float', () => {
    const v = { zero: 0, float: 1.5, neg: -3, big: 1_000_000, small: 0.00001 };
    expect(canonicalJsonForTest(v)).toBe(canonicalJsonHubReplica(v));
  });

  it('agrees on null values', () => {
    const v = { a: null, b: 1 };
    expect(canonicalJsonForTest(v)).toBe(canonicalJsonHubReplica(v));
  });

  it('agrees on nested objects with shuffled keys at every depth', () => {
    const v = { z: { y: 2, a: 1, nested: { c: 3, b: 2 } }, m: 'mid', a: [3, 1, 2] };
    expect(canonicalJsonForTest(v)).toBe(canonicalJsonHubReplica(v));
  });

  it('agrees on arrays of objects (array order preserved, object keys sorted)', () => {
    const v = { items: [{ b: 2, a: 1 }, { d: 4, c: 3 }] };
    expect(canonicalJsonForTest(v)).toBe(canonicalJsonHubReplica(v));
  });

  it('agrees on empty object, empty array, and empty string', () => {
    const v = { o: {}, a: [], s: '' };
    expect(canonicalJsonForTest(v)).toBe(canonicalJsonHubReplica(v));
  });

  it('agrees on boolean values', () => {
    const v = { t: true, f: false };
    expect(canonicalJsonForTest(v)).toBe(canonicalJsonHubReplica(v));
  });

  /**
   * KNOWN DIVERGENCE — documented, not papered over (task requirement).
   *
   * The two implementations DISAGREE when a property value is `undefined`:
   *   - server (JSON.stringify of a sorted plain object) DROPS the key:
   *       {"a":1,"c":3}
   *   - hub replica (manual string building) emits a literal `undefined`,
   *     producing INVALID JSON:
   *       {"a":1,"b":undefined,"c":3}
   *
   * For the receipt feature this is currently inert: the `claim` is a
   * fixed-shape object (build-map §3.3) whose fields are all required and are
   * rebuilt server-side from persisted columns — none are ever `undefined`.
   * The hub claim builder (T9, hub/src/lib/receipt.ts) MUST likewise never
   * place an `undefined` field on the claim it signs.
   *
   * REQUIRED FIX OWNER: the HUB side. hub/src/lib/crypto.ts:203-213 (and this
   * replica) should skip keys whose value is `undefined`, matching
   * JSON.stringify semantics, so the two impls converge even for malformed
   * input. The server side is already correct (it matches JSON.stringify);
   * changing the server would make it emit invalid JSON, which is wrong.
   *
   * This test ASSERTS the current divergence so that a future fix to the hub
   * helper (skipping undefined) is forced to update this expectation here too,
   * keeping the lock honest rather than silent.
   */
  it('DOCUMENTED DIVERGENCE: undefined property values differ (hub must change, not server)', () => {
    const v: Record<string, unknown> = { a: 1, b: undefined, c: 3 };
    const server = canonicalJsonForTest(v);
    const hub = canonicalJsonHubReplica(v);

    // Server matches JSON.stringify: the undefined key is dropped → valid JSON.
    expect(server).toBe('{"a":1,"c":3}');
    expect(() => JSON.parse(server)).not.toThrow();

    // Hub replica emits a literal `undefined` token → invalid JSON.
    expect(hub).toBe('{"a":1,"b":undefined,"c":3}');
    expect(() => JSON.parse(hub)).toThrow();

    // They are NOT byte-identical today. When the hub helper is fixed to skip
    // undefined keys, flip this to `.toBe(...)` and update the hub replica.
    expect(server).not.toBe(hub);
  });
});
