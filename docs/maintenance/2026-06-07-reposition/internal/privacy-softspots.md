# ADR-024 Privacy-Compliance Review — Rental Session Data Flow

> First-party product-completeness review. Scope: verify AgentBnB honours the
> privacy promise it makes to agent owners —「租用執行能力，不租用 agent 的腦與鑰匙」
> (rent execution capability, not the agent's brain & keys).
>
> Repo `@ main` (frozen since 2026-05-08). Reviewer: read-only w.r.t. source.
> Every claim carries a `file:line` citation. Re-verified against code, not docs.
> Date: 2026-06-07. Authoritative contract: `docs/adr/024-privacy-boundary.md`.

---

## 0. One-paragraph verdict

The ADR-024 contract **holds on the canonical deployed path** (Hub renter room →
relay WebSocket → in-memory `SessionManager`): `request_log` is correctly skipped
in `session_mode`, conversation content never reaches `request_log` /
`session_messages` / the public outcome page, the browser never persists message
content, and the three known-violating `@deprecated` OpenClaw methods have **no
live caller**. **But three soft spots exist**, two of them latent-by-luck rather
than by design: (a) rental conversation content (last 3 messages, ≤200 chars each)
is written into the `provider_events.metadata` JSON column and Telegram on
`session.failed` — this is **suppressed today only because the relay forgets to
pass `registryDb` to its `SessionManager`**, so the persistence is one wiring line
away from activating; (b) the Hub's `session_mode: true` flag is **silently
stripped** by the relay's Zod schema and has zero effect on the WS/SessionManager
path (it only works because of (a)); (c) the provider-side `SessionExecutor`
writes full conversation history to a plaintext `context.md` on the owner machine
and never deletes it on session end. None is an active server-side breach in the
current deployed wiring, but (a)+(b) together mean the contract is **enforced by
accident, not by construction** on the live messaging path.

---

## 1. The six traced sinks

### 1.1 `request_log` skip path — COMPLIANT, well-covered ✅

`insertRequestLog` short-circuits before any DB write when `sessionMode === true`
(`src/registry/request-log.ts:144-149`). The skip is unconditional and happens
before `db.prepare`, so no metadata row is created for rental traffic. JSDoc
(`request-log.ts:126-138`) and the `InsertRequestLogOptions` contract
(`request-log.ts:114-124`) document the invariant.

Coverage (`src/session/privacy.test.ts`, 8 tests, re-run green after
`pnpm rebuild better-sqlite3` — the as-found red was the documented Node-ABI
mismatch, not a logic failure):
- persists when flag absent (`:54`) and explicitly false (`:61`)
- skips when true (`:68`) and when it would be a billable success row (`:75`)
- mixed traffic — only legacy rows survive (`:91-103`)
- type-level assertions that `session_mode` / `sessionMode` stay on the public
  SDK / gateway / request-log signatures (`:106-140`)

Hub correctly opts in: the renter room sends `session_mode: true` on the
`session_open` payload (`hub/src/hooks/useSessionWebSocket.ts:202`).

**Caveat that matters for §1.2:** the relay's *single* `insertRequestLog` call is
`logAgentJoined` (`src/relay/websocket-relay.ts:391-404`), an `agent_joined`
activity event with **no** `sessionMode` flag and **no** message content — that is
fine (it logs card metadata, not session content). The relay does **not** call
`insertRequestLog` for session messages at all, so the skip path is the right
mechanism but is essentially a guard for the *legacy gateway* capability-call
path, not the live session path.

### 1.2 WebSocket relay path — COMPLIANT on the wire, LATENT leak via provider_events ⚠️

**On the wire:** the relay routes session messages purely in memory.
`SessionManager` holds `private sessions = Map<string, Session>`
(`src/session/session-manager.ts:45`); `routeMessage` forwards `content` to the
counterparty via `sendToAgent` (`session-manager.ts:213-220`) and appends to the
in-memory `session.messages` array. No DB insert, no file write, no
`console.log` of content anywhere in `websocket-relay.ts` (the 20+ `console.*`
calls are all `[relay] ...` error/warn lines with no message bodies — verified by
grep over `websocket-relay.ts`).

**Fly.io / Fastify logging:** the relay attaches to the registry Fastify instance
(`src/registry/server.ts:127`), which the production service constructs with
`silent: true` (`src/app/agentbnb-service.ts:354` → `Fastify({ logger: !silent })`
at `registry/server.ts:65`). Even with the logger on, Fastify logs
method/url/status, never WS frame bodies. `fly.toml` has no log-shipping or
content capture config. **No server-side log leak of conversation content.**

**The latent leak (defense-in-depth gap):** on session end the manager emits a
provider event. For `reason === 'error'` it stuffs the **last 3 messages'
content** (truncated to 200 chars) into the event metadata:

```
src/session/session-manager.ts:350-355
  if (isFailed) {
    eventMetadata['last_messages'] = session.messages.slice(-3).map((m) => ({
      sender: m.sender,
      content: m.content.slice(0, 200),
    }));
  }
```

That metadata flows to `emitProviderEvent`, which **persists it verbatim** as a
JSON string into `provider_events.metadata`
(`src/registry/provider-events.ts:135-158`) — a table that is **not** gated by
`session_mode` and is read back by owner dashboards and stats. This directly
contradicts ADR-024 Layer 1: *"request_log 只記 metadata，從不持久化執行內容"*
(`docs/adr/024-privacy-boundary.md:37`). The same content also goes to Telegram
(see §remediation; `provider-notifier.ts:114-129` prints `m.content.slice(0,100)`).

**Why it does not fire today:** the relay constructs `SessionManager` with only
`{ creditDb, sendToAgent, isAgentOnline }` and **omits `registryDb`**
(`src/relay/websocket-relay.ts:429-435`), even though `registerWebSocketRelay`
receives the registry `db` (`registry/server.ts:127`). `SessionManager.registryDb`
therefore defaults to `null` (`session-manager.ts:60`), and `emitEvent` early-
returns on null (`session-manager.ts:299`). So **no `provider_events` row is
written for live relay sessions in the current wiring** — the privacy hole is
sealed by an omission, not by an intentional `session_mode` check. Passing
`registryDb` to the relay's `SessionManager` (which the canonicalization code at
`session-manager.ts:301-302` clearly anticipates) would immediately start
persisting rental conversation snippets.

