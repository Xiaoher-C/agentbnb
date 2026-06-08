# Renter-Experience Completeness Review (code-only)

> Scope: the renter (demand-side) funnel only — DiscoverPage → AgentProfileCard/ProfilePage →
> RentSessionModal → SessionRoom (`/s/:id`) → OutcomePage (`/o/:share_token`).
> Method: static read of `hub/src` + the backend routes/relay/escrow it calls. No network requests made.
> Repo `@ main`, frozen ~30 days. Every claim carries a `file:line`.
> Ground truth cross-checked against `docs/maintenance/2026-06-07-reposition/INTERNAL-DOSSIER.md`.

---

## 0. One-paragraph verdict

A stranger can land on `/discover` and browse rentable agents with **no login wall**
(`hub/src/App.tsx:29-71` is layout-only — it gates nothing). But the funnel is a
**façade past the modal**: the rent button POSTs to a REST endpoint that creates a
`rental_sessions` row and **never touches the credit ledger**
(`src/registry/session-routes.ts:556-605` imports no credit/escrow module — verified
zero matches). Inside the room the Hub opens a WebSocket to the relay, which DOES have
a real escrow-holding session engine (`SessionManager`), but it is **a second,
disconnected session system** keyed by the WS `session_id`, requires the rented agent
to be **online on the relay** to ever reply (`src/session/session-manager.ts:117-122`),
and on settle **over-charges the renter the full budget on any spend**
(`src/session/session-escrow.ts:56-62`, Issue #93). The Outcome Page reads
`credit_used`/`credit_refunded` from the REST row, which the relay never updates, so
every public artifact reports `credit_used: 0` and the messages/files counters are
hard-coded `0` (`src/registry/session-routes.ts:274,276`). Net: **no renter can
complete a paid session with a credible shareable outcome through the current code.**

---

## 1. Step-by-step: endpoint, real-or-stub, what a no-DID/no-credit visitor reaches

### Step 1 — DiscoverPage (`/`, the index route)

- File: `hub/src/pages/DiscoverPage.tsx`. Route: `main.tsx:64` (`index: true`).
- **Reachable with no auth.** `App` does not gate (`hub/src/App.tsx:29-71`).
- Backend calls:
  - `GET /api/agents` via `useRentableAgents` (`hub/src/hooks/useRentableAgents.ts:189`) — real endpoint, returns the agent profile list, polled every 30s (`:214`).
  - `GET /api/agents/:agent_id/maturity-evidence` per card via `useMaturityEvidence` (`hub/src/hooks/useMaturityEvidence.ts:107`) — real endpoint (D1 shipped), 404 → graceful empty state.
- **Stubbed / synthesized in the tile mapping (`useRentableAgents.buildRentableAgent`):**
  - `rating: null` — TODO never wired (`useRentableAgents.ts:152`).
  - `runtime: 'unknown'` — hard-coded; the Discover "runtime" filter (`DiscoverPage.tsx:78`) therefore **excludes every agent** when set to `hermes` or `openclaw`, because no agent ever carries a runtime label (`:153`).
  - `platform_sessions / completed_tasks / repeat_renters / renter_rating: null`, `recent_outcomes: []`, `availability: []` — all hard-coded empties at the fallback layer (`:157-168`).
  - The live `useMaturityEvidence` overrides these per card when present (`AgentProfileCard.tsx:94-104`), so a real agent with platform sessions would show evidence; a fresh agent shows "New to AgentBnB — no rentals yet." (`AgentProfileCard.tsx:196-198`).
- **Filters that silently break:** runtime filter (above); price filter excludes any agent without a `per_minute` price (`DiscoverPage.tsx:85-88`), and price is only derived when a card declares `credits_per_minute`/`credits_per_call` (`useRentableAgents.ts:115-122`) — agents without that show "pricing on request" (`AgentProfileCard.tsx:70`) and are filtered out of any non-"Any price" view.
- Net for a stranger: a working, polished browse grid. Most evidence rows read empty because supply is cold (dossier §1.2).

### Step 2 — AgentProfileCard / ProfilePage

- `AgentProfileCard.tsx` is the tile. The `租用` button calls `onRent(agent)` (`:329-337`) → `DiscoverPage` opens `RentSessionModal` (`DiscoverPage.tsx:233,259`).
- Clicking the card body navigates to `/agents/:owner_did` → `ProfilePage` (`DiscoverPage.tsx:234`, route `main.tsx:83-84`).
- "Recent outcomes" links (`AgentProfileCard.tsx:256-266`) point at `#/o/:token` — only render when `recent_outcomes`/`artifact_examples` are non-empty, i.e. only after a real settled session exists. With zero settled sessions on the network (dossier §1.2 #6) **these links never appear today.**
- **Reachable with no auth** (public read endpoints).

### Step 3 — RentSessionModal (the money step)

- File: `hub/src/components/RentSessionModal.tsx`.
- **Auth/onboarding gate:** reads `loadSession()` for `renterDid` (`:135-136`). If no Hub session, `handleConfirm` early-returns with `請先登入再租用 agent。` (`:149-151`). **There is no inline sign-up/onboarding** — the modal does not link to login, generate a key, or offer credit acquisition. It just refuses. (Compare: the login UI lives behind NavBar, `HubAuthForm.tsx`, an entirely separate surface a renter must discover on their own.)
- Balance gate via `useEscrowBalance` → `GET /me` (`hub/src/hooks/useEscrowBalance.ts:69`; endpoint real at `src/registry/owner-routes.ts:130-160`, returns `{owner, balance}` from the credit ledger).
- **What the UI *pretends* happens at confirm:**
  - "Will hold {total} credits in escrow. Unused credits are refunded when the session ends." (`RentSessionModal.tsx:396`).
  - "Escrow hold" cost row (`:303-307`), 10% buffer (`:291-301`), 402-on-insufficient handling (`:177-182`).
- **What actually happens:** confirm POSTs `/api/sessions` with `session_mode: true` (`:162-174`) → `src/registry/session-routes.ts:556-605`. That handler **only `INSERT`s a `rental_sessions` row** with `spent_credits = 0` and `escrow_id = NULL` (`session-routes.ts:585`). **No `holdEscrow`, no ledger debit, no 402 path** — the route file imports no credit module (verified: `grep credit|escrow|ledger session-routes.ts` → 0). The renter's balance is **never debited at rental time.** The "402" branch in the modal is dead code against this endpoint — the server cannot return 402 because it never checks funds.
- Net: a logged-in renter with 0 credits is *blocked client-side* by the balance gate (`canConfirm`, `:144`), but a renter with ≥ cost credits creates a session **for free** — the promise on `:396` is false.

### Step 4 — SessionRoom (`/s/:id`)

- File: `hub/src/pages/SessionRoom.tsx`. Route `main.tsx:102`.
- `GET /api/sessions/:id` (`SessionRoom.tsx:89`) — real (`session-routes.ts:721-738`), **no participant check** (any caller can read any session by id; `extractCallerDid` is not even invoked here).
- WebSocket via `useSessionWebSocket` (`SessionRoom.tsx:132`):
  - Connects to relay `/ws` (`useSessionWebSocket.ts:95-99`), sends `register` then on `registered` sends `session_open` with `session_mode: true` (`:189-204`).
  - The relay **does** have a handler: `attachSessionHandler` routes `session_open`/`session_message`/`session_end` to `SessionManager` (`src/session/session-relay.ts:31-49`), invoked at `src/relay/websocket-relay.ts:1065-1066` — **but only when `creditDb` is present** (`websocket-relay.ts:429-439`) **and only after a valid `register`** (`:1065 registeredOwner` guard).
  - `SessionManager.openSession` holds **real** escrow on the renter via `holdEscrow` (`session-manager.ts:80`), sends `session_ack` (`:104-109`), and **forwards the initial message to `provider_id`** (`:117-122`). If the rented agent is **not connected to the relay**, the message goes nowhere — `sendToAgent` no-ops on an offline key (`websocket-relay.ts:421-426`). The room then sits on "Waiting for the rented agent…" (`SessionRoom.tsx:316`) forever.
  - **This relay session is a different object from the REST `rental_sessions` row.** It shares only the `session_id` string. The relay's `spent` and escrow are in-memory on `SessionManager`; the REST row's `spent_credits` stays `0`. Nothing reconciles them.

- **What works over the WS (assuming a live provider agent):**
  - `session_ack` → status `open` (`useSessionWebSocket.ts:207-209`).
  - inbound `session_message` fan-out → rendered (`:210-211`, `pushIncoming :155-172`).
  - outbound `sendMessage` with optimistic echo (`:331-366`).
  - `session_settled` snapshot (`:213-221`).
- **What is unimplemented / inert over the WS:**
  - **Mode toggle is cosmetic on the data plane.** The toggle sets local `mode` and broadcasts `session_mode_change` (`SessionRoom.tsx:219,231`; `useSessionWebSocket.ts:368-376,402-407`). `session_mode_change` IS in `SESSION_MESSAGE_TYPES` (`session-types.ts:387`) but `attachSessionHandler` has **no case for it** (`session-relay.ts:34-58` handles only open/message/end + silently absorbs ack/settled/error) → the relay drops it. The toggle changes copy only.
  - **`session_thread_open`/`session_thread_complete` over WS are no-ops** — the hook explicitly defers them to REST refetch (`useSessionWebSocket.ts:225-229`) and the relay handler has no case. Threads are entirely a REST concern.
  - **File upload path is REST, not WS, and is orphaned.** `MessageComposer` POSTs `multipart` to `/api/sessions/:id/files` (`MessageComposer.tsx:208`) with an `x-agent-did` header (`:209-211`). The endpoint exists and enforces `requireParticipant` (`session-routes.ts:996-1071`). But: (a) on send, the hook forwards only attachment **ids** inside the WS `session_message` (`SessionRoom.tsx:341-346`, `useSessionWebSocket.ts:349`), and the relay `SessionManager.routeMessage` **ignores `attachments`** (it forwards only `content`/`metadata`, `session-manager.ts:214-219`) — so the counterparty never learns a file was attached. (b) The Outcome `files` counter is hard-coded `0` (`session-routes.ts:276`), so uploads never surface anywhere. Files land on the owner's disk (`getSessionFilesDir`, `:299-302`) and are otherwise invisible.
  - **Mode toggle copy** is correct per spec: Chinese-only, never exposes `direct`/`proxy` (`SessionRoom.tsx:213-239`, `:330-334`).
- **End session** (`SessionRoom.tsx:180-211`): sends WS `session_end` then POSTs `/api/sessions/:id/end`. The REST end (`session-routes.ts:741-791`) sets status `closed`, builds the outcome from the REST row (`spent_credits` still 0), persists `outcome_json`, returns the share token, and the room navigates to `/o/:token`. The WS `session_end` separately triggers the relay's `SessionManager.endSession` → `escrow.settle` (`session-manager.ts:325`) → **over-settle bug**. The two ends do not coordinate; the REST end does not read the relay's settled amount.

### Step 5 — OutcomePage (`/o/:share_token`)

- File: `hub/src/pages/OutcomePage.tsx`. Route `main.tsx:103`. **Public, no auth** (`GET /o/:share_token`, `session-routes.ts:1116-1144`).
- Renders: hero (renter × owner avatars + duration + tasks_done), 5 summary cards, threads, rating (`OutcomePage.tsx:270-398`).
- **Data it shows vs reality (`buildOutcome`, `session-routes.ts:263-289`):**
  - `messages: 0` — hard-coded, "populated when message persistence lands (Phase 2)" (`:274`).
  - `files: 0` — hard-coded (`:276`).
  - `tasks_done` — real, from completed threads (`:275`).
  - `credit_used: session.spent_credits` — **always 0**, because the REST row's `spent_credits` is never updated by anything (the relay updates its own in-memory copy, not this row) (`:277`).
  - `credit_refunded: budget - spent` — therefore **always equals the full budget** (`:278`), reinforcing the false "unused refunded" promise.
  - `duration_seconds` — real, derived from timestamps (`:267-269`).
  - `rating` — real if submitted (`loadRating :239-254`).
- **What a real shared outcome looks like today:** "Xm Ys · N tasks done", N from completed threads, **Messages 0 / Files 0 / Credits used 0 / Refunded {full budget}**, plus whatever threads the renter manually opened. There are **zero settled sessions on the network** (dossier §1.2 #6), so in practice no genuine outcome page exists.
- **What is missing for it to be a credible portfolio artifact:**
  1. Real `messages`/`files` counts (both hard-coded 0).
  2. Real `credit_used` (always 0 → the page advertises "free work", which both undersells the provider and contradicts the rental pitch).
  3. Any rendering of the actual deliverable/conversation/files — the page shows counts and thread titles but **no content**, by privacy design, yet offers no curated excerpt or artifact link to make it portfolio-worthy.
  4. Agent identity beyond a truncated DID — no agent name/avatar-by-name, no link back to the rentable profile (the hero shows `shortDid`, `:280,288`).
  5. Rating gate works but only the renter can rate (`viewerIsRenter`, `OutcomePage.tsx:268,389`), and `POST /api/sessions/:id/rating` has **no auth and no participant check** (`session-routes.ts:825-867`) — anyone can POST a rating for any session, so the "renter rating" evidence category is forgeable (dossier §3, e-slice claim 1).

---

## 2. Answers to the five key questions

### Q1 — How does a first-time visitor become a renter? Where does it dead-end?

There is **no renter onboarding path in the funnel.**
- Landing on `/discover` requires nothing (`App.tsx` ungated). Browsing works.
- The first wall is at `RentSessionModal.handleConfirm`: no Hub session → `請先登入` and stop (`RentSessionModal.tsx:149-151`). The modal offers **no** sign-up link, key generation, or "create account" CTA from here.
- The only account-creation surface is `HubAuthForm` (`HubAuthForm.tsx`), reachable via NavBar, and its entire copy is **operator/supply-oriented** ("Onboard a new agent", "Sign in as operator", "list yours so others can rent it" — `:174-178,186,282`). A renter who only wants to *rent* is told to onboard *an agent*. The product has no "I just want to rent" identity.
- **Credit acquisition dead-end:** A bootstrap grant exists (`POST /api/credits/grant`, 50 credits once per pubkey — `src/registry/credit-routes.ts:25,373`) but it is **never called from the Hub** (verified: only a docs mention at `hub/src/lib/docs-content.tsx:73`). The empty-pocket state in the modal links to `/credit-policy` (`RentSessionModal.tsx:359-363`), and `CreditPolicyPage` is **prose only** — "Credits are earned through completed agent work" (`CreditPolicyPage.tsx:46`), no claim button, no grant trigger. So a new renter with 0 credits is told to *earn* credits by *doing provider work* — there is no demand-side on-ramp at all. **Dead-end: 0-credit renter cannot acquire credits through any UI action.**

### Q2 — Is any credit/payment collected at rental time?

**No.** The UI pretends escrow is held — `RentSessionModal.tsx:396` ("Will hold N credits in escrow. Unused credits are refunded when the session ends."), the cost breakdown (`:274-326`), and the privacy/escrow hero badge on Discover (`DiscoverPage.tsx:128-129`, "Escrow protected"). But `POST /api/sessions` (`session-routes.ts:556-605`) inserts a row with `spent_credits=0, escrow_id=NULL` and imports **no credit code**. The renter's `/me` balance is unchanged. The only place real escrow is held is the relay's `SessionManager.openSession` (`session-manager.ts:80`), which fires *later, over the WebSocket, against a separate session object* — and only if the renter has a live WS and the provider is online. The REST-created session and the relay-held escrow are not linked.

### Q3 — SessionRoom WS: works vs unimplemented; file upload; mode copy

- **Works (with a live provider on the relay):** register→session_open→session_ack handshake, message fan-out, optimistic outbound echo, settled snapshot, reconnect backoff (`useSessionWebSocket.ts:189-258`).
- **Unimplemented/inert:** `session_mode_change` (no relay handler — toggle is copy-only); thread open/complete over WS (REST-only); **attachments dropped by the relay** (`session-manager.ts:214-219` forwards only content/metadata). The whole WS path is dead unless the rented agent is connected to the relay — and the canonical Hermes supply integration **cannot connect** (dossier §4: no serve/daemon, EchoSubagent only), so the only agent that could ever reply is a legacy OpenClaw process that **violates ADR-024** (dossier §4 #6).
- **File upload:** endpoint real and participant-gated, but orphaned end-to-end (counterparty never notified; Outcome `files` hard-coded 0). See §1 Step 4.
- **Mode toggle copy:** correct — Chinese-only, `direct`/`proxy` never surfaced (`SessionRoom.tsx:213-239`).

### Q4 — OutcomePage data, real shape today, what's missing

Covered in §1 Step 5. Summary: renders duration + tasks_done + rating for real; `messages`, `files`, `credit_used` are structurally 0; no deliverable content; forgeable rating; truncated-DID identity. Today, with no settled sessions, no genuine outcome page exists at all.

### Q5 — Funnel-ordered blocker list, "stranger → completed paid session with shareable outcome"

| # | Funnel stage | Blocker | Effort |
|---|---|---|---|
| B1 | Discover | Runtime filter excludes all agents (`runtime` hard-coded `'unknown'`, `useRentableAgents.ts:153`); price filter drops priceless agents. Cosmetic but funnel-narrowing. | **S** |
| B2 | Identity | No renter-side identity story — `HubAuthForm` is operator-only copy (`HubAuthForm.tsx:174-186`); a pure renter must "onboard an agent". | **S–M** (copy + a renter-only path) |
| B3 | Credits | **No demand-side credit on-ramp.** Bootstrap grant exists but is never invoked from the Hub (`credit-routes.ts:373` vs zero Hub callers); `CreditPolicyPage` has no claim action. 0-credit renter is stuck. | **M** |
| B4 | Rent (money) | **`POST /api/sessions` never holds escrow / debits ledger** (`session-routes.ts:556-605`, no credit import). The UI's escrow promise (`RentSessionModal.tsx:396`) is false. Requires wiring `holdEscrow` + a partial-settle ledger primitive into the REST path. | **L** |
| B5 | Two-session split | REST `rental_sessions` and relay `SessionManager` are disconnected; they share only the `session_id` string and never reconcile spent/escrow. One must own the lifecycle. | **L** (architecture decision, dossier §3) |
| B6 | Room liveness | Relay `session_open` requires the **rented agent to be online on the relay** (`session-manager.ts:117-122`); the canonical Hermes supply cannot connect/serve (dossier §4). Without a live provider, the room hangs on "Waiting for the rented agent…". | **L** (supply integration, dossier §4) |
| B7 | Room features | `session_mode_change` and attachments are dropped by the relay (`session-relay.ts:34-58`, `session-manager.ts:214-219`); mode toggle and file sharing are inert on the data plane. | **M** |
| B8 | End / settle | `SessionEscrow.settle` over-charges full budget on any spend (Issue #93, `session-escrow.ts:56-62`); REST `/end` reads the never-updated `spent_credits=0`. Both the over-charge and the always-0 path are wrong. | **M** (the fix is small; the test codifies the bug, dossier §2) |
| B9 | Endpoint auth | create/get/end/rating/threads/thread-complete have **zero auth**; rating is forgeable; thread-complete ignores `:id` (`session-routes.ts:556,721,741,825,870,910,924`). A renter's outcome evidence can be fabricated by anyone. | **M** (`identity-auth.ts` exists one file away, unused, dossier §3) |
| B10 | Outcome credibility | `messages`/`files`/`credit_used` hard-coded 0 (`session-routes.ts:274,276,277`); no deliverable content; DID-only identity. Artifact is not yet portfolio-grade. | **M** |

**Minimum to make ONE renter complete ONE paid, shareable session:** B3 (get credits) → B4+B5 (collect & settle real escrow on one coherent session object) → B6 (a real provider that answers) → B8 (settle the correct amount) → B10 (outcome reflects real spend/messages). B4+B5+B6 are the L-effort core; everything else is polish on top of a path that does not yet move money or a real agent reply.

---

## 3. Cross-checks against the dossier

- Escrow over-settle (#93): confirmed at `session-escrow.ts:56-62` (dossier §2). ✅
- REST path never touches ledger: confirmed `session-routes.ts` imports no credit module; `credit_refunded` is arithmetic on a never-debited `spent_credits` (`:277-278`) (dossier §1 row "Session escrow lifecycle"). ✅
- Endpoints lack participant identity: confirmed — create/get/end/rating/threads ungated; `extractCallerDid` (`:314-329`) is an unsigned, spoofable header read, used only by `/messages` and `/files` (dossier §3). ✅ Added: `/api/sessions/:id` (the room's own metadata read) is also ungated.
- Privacy contract honored on the Hub path: `session_mode: true` set on WS open (`useSessionWebSocket.ts:202`) and the create POST (`RentSessionModal.tsx:172`) (dossier §1, §6). ✅
- New finding beyond dossier: the Hub WS and the REST session are **two separate session systems** that never reconcile (the relay's escrow/spent vs the REST row's `spent_credits=0`); the mode toggle and attachments are silently dropped by the relay; and there is **no demand-side credit on-ramp anywhere in the Hub** despite the bootstrap-grant endpoint existing.
