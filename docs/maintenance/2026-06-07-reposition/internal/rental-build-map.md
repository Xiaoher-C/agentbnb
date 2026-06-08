# Rental-Session Money Loop — Build Map (2026-06-07)

> Precise feature-completion map for finishing the rental-session money loop.
> Scope: connect REST rental lifecycle to the credit escrow ledger, fix the
> Issue #93 settlement split, enforce participant identity on the rental routes,
> and add the Verified Outcome Receipt. Every claim carries a `file:line`.
> Ground truth: `docs/maintenance/2026-06-07-reposition/INTERNAL-DOSSIER.md`.
> Repo `@ main = 8401140`.

---

## 0. The defect in one diagram

There are **two parallel session systems** and only one of them touches money — wrongly:

```
RENTER (Hub)                           BACKEND
────────────                           ───────
RentSessionModal.handleConfirm
  POST /api/sessions  ───────────────► session-routes.ts:556
                                         INSERT rental_sessions (escrow_id=NULL, spent_credits=0)
                                         ❌ NO holdEscrow — ledger untouched

SessionRoom.endSessionAndNavigate
  (1) ws.endSession('completed') ─────► relay → SessionManager.escrow.settle()
                                         session-manager.ts:325 → session-escrow.ts:48
                                         ❌ settles FULL budget to provider (Issue #93)
                                            ONLY if a legacy WS escrow was ever held
  (2) POST /api/sessions/:id/end ─────► session-routes.ts:741
                                         buildOutcome() reports spent_credits=0,
                                         credit_refunded = budget - 0 = full budget
                                         (session-routes.ts:277-278)
                                         ❌ pure arithmetic on a column never written
```