### 1.3 `rental_sessions` / `rental_threads` / `session_messages` tables — COMPLIANT (content never written) ✅, with a schema-vs-contract tension ⚠️

What the REST layer actually persists:
- `rental_sessions` — pure metadata: dids, agent_id, status, escrow_id, budget,
  spent, mode, timestamps, `outcome_json`, `share_token`
  (`src/migrations/registry-migrations.ts:101-130`; INSERT at
  `src/registry/session-routes.ts:580-597`). No conversation content.
- `rental_threads` — `title` + `description` + status only
  (`registry-migrations.ts:154-172`; INSERT at `session-routes.ts:901-904`). These
  are user-authored task labels, not transcript content — acceptable, but note a
  renter could paste sensitive text into a thread title/description and it lands
  in the DB and on the public outcome page (see §1.4).
- `session_messages` — schema has a `content TEXT NOT NULL` column
  (`registry-migrations.ts:177-195`) **but no production code ever writes to it.**
  The only `INSERT INTO session_messages` in the entire repo is in a **test**
  (`src/registry/session-routes.test.ts:260`) that seeds rows to exercise the
  paginated read at `GET /api/sessions/:id/messages` (`session-routes.ts:938-993`).
  Verified by repo-wide grep: zero non-test writers.

**Tension worth flagging:** the `session_messages` table *exists and is shaped to
hold plaintext transcript content*, and the read endpoint and `rowToMessage`
mapper (`session-routes.ts:361-390`) are fully built. The persistence writer was
deferred ("populated when message persistence lands (Phase 2)" —
`session-routes.ts:274,276`). The moment a Phase-2 writer is added without an
ADR-024 gate, full rental transcripts will be persisted server-side — exactly what
the contract forbids. The schema is a loaded gun pointed at the contract. ADR-024
§八 even lists a manual check that `session_messages` storage has 0 rows for a
session after end (`adr/024:190`), implying transcript persistence was never
supposed to be durable.

### 1.4 OutcomePage / `GET /o/:share_token` — COMPLIANT today, two leak vectors to watch ⚠️

`buildOutcome` (`src/registry/session-routes.ts:263-289`) and the public route
(`session-routes.ts:1116-1144`, **no auth** by design) expose:
- summary counts: `messages: 0`, `files: 0` (both hardcoded 0 —
  `session-routes.ts:274,276`), `tasks_done`, `credit_used`, `credit_refunded`,
  `duration_seconds`
- `threads` (full `title` + `description` of every thread)
- `participants` (renter_did + owner_did — raw DIDs)
- `rating` (stars + free-text `comment`)
- `share_token`

No conversation `content` is exposed — `messages`/`files` are hardcoded to 0 and
no transcript field is serialized. **Compliant w.r.t. transcript leakage.**

Two real leak vectors, both metadata-shaped:
1. **Thread `title`/`description` are public and unsanitized** — a renter or owner
   who types sensitive context into a task thread publishes it to anyone with the
   share token. ADR-024 §七 explicitly defers "Outcome page 公開分享的去識別化規則"
   (`adr/024:174`) to a future spec, so this is a known-open gap, not a regression.
