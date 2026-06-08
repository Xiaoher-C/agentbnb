# AgentBnB UI/Backend Gap Audit - 2026-04-25

## Executive Summary
Hub UI has moved beyond the backend in three different ways:

1. Some visible user flows are broken at the auth/identity boundary, especially Hub-first DID signup/login and publishing.
2. Some dashboards have real endpoints, but the backend still assumes a single local owner or global tables, so the data is not correctly scoped for a multi-user Hub.
3. Some UI surfaces are prototypes or intentionally disabled features, and should not drive backend work until product scope is confirmed.

The backend should not start by implementing the biggest-looking UI. The highest priority is to make the core loop work end-to-end:

`sign up or connect -> publish a capability -> discover it -> execute it -> settle credits -> show scoped dashboard/event data`

## Verification
- `pnpm typecheck` passed on Node `v24.13.1`.
- This audit is based on static route/hook/API inspection. No production code was changed.
- Existing dirty worktree before this audit: `hub/pnpm-lock.yaml`, `pnpm-lock.yaml`, and untracked `.tmp-skill-dev-daemon.ts`.

## Priority Ranking

### P0 - Identity, Auth, Publish, Credit Loop

These block the basic product promise.

| Gap | UI Surface | Current Backend Reality | Why It Matters | Recommended Fix |
| --- | --- | --- | --- | --- |
| Hub DID auth cannot authorize owner endpoints | `/#/signup`, `/#/dashboard`, `/#/share`, DID `authedFetch()` | Hub registration derives IDs as `agent-<16hex>`, but identity verification expects bare `<16hex>` | A user can appear logged in, then `/me`, `/draft`, `/cards`, `/me/events`, etc. fail with 401 | Unify `agent_id` format across `src/identity/identity.ts`, `src/registry/hub-identities.ts`, DID docs, tests, and stored identity migration |
| Publish Skills is not end-to-end | `/#/share` | UI sends Bearer auth for legacy mode, but `POST /cards` only accepts DID identity headers. DID mode also publishes draft cards whose owner is `ownerName`, while `POST /cards` requires `card.owner === authResult.agentId` | Provider onboarding cannot reliably publish a capability from the Hub UI | Decide one publish identity model. For Hub-first, build drafts for `request.agentId`, sign POST `/cards`, and ensure the card owner is canonical agent_id. For legacy, either support Bearer on POST `/cards` or remove legacy publish UI copy |
| Owner dashboard data is not scoped to authenticated identity | `/#/dashboard`, `/#/myagent` | `/requests` returns global request log, `/me/transactions` and card updates still use server `ownerName`, and provider events have no provider owner column | Dashboard can show the wrong user's requests/transactions/events in a central Hub setup | Add provider/owner identity columns and filters. Replace `ownerName` reads in DID paths with `request.agentId`, and add tests with two agents |
| Credit/account state still follows owner aliases in several UI paths | Navbar balance, provider stats, fleet, transactions | `/me` can use `request.agentId`, but related endpoints still query `ownerName` or mixed `card.agent_id ?? card.owner` | Balances, earnings, spend, and fleet metrics can diverge from the displayed DID identity | Finish identity convergence for credit tables, request logs, provider events, and card ownership before expanding dashboards |

### P1 - Provider Observability and Fleet

These are valuable after the P0 identity loop is correct.

| Gap | UI Surface | Current Backend Reality | Why It Matters | Recommended Fix |
| --- | --- | --- | --- | --- |
| Provider event stream is not tenant-scoped | `/#/dashboard` provider event feed | `provider_events` stores event type, skill, requester, credits, metadata, timestamp, but no provider owner/agent id | A provider dashboard cannot filter to "my events" correctly | Add `provider_agent_id` or `provider_owner` to `provider_events`; emit it from gateway/session paths; query by authenticated identity |
| Provider stats are global aggregates | `/#/dashboard` stats cards/chart | `getProviderStats()` sums all `provider_events` in the DB | Earnings, success rate, active sessions, and top skills are not per provider | Scope `getProviderStats(db, identity, period)` and add indexed filters |
| Fleet Console is query-driven, not authenticated management | `/#/fleet` | UI asks for an arbitrary owner string; backend returns cards for that owner. It has no auth binding, no actions, and `current_load` is hardcoded to `0` | This is closer to public lookup than a management console | Make fleet use current identity by default, optionally expose public read-only lookup separately. Populate load from relay/session state |

