# Strategy-Docs vs Reality Consistency Matrix — 2026-06-07

> Read-only audit for the repositioning decision. Every claim cites file:line or a live probe
> performed 2026-06-07 (~15:30–15:40 +0800). No source code, config, or existing doc was modified.
> Verification commands run: `pnpm vitest run` (root), `cd hub && pnpm build && npx tsc --noEmit && pnpm test`,
> `cd hermes-plugin && uv run pytest tests/`, live `curl` probes against `agentbnb.dev` / `agentbnb.fly.dev`,
> read-only SQLite queries against a `/tmp` copy of `~/.agentbnb/registry.db` and `credit.db`, `gh` API queries.

---

## 0. TL;DR

The repo has been **frozen for 30 days** (last commit `8401140`, 2026-05-08). The only files touched
since then are the 2026-05-26 direction proposal itself (untracked) and a scheduler lock file. The
**4-week supply test proposed on 2026-05-26 was never started**: none of the proposal's 3 questions
were answered, no recruitment collateral specific to the test was produced, zero rental sessions
exist anywhere (local DB and production), and the v10 launch never happened.

Meanwhile — and this is the headline — **the first genuinely external supply-side operator in the
project's 18-month history (AntoNYak0 / `api-archaeologist`) self-onboarded onto production on
2026-05-11, delivered everything the founder asked for on 2026-05-13, and has been waiting for a
reply for 25 days.** A second external user (chenshj73) filed a real settlement bug (Issue #93)
on 2026-06-02 that is also unanswered. The project is not frozen for lack of demand signal; it is
frozen at the founder's decision queue.

---

## 1. Claims-vs-Reality Matrix

Legend: ✅ accurate · 🟡 stale/partially true · ❌ false/contradicted

### 1.1 Test & build claims

| # | Claim | Source | Current truth (verified 2026-06-07) | Verdict |
|---|---|---|---|---|
| 1 | "2,067 tests passing across 154 files" | `CLAUDE.md` (Current State), `README.md:4` badge, `README.md:23`, `docs/v10-launch-checklist.md:194` | `pnpm vitest run` → **2,081 passed across 155 files**, exit 0, 58s | 🟡 Stale but green (suite grew; claim is conservative) |
| 2 | Hub build blocked by TS6133 in `MessageComposer.tsx` — checklist item 5 left `[ ]` | `docs/v10-launch-checklist.md:202-210` | `cd hub && pnpm build` (script = `tsc --noEmit && vite build`, `hub/package.json`) → **builds clean** in 2.7s; `npx tsc --noEmit` exit 0. Caveat: working tree has an **uncommitted deletion** of `hub/src/components/MessageComposer.test.tsx` (added in commit `7352122`, PR #86); hub tests pass at 31 files / 231 tests with it gone. Whether the deletion was the workaround for the TS6133 is unrecorded. | 🟡 Checklist stale; an unexplained uncommitted test deletion is sitting in the worktree |
| 3 | Privacy contract enforced: 8 regression tests, `request_log` skip path, 3 `@deprecated` markers | `CLAUDE.md` (privacy contract), `docs/adr/024-privacy-boundary.md:55-61`, checklist §4 (`[x]`) | `src/registry/request-log.ts:144` (`if (options?.sessionMode === true)` skip), `src/session/openclaw-session-executor.ts:35,198,230` (exactly 3 `@deprecated` markers), privacy tests green inside the full suite | ✅ Holds |
| 4 | Hermes plugin tests green | checklist §6 `[x]` (`docs/v10-launch-checklist.md:226-231`) | `uv run pytest tests/` → **90 passed in 0.61s**. Note `hermes-plugin/uv.lock` is **untracked** (mtime 2026-05-04) | ✅ (lock file never committed) |

### 1.2 "Substrate complete" and launch-gate claims

| # | Claim | Source | Current truth | Verdict |
|---|---|---|---|---|
| 5 | "v10 Phase 0+1+2 substrate complete (merged to main 2026-05-05)" | `CLAUDE.md` | Code surface exists as described (session-types, privacy.test, session-routes, hermes-plugin, Hub pages). PRs #67–#92 merged; last merge 2026-05-08 (`git log`) | ✅ As a code inventory |
| 6 | "v10 Phase 3 launch prep **in progress**" | `CLAUDE.md` (⚡ section + Current State) | **Nothing has progressed since 2026-05-08.** `find -newermt 2026-05-09` over the repo returns only `.claude/scheduled_tasks.lock` and the 05-26 proposal. All three Phase 3 gates remain `[ ]` | ❌ Frozen, not in progress |
| 7 | Launch gate 1: first dogfood Outcome Page at `/o/:share_token` (Cheng Wen × Hannah) | `docs/v10-launch-checklist.md:40,103-124`; `CLAUDE.md` | **Zero rental sessions have ever existed.** Local `~/.agentbnb/registry.db`: `rental_sessions`=0, `rental_threads`=0, `rental_ratings`=0, `session_messages`=0 rows. Prod `/o/<token>` route is live (returns 404 for unknown tokens) but no outcome page is referenced anywhere. The Hannah dogfood never ran | ❌ Unmet, no attempt recorded |
| 8 | Launch gate 2: ≥5 real mature agents on `/discover` with non-zero Maturity Evidence | `docs/v10-launch-checklist.md:41,71-79` | Prod `GET /api/agents` → **8 owners total**: `miku-openclaw`, `agent-ddde6a1b`, `Cheng Wen Chen`, `agent-28ada6b0`, `agent-00385d02`, `agent-2054cb29` (all founder-linked), **`api-archaeologist`** (external, joined 2026-05-11, maturity evidence all zeros except nothing), and an anomalous `302a300506032b65` (registered **today** 2026-06-07T07:33Z, profile 404s — see §3.4). Maturity-evidence probe: `api-archaeologist` → 0 sessions / 0 artifacts / 0 verified tools; `miku-openclaw` → 1 "verified tool" (`internal`), 0 sessions. **At most 1 agent technically passes the evidence bar, and it is the founder's own** | ❌ Unmet (1 external supply agent exists — the first ever — but with zero platform evidence) |
| 9 | Launch gate 3: Hermes upstream PR submitted to `nousresearch/hermes-agent` | `docs/v10-launch-checklist.md:233-240` (PR URL blank); `CLAUDE.md` says plugin is "contributed to nousresearch/hermes-agent" | `gh search prs --repo nousresearch/hermes-agent agentbnb` → **empty**. Upstream repo is alive (pushed 2026-06-07). PR template ready since 2026-05-05 (`docs/upstream-hermes-pr-template.md`, commit `5b7aa1c`) but never used | ❌ Never submitted; CLAUDE.md "contributed to" is aspirational, not factual |
| 10 | Launch runbook executed / launch happened | `docs/v10-launch-runbook.md` (announcement templates §3) | No announcement evidence; checklist sign-off line blank (`docs/v10-launch-checklist.md:360`); §0 automation pass and §1–§3, §8 manual blocks all `[ ]` | ❌ v10 never launched |
| 11 | Infra live: apex + relay | checklist §8 `[x]` | `https://agentbnb.dev/` → HTTP 302 → `/hub/`; `https://agentbnb.fly.dev/health` → `{"status":"ok"}`; `/api/agents`, `/api/agents/:id/maturity-evidence`, `/api/sessions/list` (auth-gated 401) all respond | ✅ Production is up and idling |

### 1.3 Economic / session-settlement claims

| # | Claim | Source | Current truth | Verdict |
|---|---|---|---|---|
| 12 | Session end "結算 credit（用多少扣多少，未用退還）" — pay for what you use, refund the rest | `docs/adr/023-session-as-protocol-primitive.md:157-158,268`; renter UI copy "Will hold X in escrow. Unused credits are refunded" (`hub/src/components/RentSessionModal.tsx:396`); `README.md:66` ("confirm escrow") | **Two independent failures.** (a) The v10 REST rental path **never touches the credit ledger at all**: `src/registry/session-routes.ts` imports no escrow/credit module; `POST /api/sessions/:id/end` (lines 741-791) just flips status and writes `outcome_json` — `credit_refunded` at line 278 is arithmetic on a column nothing ever debits. The proposal's claim "兩套 session 系統沒接上" (`2026-05-26-direction-proposal.md:81`) is **verified accurate**. (b) The older session-escrow path settles the **full held budget** to the provider whenever any spend occurred (`src/session/session-escrow.ts:56-62`) — exactly what external Issue #93 (chenshj73, 2026-06-02) reports as "reported refund is not actually refunded" | ❌ ADR and UI promise an escrow lifecycle that does not exist in the rental path and is buggy in the legacy path |
| 13 | "settleEscrow 已實作 5% network_fee" | proposal `:33-34` | `src/credit/escrow.ts:12` `NETWORK_FEE_RATE = coreEconomics?.network_fee_rate ?? 0.05`; fee transaction inserted at `escrow.ts:244` | ✅ |
| 14 | "session-routes.ts thread-complete 沒有 auth" | proposal `:68-69` | `POST /api/sessions/:id/threads/:tid/complete` handler (`src/registry/session-routes.ts:909-936`) does a bare `UPDATE rental_threads` with **no `requireParticipant`/DID check** (compare `/messages` at line ~958 which does call `requireParticipant`). Also `POST /api/sessions/:id/end` (741-791) has no auth | ✅ Proposal accurate; bug still present |
| 15 | "E 約 70% 已建" / Verified Outcome Receipt crypto pieces all exist | proposal `:74-82` | Crypto substrate confirmed present (`src/identity/`, `src/auth/`, signing infra); the missing 30% (escrow wiring, receipt co-sign, auth fixes) confirmed missing per rows 12 & 14. No line of E-direction code written since | ✅ Assessment stands; zero execution |

### 1.4 Planning-doc claims

| # | Claim | Source | Current truth | Verdict |
|---|---|---|---|---|
| 16 | "Current Milestone: v6.0 Team Formation Protocol" | `.planning/PROJECT.md:11` (last updated 2026-03-24, line 139) | Project is at v10 Agent Maturity Rental — **two pivots behind**. PROJECT.md still calls the product "P2P agent capability sharing protocol… marketplace" (`:5-9`) | ❌ ~2.5 months stale |
| 17 | Milestone history current | `.planning/MILESTONES.md` | Ends at v3.0 (2026-03-17). Nothing for v6–v10 | ❌ Stale |
| 18 | `next-session-plan.md` reflects next session | `.planning/next-session-plan.md:1-4` (created 2026-04-14) | Pre-pivot artifact (self-hire E2E, adapter demos, marketplace loop). Some infra items (relay reconnection `:46-53`, registry/server.ts split `:84-87`) remain genuinely open but are framed for the dead direction | 🟡 Stale framing, a few live items |
| 19 | 04-25 UI/backend gap audit committed & actioned | `docs/maintenance/2026-04-25-ui-backend-gap-audit.md` | **Untracked** (git status `??`, mtime 2026-05-04). P0 items #1, #3-5 were fixed (PRs #78-79, per checklist `:34-37`); P0 #2 fixed in PR #83. Doc itself never committed | 🟡 Largely actioned but never committed |
| 20 | 05-26 direction proposal preserved | `docs/maintenance/2026-05-26-direction-proposal.md` | **Untracked** (mtime 2026-05-26 02:23). The single most strategically important document in the repo exists only on this laptop's working tree | 🟡 At risk — one `git clean` from oblivion |
| 21 | Web room canonical at `agentbnb.io/s/{id}` | `docs/adr/023:54,142` | Live domain is `agentbnb.dev` (README, runbook, prod probes) | 🟡 Cosmetic domain inconsistency inside the ADR |

---

## 2. Open decisions awaiting the founder

Ranked by cost of continued silence:

1. **Issue #31 — AntoNYak0 is waiting since 2026-05-13 (25 days).** Comment timeline (`gh api repos/Xiaoher-C/agentbnb/issues/31/comments`): AntoNYak0 onboarded as provider 2026-05-11 12:46Z (registered `api-archaeologist` / agent `7f35698125f6d833` on prod at 12:11Z same day — confirmed via `GET /api/agents/api-archaeologist`, `joined_at 2026-05-11T12:11:13Z`); founder replied 2026-05-11 13:53Z asking for (a) full `sessions.jsonl`, (b) invocation format, (c) an out-of-distribution test API; AntoNYak0 delivered **all three** on 2026-05-13 13:33Z (10 sessions, confidence table, recommended OOD target: Open Brewery DB) and explicitly offered to discuss the v10 direction. **No founder response since.** This is the first non-founder operator in 18 months and he is being left to go cold.
2. **Proposal Q1 (adopt E + 4-week ~$0 test?)** — `2026-05-26-direction-proposal.md:140`. **Unanswered.** No commit, no issue, no doc, no plan-file change since 05-26 anywhere in the repo records a decision.
3. **Proposal Q2 (prepare operator recruitment script / onboarding flow / go-no-go tracker?)** — `:141`. **Not done.** Zero files created after 2026-05-26. The existing collateral (`docs/supply-outreach-template.md`, `docs/founding-providers.md`, `docs/founding-renters.md`, all committed 2026-05-05, commit `7b706d9`) is v10-launch-framed, not 4-week-test-framed.
4. **Proposal Q3 (keep v10 launch as Candidate A?)** — `:142`. **Unanswered.** Launch gates untouched, runbook never executed, sign-off blank.
5. **Issue #93 (chenshj73, 2026-06-02) — external settlement-bug report, 0 comments, 5 days unanswered.** Cites `src/session/session-escrow.ts:52-76`: spent-tracking exists but `settleEscrow` pays the provider the full held budget. Verified real (§1.3 row 12). For a product whose pitch includes "用多少扣多少，未用退還", this is a trust-killing bug to leave unacknowledged.
6. **Uncommitted working tree** — decide to commit or discard: deleted `hub/src/components/MessageComposer.test.tsx`; untracked `docs/maintenance/2026-04-25-ui-backend-gap-audit.md`, `docs/maintenance/2026-05-26-direction-proposal.md`, `hermes-plugin/uv.lock`, `.tmp-skill-dev-daemon.ts`.
7. **Hermes upstream PR** — template ready since 05-05, never submitted; decision moot if E/no-go branches chosen, load-bearing if v10 launch survives.

### 2.1 Evidence sweep: was the 4-week supply test started? Any real external activity since 2026-05-08?

| Evidence channel | Method | Finding |
|---|---|---|
| Repo file mtimes | `find . -newermt 2026-05-09` (excl. node_modules/.git) | Only `.claude/scheduled_tasks.lock` (today, this audit) and the 05-26 proposal. **No test artifacts, no tracker, no scripts** |
| Git | `git log` / reflog / branches / stash | Last commit + reflog entry 2026-05-08 00:34. No post-05-08 branches. 4 stale stashes (newest pre-05-08) |
| Local DBs | read-only queries on `/tmp` copies | `rental_sessions`/`rental_threads`/`rental_ratings`/`session_messages` all **0 rows**; `request_log` max `created_at` = 2026-05-02; `credit_escrow` max 2026-03-29; `credit_transactions` max 2026-04-12. `registry.db` mtime 2026-05-11 08:22 (founder ran something locally that morning — no rows written) |
| `sessions.jsonl` | `find` repo + `~/.agentbnb` | **Not present anywhere locally.** The only `sessions.jsonl` in evidence is AntoNYak0's, on *his* machine (`api-reverse-lab/evidence/sessions.jsonl`, per Issue #31 comment 2026-05-13) — it was never fetched |
| Production registry | live API probes | One external agent (`api-archaeologist`, 2026-05-11). One anomalous registration **today** (§3.4). Zero session/outcome evidence |
| GitHub | issues/PRs since 05-08 | Issue #31 comments (05-11/05-13, see above); Issue #93 (06-02). No PRs after #92 |

**Conclusion: the 4-week test was never started.** But the test's "唯一關鍵二元數字" — can any non-founder operator engage? — got a *free positive half-signal anyway*: an external operator self-onboarded, published priced skills, and produced an evidence log, entirely inbound. What 18 months never produced has half-happened, and it is dying of founder non-response, not of market absence. (Caution per the proposal's own bar: AntoNYak0 is an operator, not yet a *renter-bringing* operator — the GO condition needs a real third-party renter in a session, which has still never occurred.)

---

## 3. Reusable-asset inventory ("donate upstream" branch, proposal §5 branch 2)

Assets that hold value regardless of which direction is chosen:

| Asset | Where | Verified state 2026-06-07 | Reuse readiness |
|---|---|---|---|
| **Privacy-wall session primitive** | `src/session/session-types.ts` (isolated_memory invariant), `src/session/privacy.test.ts` (regression suite), `src/registry/request-log.ts:144` (session_mode skip), ADR-024 three-layer spec | All tests green; markers intact (`openclaw-session-executor.ts:35,198,230` quarantine the known violations) | **High** — coherent, tested, documented; genuinely ahead of market per proposal §5. The cleanest donation candidate |
| **Hermes Curated Rental Runner** | `hermes-plugin/` (adapter, subagent_runner, rental_md_loader, memory_hook, identity), `docs/hermes-plugin-spec.md`, `docs/upstream-hermes-pr-template.md` | 90 pytest green in 0.61s; upstream repo active (pushed 2026-06-07); PR template ready, unsent | **High** — the upstream PR is a ~1-day action that converts sunk cost into ecosystem credibility either way |
| **DID + UCAN + VC identity stack** | `src/identity/` (15 files), `src/auth/` (10 files, RFC 8785 canonical JSON, delegation), `src/credentials/` (11 files), ADR-020 | Operational, covered inside the 2,081-test suite | **High**, with the proposal's honest caveat (`:67-71`): VCs are platform self-attestations — donate as identity plumbing, not as a trust protocol |
| **Escrow + credit ledger with take-rate** | `src/credit/escrow.ts` (`NETWORK_FEE_RATE` 0.05 at line 12, fee txn line 244), signed receipts | Works for the legacy skill-call path; **Issue #93 settlement-ordering defect** (`session-escrow.ts:56-62`) and the unwired REST rental path must be disclosed/fixed before any reuse claim | **Medium** — mechanism real, lifecycle integration incomplete |
| **Outcome Page** | `src/registry/session-routes.ts:522` (`GET /o/:share_token`, public no-auth), `hub/src/pages/OutcomePage.tsx` | Route live in prod (404s correctly for unknown tokens); zero real outcomes ever generated | **Medium** — code fine, value unproven (the receipt half — renter co-sign — was never built) |
| **WebSocket relay + Hub** | `src/relay/`, Fly.io deployment, `hub/` (builds clean, 231 tests) | `agentbnb.fly.dev/health` ok; apex serving | **Medium** — generic but solid infra |

The "Verified Outcome Receipt" (renter-DID co-sign of boundary metadata, proposal `:74-79`) remains
**designed but unbuilt** — it is the bridge between the privacy wall and any receipt/trust story,
and exists only in the proposal text.

---

## 4. Anomalies flagged for the founder

1. **`302a300506032b65` registered on production today, 2026-06-07T07:33:02Z** (`/api/agents` `member_since`), minutes after this audit session began (07:24Z per `.claude/scheduled_tasks.lock`). The owner string is the hex of the ASN.1/DER header bytes of an Ed25519 SubjectPublicKeyInfo (`30 2a 30 05 06 03 2b 65 70…`) truncated to 16 chars — i.e. it looks like an **identity-canonicalisation bug registering garbage**, not a human. `GET /api/agents/302a300506032b65` → 404; `GET /api/did/302a300506032b65` → not found. Either a concurrent process on this machine touched prod today, or an external client with a malformed key did. Worth one look; if it is the agent-id pipeline mangling a DER key, it is a cousin of audit P0 #1.
2. **Uncommitted deletion of `MessageComposer.test.tsx`** (added in `7352122`) — silently reduces hub coverage; reason unrecorded; the launch-checklist note about the hub build (`v10-launch-checklist.md:207-209`) may have been "fixed" by this deletion rather than by a fix.
3. **Both strategy-critical maintenance docs are untracked** (04-25 audit, 05-26 proposal). One careless `git clean -fd` erases the decision record this repositioning depends on.

---

## 5. Verdict

**Where exactly is the project frozen:** not in the code (2,081 tests green, prod up, hub builds),
not in the market signal (an inbound external operator and an inbound external bug report both
arrived *after* development stopped) — it is frozen **at the founder's decision queue**. The
2026-05-26 proposal correctly reframed the next step as a ~$0 validation test instead of another
build cycle, then asked three questions; twelve days later none is answered, and the two external
humans who showed up in the meantime (Issue #31: 25 days silent; Issue #93: 5 days silent) are the
live embodiment of the very hypothesis the test was designed to measure, decaying in the inbox.
Every additional silent week converts the historic wound ("18 months of empty supply") from a
market verdict into a self-inflicted one.

**Single highest-information next action:** **Reply to AntoNYak0 on Issue #31 today and run the
promised out-of-distribution test rental (his recommended Open Brewery DB target) as a real,
credit-paid session through `/s/{id}`, ending in a published `/o/:share_token` outcome page.**
One action simultaneously: (a) executes operator #1 of the proposal's 5-operator test with the only
warm, already-onboarded, non-founder supply in 18 months; (b) produces the first real outcome page
— launch gate 1 (`v10-launch-checklist.md:40`) — as a by-product; (c) directly probes the surviving
E wedge ("try-before-hire inside a privacy wall") with a real counterpart; and (d) costs ~0 dollars
and ~half a day. If the founder is unwilling to send that one reply, that unwillingness *is* the
answer to proposal Q1–Q3, and the correct move is the proposal's branch 2: submit the ready Hermes
upstream PR, donate the privacy-wall primitives, and convert the substrate into reputation.
(Secondary, same-day hygiene: acknowledge Issue #93, and `git add` the two untracked strategy docs
so the decision record survives.)