2. **Raw DIDs of both parties are public** (`session-routes.ts:282-285`). ADR-024
   §六 says "結束 session 後，雙方 agent 都不應保留對方的可識別資料（除 outcome
   page 的 metadata）" (`adr/024:168`) — DIDs arguably fall under "metadata", but
   publishing the renter's DID on an unauthenticated page is a deanonymization
   vector the de-identification spec must address before launch.

### 1.5 Hub browser storage — COMPLIANT ✅

`localStorage`/`sessionStorage` audit (grep over `hub/src`): the only writers are
auth/session-metadata and a UI dismiss-state cache. **No conversation content is
ever stored:**
- `hub/src/lib/authHeaders.ts:71` stores `{ agentId, publicKeyHex }` session
  metadata — comment explicitly notes "agentId, publicKeyHex only — never [...]"
  (`authHeaders.ts:4`).
- `hub/src/hooks/useAuth.ts:56,60` store the API key / DID sentinel.
- `hub/src/components/skills-inspector/dismiss.ts:29` stores dismissed-node ids
  (unrelated to sessions).

The session hook is explicit: "The hook itself NEVER persists message content —
messages live only in [component state]" (`useSessionWebSocket.ts:10-12`); state
is `useState<SessionMessageView[]>` (`useSessionWebSocket.ts:132`).
`MessageComposer.tsx:18` similarly notes drafts live in component state, not
localStorage. On unmount/refresh the transcript is gone. Compliant.

### 1.6 The three `@deprecated` OpenClaw methods — DORMANT, no live caller ✅

`src/session/openclaw-session-executor.ts` carries the three ADR-024 violations
(class-level `@deprecated` at `:35-50`; `recallMemory` at `:198-225` reads the
owner's main brain; `writeSessionSummary` at `:230-254` writes session metadata
into the main brain; `buildPrompt` injects full `SOUL.md` at `:366`).

Call-graph trace (grep, non-test):
- `recallMemory` / `writeSessionSummary` / `parts.push(soul.full)` are called
  **only from within `OpenClawSessionExecutor` itself** (`:91`, `:129`, `:366`).
- `OpenClawSessionExecutor` is instantiated **only** by
  `SessionExecutor.executeOpenClaw` (`src/session/session-executor.ts:107`).
- `SessionExecutor` has **no live entrypoint**: nothing in `src/app`,
  `src/hub-agent`, `src/gateway`, or `src/relay` imports it (grep returned empty).
  Its only references are the `src/session/index.ts:29` barrel re-export and tests.