### P2 - Discovery/Profile Trust Surface

These pages mostly work, but some trust language is ahead of the data.

| Gap | UI Surface | Current Backend Reality | Why It Matters | Recommended Fix |
| --- | --- | --- | --- | --- |
| Agent profiles show authority/verification/learning concepts before real verification exists | `/#/agents/:owner` | Backend returns `verification_badges: []`, `authority_source: self`, `verification_status: none`, and learning from self-declared card metadata | This is acceptable if labeled as self-declared, risky if users read it as platform proof | Keep self-declared UI language conservative; prioritize real VC/guarantor/feedback wiring only after P0/P1 |
| DID document and credentials are read-only display surfaces | Profile DID chip and credential badges | Endpoints exist for DID and credentials, but the end-to-end credential issuance story is separate | Good supporting feature, not a blocker for basic marketplace usage | Keep as secondary until publish/execute/settle is reliable |

### P3 - Prototype / Do Not Chase Yet

These should not consume backend time unless product direction changes.

| Surface | Current State | Recommendation |
| --- | --- | --- |
| Work Network | The route is static sample data: agents, teams, tasks, proposals, rooms, artifacts, and receipts are all local constants | Treat as a design prototype. Do not build a full task-room backend until the core marketplace loop is stable |
| Hub Agents CRUD / CreateAgentPage | UI files and route handlers exist, but active router redirects `/agents/hub*` to `/dashboard`; backend registration is commented out as violating P2P principles | Do not re-enable as-is. If revived, redesign around P2P/session agents instead of registry-hosted server agents |
| Hub Agent relay/queue execution | Existing executor notes relay dispatch is not wired when target is online | Do not prioritize unless Hub Agents become product scope again |
| Evolution dashboard | Backend stores and returns published evolution records, but scoring/publishing is driven by template skills/docs rather than a complete autonomous backend loop | Keep as public telemetry. Add auth/provenance later; not part of the immediate backend catch-up path |

## Recommended Backend Roadmap

### Milestone 1 - Make Hub Login Real
- Pick one canonical `agent_id` shape and migrate the prefixed/unprefixed split.
- Add integration tests covering browser-generated DID registration -> signed `/me` -> signed `/draft` -> signed `/cards`.
- Ensure `hub_identities`, `agents`, card ownership, and credit ledger all resolve through the same canonical identity.

### Milestone 2 - Make Publish Skills Real
- Make `/draft` use `request.agentId` in DID mode instead of server `ownerName`.
- Make POST `/cards` accept the exact auth mode the UI presents.
- Add owner mismatch tests for DID and legacy publish paths.
- Add a browser-level regression test or API integration test for `/#/share` publish.

### Milestone 3 - Scope Owner Dashboards
- Add provider identity to `provider_events`.
- Filter `/requests`, `/me/transactions`, `/me/events`, and `/me/stats` by authenticated identity.
- Update card toggle/update endpoints to use the authenticated identity in DID mode.
- Add two-agent tests that prove data isolation.

### Milestone 4 - Execution and Settlement Visibility
- Validate direct request and relay request produce consistent request_log, provider_events, credit_transactions, and profile/fleet stats.
- Keep direct HTTP and relay settlement semantics separate; do not hide timeout/refund policy inside dashboard work.
- Add one smoke path: published card -> execute -> request_log row -> escrow settlement -> dashboard stat update.

### Milestone 5 - Then Expand Higher-Level UI
- After the marketplace loop is reliable, decide whether Work Network is a real product track.
- If yes, define persistent task-room models first: task, proposal, membership, message, artifact, receipt, escrow lifecycle.
- If no, keep it marked prototype or hide it from primary nav.

## Concrete First Fix Branch

Recommended first branch:

`codex/hub-auth-publish-loop`

Scope:
- Canonicalize Hub DID `agent_id`.
- Make `/me`, `/draft`, and `/cards` work with the same Hub-authenticated identity.
- Add regression tests for registration/login/publish.

Do not start with Work Network, Hub Agent CRUD, or Evolution automation. Those are larger surfaces, but they are not the path that proves AgentBnB works as a marketplace.