Net renter-visible result today: the Outcome Page claims a full refund
(`session-routes.ts:278`) while the legacy relay path, if it ran, already paid
the provider the **entire** escrow (`session-escrow.ts:56-62`). The REST lifecycle
— the canonical UI per ADR-023 — **never holds, never debits, never settles**.
`session-routes.ts` imports no credit module (verified: no `escrow`/`ledger`
import in the file's imports, lines 1-20).

The fix is to make the REST lifecycle the single source of truth for money and
delete the money responsibility from the legacy WS path for rental sessions.

---

## 1. Connecting the REST lifecycle to the escrow ledger

### 1.1 What already exists (reuse, do not rebuild)

| Building block | Location | Reuse for |
|---|---|---|
| `holdEscrow(db, owner, amount, cardId)` | `src/credit/escrow.ts:117` | hold on session create |
| `settleEscrow(db, escrowId, recipient)` | `src/credit/escrow.ts:209` | settles **full** amount + 5% fee + bonus |
| `releaseEscrow(db, escrowId)` | `src/credit/escrow.ts:299` | full refund to renter |
| 5% network fee split | `src/credit/escrow.ts:222-223` | keep; applies to provider share only |
| `EscrowStatus` lifecycle + `assertEscrowCanFinalize` | `src/credit/escrow.ts:14-103` | guards double-settle |
| `SessionEscrow` wrapper (in-memory `spent` tracking) | `src/session/session-escrow.ts:13` | **do not reuse for REST** — in-memory map dies on process restart and is the home of the #93 bug; the REST path persists `spent_credits` in the DB instead |
| credit DB plumbed into registry server | `src/registry/server.ts:40` (`opts.creditDb?`), `:237/:243/:266` (passed to other plugins) | pass to `sessionRoutesPlugin` |

The crypto/ledger substrate is genuinely ~70% there. The missing 30% is the
part where money moves correctly — exactly as the e-slice audit said.

### 1.2 The one new ledger primitive: partial settle

`settleEscrow` settles the **full** `escrow.amount` (`escrow.ts:222-223`). There
is **no** partial-settle primitive anywhere in `src/` (verified: grep for
`settleEscrowAmount|settlePartial|partialSettle|settleAndRefund` returns empty).
The promised behavior — "settle the spent portion to provider, refund the
remainder to renter" — requires a new function.

**New function** in `src/credit/escrow.ts`:

```ts
export function settleEscrowPartial(
  db: Database.Database,
  escrowId: string,
  recipientOwner: string,
  spentAmount: number,   // clamp to [0, escrow.amount]
): { settled: number; refunded: number; fee: number }
```

Behavior, in a single `db.transaction`, mirroring `settleEscrow` (`escrow.ts:217-285`):
- Load + `assertEscrowCanFinalize` (`escrow.ts:218-219`).
- `const spent = Math.max(0, Math.min(spentAmount, escrow.amount))`.
- If `spent === 0`: delegate to the release path (status `released`, full refund,
  `refund` txn) — identical to `releaseEscrow` (`escrow.ts:299-323`).
- Else:
  - `fee = Math.floor(spent * NETWORK_FEE_RATE)`; `providerAmount = spent - fee`
    — fee charged on the **spent** portion only, not the held budget.
  - Credit provider `providerAmount`, treasury `fee` (reuse `escrow.ts:226-245`).
  - `refund = escrow.amount - spent`; if `refund > 0` credit it back to
    `escrow.owner` with a `refund` txn (reuse `escrow.ts:307-319`).
  - Provider bonus computed on `providerAmount`, not full budget (`escrow.ts:257-277`).
  - Status → `settled`; `settlement` txn logs `providerAmount`; `recordSuccessfulHire`.

**Why a new function, not a fix to `settleEscrow`**: 9 other call sites depend on
`settleEscrow` settling the full amount (relay/conductor cross-machine paths —
`relay-credit.ts:114`, `relay-escrow.ts:161`). Changing its semantics would be a
silent behavior change across the protocol. Add the partial variant; leave
`settleEscrow` alone.

### 1.3 Integration points in `session-routes.ts`, route by route

The registry DB and credit DB must both reach the plugin. Add `creditDb?:
Database.Database` to `SessionRoutesOptions` (`session-routes.ts:35-44`) and pass
`opts.creditDb` at `server.ts:272`.

**A. Create → hold.** `POST /api/sessions` handler (`session-routes.ts:574-605`).
After the `INSERT` (line 586), if `creditDb` is present:
- Resolve the renter's credit owner (see §2.4 on the DID↔owner mapping) and call
  `holdEscrow(creditDb, renterOwner, budget_credits, agent_id)`.
- On `INSUFFICIENT_CREDITS` (`escrow.ts:148`) → return **402** (the Hub already
  handles 402: `RentSessionModal.tsx:177`). Roll back the `rental_sessions` row,
  or hold **before** the INSERT and store the returned `escrow_id` in the row
  (preferred: hold first, then INSERT with `escrow_id` non-NULL, so a held
  escrow never orphans). The migration already has the `escrow_id` column
  (`registry-migrations.ts:110`).
- Set status `'active'` and `started_at = now` once the escrow holds (it is the
  budget commitment moment).

**B. Per-thread / per-message spend → record `spent_credits`.** The REST path must
persist spend in the DB column, not an in-memory map. Two options, pick one:
- *(MVP, recommended)* **Per-thread-completion charge.** In
  `POST /api/sessions/:id/threads/:tid/complete` (`session-routes.ts:910-936`),
  increment `rental_sessions.spent_credits` by a per-task rate (config-driven,
  `DEFAULT_SESSION_CONFIG.pricing`, `session-types.ts:51-75`), clamped to
  `budget_credits`. This makes "tasks done" the unit of spend — aligns with the
  Outcome Page's `tasks_done` (`session-routes.ts:275`) and the rental pitch.
- *(Fuller)* **Per-message charge from the relay.** When the relay persists a
  message under `session_mode`, have it `UPDATE rental_sessions SET spent_credits
  = spent_credits + rate`. Heavier; couples relay to the rental table. Defer to v1.1.

Either way, **`spent_credits` becomes a persisted DB column** so a process restart
cannot lose it (the root cause of #93's in-memory boolean collapse,
`session-escrow.ts:56-62`).

**C. End → settle + refund (the #93 fix).** `POST /api/sessions/:id/end`
(`session-routes.ts:760-791`). Inside the same flow that flips status to `closed`:
- Read `escrow_id` and `spent_credits` from the row (`session-routes.ts:764-766`).
- If `creditDb` and `escrow_id`:
  `settleEscrowPartial(creditDb, escrow_id, ownerCreditOwner, spent_credits)`.
- The returned `{ settled, refunded }` is the **truth** for the outcome page —
  pass it into `buildOutcome` instead of the current arithmetic
  (`session-routes.ts:277-278`).
- Wrap status flip + settle so a settle failure does not leave a half-closed
  session. Status `'settled'` (the schema allows it, `registry-migrations.ts:109`)
  rather than `'closed'` once money is finalized.

**D. `buildOutcome` truthfulness.** `buildOutcome` (`session-routes.ts:263-289`)
currently computes `credit_refunded = budget - spent` as arithmetic on an
unwritten column (`:278`). After (B)+(C) this reads the real persisted
`spent_credits` and the actual `refunded` from `settleEscrowPartial`. Replace
lines 277-278 with the settle result. `messages` and `files` (`:274,:276`) can
stay 0 until message/file counts are wired (out of scope for the money loop).

**E. Idempotency.** `assertEscrowCanFinalize` (`escrow.ts:88-103`) already throws
`ESCROW_ALREADY_SETTLED` on a second settle; the `/end` handler already 409s on
already-ended (`session-routes.ts:770-772`). Keep both — the 409 short-circuits
before settle is attempted.

**F. Kill the dual-settle.** `SessionRoom.endSessionAndNavigate`
(`hub/src/pages/SessionRoom.tsx:180-209`) calls **both** `ws.endSession()` (legacy
relay settle) **and** `POST /end`. Once REST owns settlement, the WS
`endSession` must **not** settle escrow for rental sessions. Either:
- gate `SessionManager`'s settle so rental (`session_mode`) sessions skip the
  ledger entirely (`session-manager.ts:325-327`), or
- stop opening a legacy WS escrow for rental sessions at all
  (`session-manager.ts:80`).

This is the dossier's "partially and dangerously connected" defect (§3,
e-slice claim 2). Leaving both paths live means double settlement.

### 1.4 The test that codifies the bug must be rewritten

`src/session/session.test.ts:69-77` asserts the **buggy** behavior: deduct 6 of
20, expect provider to receive `20*0.95*2 = 38` (full budget settled). This green
test is the "false assurance on the core monetary path" (dossier §2). It must be
changed to assert the **correct** split: with spent=6, provider receives
`floor(6*0.95)=5` (×bonus), renter is refunded `20-6=14`. If `SessionEscrow.settle`
is retained for the legacy path, fix it to call `settleEscrowPartial`; otherwise
delete `SessionEscrow` and retarget its tests at the REST flow.

---

## 2. Participant-identity enforcement on the rental routes

### 2.1 The two existing tiers (both inadequate)

- `extractCallerDid` (`session-routes.ts:314-329`) reads a **plain, unsigned**
  `x-agent-did` / `x-agent-id` header or a `Bearer <did>`. No signature is
  verified — fully spoofable (dossier §3, e-slice claim 1).
- `requireParticipant` (`session-routes.ts:336-359`) calls `extractCallerDid`
  then compares against `renter_did`/`owner_did`. Used only by `/messages`,
  `/files` GET, `/files` POST (`session-routes.ts:958,1008,1089`). The other
  endpoints have **zero** identity check.

### 2.2 The drop-in verifier that already exists

`tryVerifyIdentity(request, { agentDb })` in
`src/registry/identity-auth.ts:293-358` performs full Ed25519 verification:
header presence, 5-min timestamp window (`:312-315`), key-encoding validation
(`:317`), `agentId === deriveAgentId(publicKeyHex)` binding (`:321-329`),
optional known-agent key-drift check (`:338-341`), and canonical-JSON signature
verify (`:343-355`). It returns `{ valid, agentId, publicKey }` and does **not**
send a 401 (caller decides) — exactly the shape needed here. It is used by 5
other route files (`card-routes.ts:423`, `batch-routes.ts:110`,
`identity-routes.ts:298`, `owner-routes.ts:106`, plus `credit-routes.ts:209` via
the blocking `identityAuthPlugin`) but **never imported by `session-routes.ts`**.

The Hub already signs every `authedFetch` with the matching headers
(`hub/src/lib/authHeaders.ts:122-158`, `signRequest` →
`X-Agent-Id/PublicKey/Signature/Timestamp`), and `RentSessionModal` /
`SessionRoom` already use `authedFetch` (`RentSessionModal.tsx:162`,
`SessionRoom.tsx:89,156,169,186`). So **the wire format already matches** — the
backend just isn't verifying it.

### 2.3 New helper to replace the spoofable pair

Replace `extractCallerDid` + the inner check of `requireParticipant` with a
signature-verifying helper in `session-routes.ts`:

```ts
async function requireVerifiedParticipant(
  db, creditDb?, request, reply, sessionId,
): Promise<{ row: RentalSessionRow; callerAgentId: string } | null>
```

- `const auth = await tryVerifyIdentity(request, { agentDb: db });`
  if `!auth.valid` → `reply.code(401)`; return null.
- Load the session row (404 if missing).
- Compare `auth.agentId` (canonical 16-hex) against the session's participant
  identities (see §2.4) → 403 if neither.

### 2.4 The DID ↔ agentId mapping wrinkle (must resolve before enforcement works)

This is the non-obvious blocker. The columns are named `*_did` but the values are
**not** uniform:
- **Renter side**: Hub stores `renter_did = session.agentId` — the canonical
  16-hex agentId (`hub/src/components/RentSessionModal.tsx:136,166`), which equals
  what `tryVerifyIdentity` returns (`identity-auth.ts:357`). ✅ Direct compare works.
- **Owner side**: Hub stores `owner_did = agent.owner_did`, sourced from
  `profile.owner` (`hub/src/hooks/useRentableAgents.ts:150`), i.e. the
  capability-card `owner` string (`agent-routes.ts:273`) — a **display/owner name**,
  not necessarily a derived 16-hex agentId. The provider authenticating via
  `tryVerifyIdentity` presents their 16-hex `agentId`, which will **not** equal a
  display-name `owner_did`. ❌ Naive `auth.agentId === row.owner_did` will 403 the
  legitimate owner.

**Resolution** (one of):
1. At create time, resolve `owner_did` to the owner's canonical agentId via
   `lookupAgent` / `lookupAgentByOwner` (`src/identity/agent-identity.ts:122,141`)
   and store the 16-hex in the row, OR
2. In `requireVerifiedParticipant`, when the caller is the owner side, look up the
   owner's agentId from the agents table and compare to `auth.agentId`,
   tolerating both the display-name and the derived form (the same
   double-lookup pattern `owner-routes.ts:111-113` already uses:
   `getHubIdentityByAgentId(db, id) ?? getHubIdentityByAgentId(db, 'agent-'+id)`).

Option 1 is cleaner (store canonical identity once); do it in the create handler
alongside the escrow hold. Apply `canonicalizeAgentId` (`identity.ts:127`) on
both sides defensively.

### 2.5 Route-by-route enforcement table

| Route | File:line | Today | Apply | Who may call |
|---|---|---|---|---|
| `POST /api/sessions` | `:556` | none | `tryVerifyIdentity`; force `renter_did = auth.agentId` (do **not** trust body) | any authed renter (self) |
| `GET /api/sessions/:id` | `:721` | none | `requireVerifiedParticipant` | renter or owner |
| `POST /api/sessions/:id/end` | `:741` | none | `requireVerifiedParticipant` | renter or owner |
| `GET /api/sessions/:id/outcome` | `:794` | none (summary says "auth required" but isn't) | `requireVerifiedParticipant` | renter or owner |
| `POST /api/sessions/:id/rating` | `:825` | none; trusts `rater_did` from body | `requireVerifiedParticipant`; force `rater_did = auth.agentId`, require caller `=== renter_did` | renter only |
| `POST /api/sessions/:id/threads` | `:870` | none | `requireVerifiedParticipant` | renter or owner |
| `POST /api/sessions/:id/threads/:tid/complete` | `:910` | none; **also ignores `:id`** (`:924`) | `requireVerifiedParticipant`; **add `AND session_id = :id`** to the UPDATE (`:926-930`) | renter or owner |
| `GET /api/sessions/:id/messages` | `:938` | `requireParticipant` (spoofable) | upgrade to `requireVerifiedParticipant` | renter or owner |
| `POST /api/sessions/:id/files` | `:996` | `requireParticipant` (spoofable) | upgrade | renter or owner |
| `GET /api/sessions/:id/files/:file_id` | `:1073` | `requireParticipant` (spoofable) | upgrade | renter or owner |
| `GET /api/sessions/list` | `:610` | `extractCallerDid` (spoofable scope) | upgrade to verified caller scoping | self only |
| `GET /o/:share_token` | `:1116` | none — **intentional** | **leave public** (ADR-024; `:522`,`:1116` say so) | anyone with token |

Two bonus correctness fixes fall out of this pass:
- **thread-complete cross-session bug** (`session-routes.ts:924`): the handler
  reads only `:tid` and never `:id`, so any thread in any session is completable
  by anyone, inflating `tasks_done` on **public** Outcome Pages
  (`session-routes.ts:275`). Add the `session_id` predicate to the UPDATE.
- **rating spoofing** (`session-routes.ts:846-864`): `rater_did` comes from the
  body and is written verbatim to `rated_agent_id` reputation data; bind it to
  the verified caller.

`GET /o/:share_token` stays public **by design** — it is the virality/portfolio
surface (CLAUDE.md three primitives, ADR-024). It must continue to expose **only**
boundary metadata, never conversation content (it already does:
`buildOutcome` returns counts + threads + rating, no message bodies).

---

## 3. Verified Outcome Receipt

### 3.1 Goal

Let the **renter co-sign** the boundary metadata of a finished session — payment
made, threads completed, escrow settled — producing a tamper-evident receipt
embedded in the public Outcome Page. This converts the Outcome Page from
"platform-asserted" to "renter-attested", which is the trust differentiator for
the rental product. Per ADR-024 the receipt covers **boundary facts only, never
conversation content**.

### 3.2 Crypto building blocks (all present — reuse exactly)

| Need | Backend | Hub (browser) |
|---|---|---|
| Ed25519 sign | `signEscrowReceipt(data, privKey)` → base64url, `src/credit/signing.ts:110` | `signPayload(privKey, payload)` → base64url, `hub/src/lib/crypto.ts:191` |
| Ed25519 verify | `verifyEscrowReceipt(data, sig, pubKeyDER)` → bool, `src/credit/signing.ts:126` | n/a (verification server-side) |
| Canonical JSON | `canonicalJson` (sorted keys), `signing.ts:72-100` | `canonicalJson`, `crypto.ts:203-213` (already documented to match server) |
| Identity / agentId | `deriveAgentId(pubKeyHex)`, `src/identity/identity.ts:106`; DID doc builders in `src/identity/did.ts` | in-memory key via `getHubPrivateKey()`, `authHeaders.ts:60`; pubKeyHex in `HubSession`, `authHeaders.ts:30` |

Note (dossier §3 correction): the signing primitive lives in
**`src/credit/signing.ts`**, not `src/identity/`. The two canonical-JSON
implementations (`signing.ts:72` and `crypto.ts:203`) already claim to match;
add a cross-impl test (§3.6) to lock that, because the receipt's signature
validity depends entirely on byte-identical canonicalization across browser and
server.

### 3.3 Receipt schema

New type in `src/session/session-types.ts` (next to `OutcomePage`, `:166-181`):

```ts
export interface OutcomeReceipt {
  /** What is being attested — boundary facts ONLY (ADR-024). */
  claim: {
    session_id: string;
    share_token: string;
    renter_agent_id: string;     // canonical 16-hex
    owner_agent_id: string;      // canonical 16-hex
    escrow_id: string;
    credit_settled: number;      // to provider, net (from settleEscrowPartial)
    credit_refunded: number;     // to renter
    network_fee: number;
    tasks_done: number;
    duration_seconds: number;
    ended_at: string;            // ISO 8601
  };
  /** Renter's Ed25519 public key (hex SPKI), for offline verification. */
  renter_public_key: string;
  /** base64url Ed25519 signature over canonicalJson(claim). */
  renter_signature: string;
  signed_at: string;
}
```

Add `receipt: OutcomeReceipt | null` to `OutcomePage` (`session-types.ts:167-181`)
so the public page can render it.

**Explicitly excluded** (ADR-024): no message content, no thread descriptions, no
file contents, no `RENTAL.md`/persona. The `claim` is a metadata digest only.

### 3.4 Storage

New migration appended to `registryMigrations` (append-only; runner skips applied
keys, `src/migrations/runner.ts:36-46`). Either a new column on `rental_sessions`
(`receipt_json TEXT`) or a `rental_receipts` table keyed by `session_id`. Column
is simpler and matches the existing `outcome_json` pattern
(`registry-migrations.ts:119`). Add `receipt_json TEXT` via
`ALTER TABLE rental_sessions ADD COLUMN receipt_json TEXT` in a new migration
block (do **not** edit the existing `rental_sessions_create` block —
runner is keyed by migration `key`).

### 3.5 Endpoint

New route in `session-routes.ts`:

```
POST /api/sessions/:id/receipt   (verified renter only)
```

Handler:
- `requireVerifiedParticipant`; require caller `=== renter_did`.
- 409 unless the session is ended (`status in ('closed','settled')`) — the receipt
  attests *settled* facts.
- Rebuild the canonical `claim` server-side from the **persisted** row
  (`spent_credits`, escrow result, threads), NOT from the request body — the
  client only submits `renter_signature` + `renter_public_key`.
- Re-derive `renter_agent_id = deriveAgentId(renter_public_key)`
  (`identity.ts:106`) and assert it equals `auth.agentId` — binds the receipt to
  the authenticated renter.
- Verify the signature with `verifyEscrowReceipt(claim, renter_signature,
  Buffer.from(renter_public_key,'hex'))` (`signing.ts:126`) before persisting —
  reject 400 on mismatch so an invalid receipt can never be stored.
- Persist to `receipt_json`; fold `receipt` into the cached `outcome_json` so
  `GET /o/:share_token` (`session-routes.ts:1116`) and the outcome endpoint serve
  it.

The public `GET /o/:share_token` renders the receipt read-only; it never needs
the private key.

### 3.6 Hub UI touchpoints

- **`hub/src/pages/SessionRoom.tsx`** (`endSessionAndNavigate`, `:180-209`): after
  the `/end` call returns the outcome (`:195-199`), build the same `claim` object,
  `signPayload(getHubPrivateKey(), claim)` (`crypto.ts:191`, `authHeaders.ts:60`),
  and `authedFetch('POST /api/sessions/:id/receipt', { renter_signature,
  renter_public_key })`. Renter signs **before** navigating to `/o/...`.
- **`hub/src/pages/OutcomePage.tsx`** (`:296-328` summary cards): add a "Verified
  by renter" badge that shows present/absent based on `data.receipt`. When
  present, show `renter_agent_id` (short), `signed_at`, and the attested
  settled/refunded figures — visually distinct from the platform-asserted summary.
- **New `hub/src/lib/receipt.ts`** (small): builds the canonical `claim` from an
  `OutcomePage` so SessionRoom and any verifier share one shape. Keeps the
  browser `claim` byte-identical to the server's rebuilt `claim`.

Cross-impl canonicalization test (Node side): feed a fixed `claim` through
`signing.ts:canonicalJson` and assert equality with a golden string also produced
by `crypto.ts:canonicalJson` (import the hub helper in a Node test, or replicate
the golden). This is the single highest-risk correctness dependency of the whole
feature.

---

## 4. Work order

Effort assumes solo dev, vibe-coding with Claude Code + tests, TS strict, Vitest.
"Ideal hours" excludes context-switching; calendar estimates assume ~5 productive
hrs/day.

### Task list (dependency-ordered)

| # | Task | Files to create / modify | Test files | Effort | Depends on |
|---|---|---|---|---|---|
| **T1** | Add `settleEscrowPartial` ledger primitive (settle spent, refund remainder, fee on spent) | modify `src/credit/escrow.ts` | new `src/credit/escrow-partial.test.ts` (or extend `escrow.test.ts`) | 0.5–1 day | — |
| **T2** | Rewrite the #93 test + decide fate of `SessionEscrow.settle` (route to `settleEscrowPartial` or delete class) | modify `src/session/session.test.ts:69-77`; modify/retire `src/session/session-escrow.ts` | `session.test.ts` | 0.5 day | T1 |
| **T3** | Plumb `creditDb` into `sessionRoutesPlugin`; resolve owner→canonical agentId at create; hold escrow on create (402 on insufficient); store `escrow_id` | modify `src/registry/session-routes.ts:35-44,556-605`; `src/registry/server.ts:272`; maybe `src/identity/agent-identity.ts` (reuse `lookupAgentByOwner`) | extend `src/registry/session-routes.test.ts` | 1–1.5 days | T1 |
| **T4** | Record persisted `spent_credits` (per-thread-complete MVP); settle+refund on `/end` via `settleEscrowPartial`; make `buildOutcome` read real settle result | modify `src/registry/session-routes.ts:263-289,741-791,910-936` | `session-routes.test.ts` (money-loop e2e: create→thread→complete→end→outcome asserts split) | 1.5–2 days | T3 |
| **T5** | Kill dual-settle: gate legacy WS `SessionManager` settle for rental/`session_mode` sessions | modify `src/session/session-manager.ts:80,325-327`; possibly `src/relay/*` | extend session-manager tests; add regression "rental session settles once" | 0.5–1 day | T4 |
| **T6** | Participant-identity enforcement: add `requireVerifiedParticipant` (uses `tryVerifyIdentity`), apply per §2.5 table; fix thread-complete `:id` predicate + rating spoof | modify `src/registry/session-routes.ts` (imports + every handler) | extend `session-routes.test.ts` with signed-request fixtures (reuse `signRequest` from `identity-auth.ts`); add 401/403 cases | 1.5–2 days | T3 (shares the DID↔owner mapping work) |
| **T7** | Receipt schema + migration (`receipt_json` column) | modify `src/session/session-types.ts:166-181`; new migration block in `src/migrations/registry-migrations.ts` | migration applies idempotently (existing runner test pattern) | 0.5 day | — (independent) |
| **T8** | `POST /api/sessions/:id/receipt` endpoint (verify sig server-side, bind to caller, persist, fold into outcome) | modify `src/registry/session-routes.ts` | `session-routes.test.ts`: valid receipt accepted, tampered claim rejected, non-renter 403, wrong-key 400 | 1 day | T4, T6, T7 |
| **T9** | Hub: sign receipt on session end; render receipt badge | modify `hub/src/pages/SessionRoom.tsx:180-209`, `hub/src/pages/OutcomePage.tsx:296-328`; new `hub/src/lib/receipt.ts` | `hub/src/lib/receipt.test.ts`; component test for badge present/absent | 1–1.5 days | T8 |
| **T10** | Cross-impl canonical-JSON lock test (browser `crypto.ts` vs server `signing.ts`) | new `src/credit/canonical-cross-impl.test.ts` | the test itself | 0.25 day | — (independent, but blocks T9 trust) |
| **T11** | Hub money-display truthfulness: confirm RentSessionModal copy + OutcomePage figures reflect partial settle (`RentSessionModal.tsx:396`, `OutcomePage.tsx:322-328`) | modify those two if copy drifts | existing component tests | 0.25 day | T4 |

### Dependency graph

```
T1 ──► T2
 │
 └───► T3 ──► T4 ──► T5
        │      │
        └─► T6 │
               ├──► T8 ──► T9
T7 ────────────┘            ▲
T10 (independent) ──────────┘  (trust prerequisite for T9)
T11 depends on T4
```

### Parallelizable

- **T1, T7, T10 can start immediately and in parallel** — no cross-deps.
- **T6 (auth) and T4 (money) can proceed in parallel after T3**, since both build
  on the create-time DID↔owner mapping that T3 establishes; do T3 first to avoid
  a merge conflict on the create handler.
- T2 parallels T3 once T1 lands.

### Total realistic effort

Sum of ideal estimates: **~9.75–12.5 ideal days** ≈ **2.5–3.5 calendar weeks**
solo, including tests. This **confirms the dossier's correction** (§3,
e-slice claim 5: "3–5 weeks solo incl. tests") and **refutes the optimistic
prior** of "~4 backend + ~3 hub files, 2–3 weeks":

- **File count is undercounted.** Touched/created backend files:
  `escrow.ts`, `session-routes.ts`, `server.ts`, `session-escrow.ts`,
  `session.test.ts`, `session-manager.ts`, `session-types.ts`,
  `registry-migrations.ts`, `agent-identity.ts` (reuse), plus **3 new test
  files** → **~7–9 backend files (2–3 net-new), not 4**. Hub:
  `SessionRoom.tsx`, `OutcomePage.tsx`, new `receipt.ts` (+ tests) →
  **~4–5 hub files, not 3**.
- **The hard 30% is concentrated, not spread.** One new ledger primitive
  (`settleEscrowPartial`), one architecture decision (kill dual-settle / which
  path owns money), and the DID↔owner identity-mapping wrinkle (§2.4) are the
  real cost — none are file-count-visible.
- **2 weeks is achievable only if** message/file-count outcome fields and
  per-message (vs per-thread) billing are deferred, the legacy WS escrow is
  *disabled* for rentals rather than reconciled, and the receipt ships as a
  single column rather than a table.

### Pre-existing correctness fixes bundled in (free riders, do them)

1. `settleEscrow` over-settle / #93 — T1+T4 (launch blocker per dossier §2).
2. Dual-settle path — T5 (dossier §3 "dangerously connected").
3. thread-complete ignores `:id` → cross-session completion on public pages —
   T6 (`session-routes.ts:924`).
4. rating `rater_did` trusts body — T6 (`session-routes.ts:846`).
5. 6 unauthenticated rental endpoints — T6 (dossier §3).

### Out of scope for the money loop (note, do not build now)

- Hermes plugin supply path (separate, deeper breakage — dossier §4).
- Per-message billing from relay persistence (v1.1).
- Outcome `messages`/`files` counts (`session-routes.ts:274,276`).
- Migrating `owner_did`/`renter_did` columns to a single canonical identity type
  (the §2.4 mapping is handled at the boundary for now).