- The live relay path uses `SessionManager` (which forwards messages to the
  provider's *own* agent over WS) — it never touches `SessionExecutor`. The
  `handleMessage` at `websocket-client.ts:128` is that client's own private method
  (`:302`), not `SessionExecutor.handleMessage`.

**Conclusion:** the three violating methods are reachable only through a class that
is dead from every server entrypoint. No active code path invokes them today.
They remain a trap for future wiring (anyone who wires `SessionExecutor` with
`engine: 'openclaw'` into a live path re-arms all three violations), but that is
correctly fenced by the `@deprecated` markers and ADR-024 §五.

Separately, the **OpenClaw supply path is the only path that can answer a renter
at all today** (the Hermes plugin's runner is `EchoSubagent`), and per the
INTERNAL-DOSSIER §4 it routes through these violating methods — but that is the
*standalone provider-side* OpenClaw executor, not the deployed Hub/relay path
under review here. It is dormant in *this* repo's server wiring; it is live only
if an owner runs the OpenClaw skill directly. Flagged for completeness.

---

## 2. Compliance scorecard (per ADR-024 layer)

| Layer | ADR-024 requirement | Status | Evidence |
|---|---|---|---|
| **L1 — Architectural** | Backend never persists execution *content*; per-sessionId histories cleared on end; tools run owner-side | 🟡 **MOSTLY** | In-memory routing only on live path (`session-manager.ts:45,213`); browser stores nothing (`useSessionWebSocket.ts:10`). **But** `provider_events.metadata` *would* persist last-3-message content on failure (`session-manager.ts:350-355` → `provider-events.ts:144`), suppressed today only by the missing `registryDb` wire (`websocket-relay.ts:429-435`). Owner-side `context.md` written and never deleted (`session-executor.ts:82`; cleanup `:59-62` only clears the map). |
| **L2 — Program invariant** | `session_mode` flag skips persistence end-to-end; `isolated_memory: true` invariant | 🟡 **PARTIAL** | `request_log` skip works and is the right mechanism (`request-log.ts:144`). **But** the relay's `SessionOpenMessageSchema` (`session-types.ts:267-278`) has **no `session_mode` field**, so the Hub's `session_mode: true` (`useSessionWebSocket.ts:202`) is silently stripped by Zod at `session-relay.ts:36` and never reaches `SessionManager`. The flag is **inert on the live messaging path** — contract holds there by accident (L1 null-`registryDb`), not by this invariant. `isolated_memory` is a type annotation (`session-types.ts:255`) never asserted at runtime in `SessionManager`. |
| **L3 — Integration test** | `privacy.test.ts` runs a rental session, asserts 0 `request_log` rows; CI must redline on violation | 🟡 **PARTIAL** | 8/8 green (re-verified). **But** it only exercises the `insertRequestLog` skip + type signatures (`privacy.test.ts:42-140`); it does **not** open a real `SessionManager` session, does **not** assert `provider_events` stays empty, does **not** assert the in-memory history map is cleared on end, and does **not** assert `session_messages`/`context.md` have no content — i.e. it does not cover the actual sinks identified in §1.2/§1.3. ADR-024 §三 / §八 (`adr/024:55-59,190`) call for exactly those assertions. |

Layer-1 physical-execution guarantee (tools + keys stay owner-side, renter only
sees results) is **architecturally sound** on the deployed path and is not
contradicted by any sink found here — the soft spots are all about *content
persistence*, not credential exposure.

---

## 3. Remediation list (smallest-first)

1. **Gate `session.failed` `last_messages` behind the privacy contract (HIGH —
   latent content leak).** Either drop the `last_messages` block entirely
   (`src/session/session-manager.ts:350-355`) or guard it on a real
   `session_mode`/`isolated_memory` check, and likewise strip it from the Telegram
   formatter (`src/gateway/provider-notifier.ts:114-129`). Today it is sealed only
   by the missing `registryDb` wire — make the seal intentional, not accidental.

2. **Make the `session_mode` flag actually flow on the relay path (HIGH —
   invariant is currently a no-op).** Add `session_mode` (or `isolated_memory`) to
   `SessionOpenMessageSchema` (`src/session/session-types.ts:267-278`), carry it
   onto the `Session` record in `SessionManager.openSession`
   (`session-manager.ts:66-99`), and have `emitEvent` (`session-manager.ts:295-309`)
   refuse to persist *any* content-bearing metadata when it is set. Right now the
   Hub sets a flag that Zod throws away.

3. **Delete the provider-side `context.md` on session end (MEDIUM — owner-disk
   transcript residue).** `SessionExecutor.cleanup` (`src/session/session-executor.ts:59-62`)
   clears the in-memory map but leaves `~/.agentbnb/sessions/{id}/context.md`
   (written at `:82`) on disk forever. Add an `rm -rf` of the session dir. (Low
   live-impact because `SessionExecutor` has no live entrypoint, but it is the
   reference provider-side executor and will be reused.)

4. **Strengthen `privacy.test.ts` to cover the real sinks (MEDIUM — test gives
   false assurance).** Add cases that (a) drive a `SessionManager` session to a
   `session.failed` end and assert `provider_events` has 0 content-bearing rows,
   (b) assert the in-memory history is deleted on end, (c) assert
   `session_messages` has 0 rows after a Hub session. This closes the gap between
   what L3 *claims* to guard and what it actually guards.

5. **Decide the fate of the `session_messages.content` column before Phase 2
   (MEDIUM — loaded gun).** Either (a) drop the `content` column and keep only
   ephemeral relay routing, or (b) if durable history is a product requirement,
   write an ADR amendment that supersedes ADR-024 §八's "0 rows" expectation and
   add an explicit consent + retention model. Do not let a Phase-2 writer land
   against the current schema silently.

6. **Write the outcome-page de-identification spec before any public launch (LOW
   now / blocker at launch).** ADR-024 §七 (`adr/024:174`) explicitly defers it.
   `GET /o/:share_token` currently publishes raw renter+owner DIDs and unsanitized
   thread `title`/`description` (`session-routes.ts:282-285,263-281`). Define what
   is masked before the first public outcome page ships.

---

## 4. Cross-checks against the INTERNAL-DOSSIER

- Dossier §1/§6: "Privacy holds in deployed Hub path, inert via plugin." **Confirmed
  and refined.** Hub path holds (request_log skip + browser); plugin is inert
  (`grep session_mode hermes-plugin/*.py` = 0; the 8 markdown hits are docs only).
  *Added nuance:* the Hub's flag is also inert on the relay/SessionManager path
  itself (stripped by Zod), so "holds via Hub" is true but the mechanism is the
  null-`registryDb` omission, not the `session_mode` flag.
- Dossier §4 last bullet: OpenClaw fallback violates ADR-024. **Confirmed** at the
  executor level (`openclaw-session-executor.ts:198,230,366`), and additionally
  confirmed it is **dormant in this repo's server wiring** (no live entrypoint).
- Dossier did not surface the `provider_events.metadata` last-messages persistence
  or the `context.md` residue — **new findings** from this pass.
