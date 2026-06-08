# AgentBnB Internal Repositioning Dossier — Ground Truth (2026-06-07)

> Consolidated from four read-only audits in `internal/` (code-health, e-slice-readiness,
> hermes-supply, strategy-consistency). Every claim carries a `file:line` or `report` citation.
> Conflicts between reports were re-checked against code by the synthesizer; resolutions noted inline.
> Repo `@ main = 8401140`, last commit 2026-05-08; frozen ~30 days.

---

## 0. The one-sentence diagnosis

The project is **frozen at the founder's decision queue, not in the code**: the TS core, Hub, and Python plugin all build/typecheck/pass 100% of tests once a one-command env repair is applied, while the *first external supply operator in 18 months* and an *external financial-bug report* both arrived **after** dev stopped and are decaying unanswered (strategy-consistency §0, §5; code-health §11).

---

## 1. What is REAL vs CLAIMED (decision-ranked)

| Area | Claimed | Real | Verdict |
|---|---|---|---|
| Test suite | "2,067 across 154 files passing" (CLAUDE.md) | **2,081/2,081 across 155 files green** after `pnpm rebuild better-sqlite3`; **as-found 53% (1098/2081) failed** from a Node ABI mismatch (binary built on Node 25/ABI 141, runtime Node 24/ABI 137) (code-health §2) | 🟡 honest-but-stale; **but the green suite hides the #93 bug** |
| Session escrow lifecycle | ADR-023:157-158, RentSessionModal.tsx:396 "用多少扣多少，未用退還" | **BROKEN — full budget settled to provider on any spend** (`session-escrow.ts:56-62`); REST path **never touches the ledger** (`session-routes.ts` imports no credit module; `credit_refunded` at :278 is arithmetic on a never-debited column) | ❌ CRITICAL — see §2 |
| Privacy contract (ADR-024) | "three layers, all enforced by code" | **Holds in the deployed Hub path**: `request-log.ts:144` skips persistence on `sessionMode===true`; Hub renter room sets it (`useSessionWebSocket.ts:202`); 3 `@deprecated` markers + privacy.test.ts green. **Plugin-side it is inert**: `grep session_mode hermes-plugin/` → 0 (hermes-supply §2.4) | 🟡 real via Hub, FALSE via plugin — see §4 |
| Hermes two-command onboarding | `hermes plugin install agentbnb && hermes agentbnb publish` | **Neither command can succeed** — a stack of independent breaks (hermes-supply §2) — see §3 | ❌ demoware |
| Live supply | launch gate: ≥5 mature agents on `/discover` | **8 owners on prod, 7 founder-linked**; 1 genuine external (`api-archaeologist`, joined 2026-05-11) with **0 sessions / 0 artifacts / 0 verified tools**; 1 anomalous garbage registration today (strategy-consistency §1.2 #8, §4) | ❌ gate unmet; first-ever external supply exists but cold |
| v10 Phase 3 "in progress" | CLAUDE.md | **Nothing progressed since 2026-05-08**; all 3 launch gates `[ ]`; 4-week supply test never started; 0 rental_sessions/threads/ratings/messages rows in local+prod DB (strategy-consistency §1.2 #6-#10, §2.1) | ❌ frozen |
| Hermes upstream PR | CLAUDE.md "contributed to nousresearch/hermes-agent" | `gh search prs --repo nousresearch/hermes-agent agentbnb` → **empty**; template ready since 2026-05-05, never sent (strategy-consistency §1.2 #9) | ❌ aspirational |
| Production | — | `agentbnb.dev/health` → `200 {"status":"ok"}` after a month untouched (code-health §6); apex 302→/hub, relay/api respond | ✅ live, idling |

---

## 2. CRITICAL: session-escrow over-settle (Issue #93) — launch blocker

External reviewer `chenshj73` filed **#93 on 2026-06-02, 0 comments, 5 days unanswered**; the claim is correct (code-health §9, e-slice claim 2, strategy-consistency §1.3 row 12 — all three agree, synthesizer re-verified):

- Docstring promises refund (`session-escrow.ts:8-11, 45-47`); actual code settles **full** escrow whenever `spent > 0` (`session-escrow.ts:56-62`). In-memory `spent` is reduced to a boolean at settlement.
- **The test codifies the bug**: `session.test.ts:74-78` deducts 6 of 20 then asserts provider receives `20*0.95=19` (×2 first-provider bonus = 38) — green. The 2,081 pass rate gives **false assurance on the core monetary path**.
- Net: a renter who escrows 100 and spends 1 **forfeits all 100**. Breaks the v10 "60-min session with a budget" pitch in the renter's disfavor.
- e-slice adds nuance: the two session systems are *partially and dangerously connected* — the legacy WS `SessionManager` can hold real escrow while the REST layer + Outcome Page report `credit_used: 0` regardless (e-slice claim 2).

---

## 3. The E-slice build cost (Candidate E)

Proposal claims "~70% built, 2-3 weeks, ~4 backend + ~3 hub files". Verdict: **OPTIMISTIC** (e-slice claim 5).

- "70% of *primitives*" is fair; crypto substrate confirmed present, but signing is in `src/credit/signing.ts`, **not** `src/identity/` (e-slice claim 4 path correction).
- The missing 30% is **the only part where money moves correctly**. Realistic: **~7-9 backend files (2-3 new), ~4-5 hub files, one new ledger primitive (partial-settle), one architecture decision; 3-5 weeks solo incl. tests** (e-slice claim 5).
- **Auth is worse than the proposal said** (e-slice claim 1): of 12 rental endpoints, **6 have zero auth** (create/get/end/outcome/rating/threads/thread-complete — `session-routes.ts:556,721,741,794,825,870,910`), and the 4 "participant-only" ones trust a **spoofable plain header** (`extractCallerDid` at `session-routes.ts:314-329` verifies no signature). A production Ed25519 verifier (`identity-auth.ts`) exists one file away, is used by 5 other route files, but **never imported by session-routes**. Bonus defect: thread-complete reads only `:tid`, ignores `:id` (`session-routes.ts:924`) — any thread in any session completable by anyone, feeding `tasks_done` on public Outcome Pages.
- `settleEscrow` 5% network_fee split confirmed present (`escrow.ts:12, 222, 244`) (e-slice claim 3; strategy-consistency row 13).
- ⚠️ The `e-slice-readiness.md` report is itself **truncated at line 50** (ends mid-sentence); its scorecard is complete and usable, but the detailed Claim-2/4/5 sections are partial.

---

## 4. Hermes plugin (canonical supply) — the onboarding does not exist

**0 of 5 founding providers survive the documented funnel** (hermes-supply §7). Breaks at every layer:

1. **install**: `hermes plugin install agentbnb` takes a git URL/`owner/repo`, not a registry name; all three doc-named repos 404 (`Xiaoher-C/agentbnb-hermes-plugin`, `agentbnb/hermes-plugin-agentbnb`, `agentbnb/hermes-plugin-agentbnb`); release tarball never cut (`git tag|grep hermes` empty) (hermes-supply §2.1).
2. **load**: no root `__init__.py` with `register(ctx)`; manifest uses invented keys (`type:`/`entry:`/`api:`) vs upstream `kind:` schema; CLI never calls `register_cli_command` → `hermes agentbnb publish` never exists (hermes-supply §2.1).
3. **publish**: 4 stacked failures — wrong path `/api/cards` vs real `/cards` (404); **raw 32-byte key hex vs Hub's required DER/SPKI** (`identity.py:207` vs `signing.ts:133`) → 401 + two disjoint agent-id derivation spaces; payload fails `CapabilityCardSchema` (400); server returns 201 but plugin demands 200 (hermes-supply §2.2).
4. **serve**: no `serve`/`run` command, no daemon, nothing instantiates the adapter — a published provider is invisible to the relay (hermes-supply §3).
5. **the rental itself is `EchoSubagent`** returning "received N chars" — **no real agent has ever answered a rental message through this plugin** (`subagent_runner.py:108-118`) (hermes-supply §3).
6. Docs make ≥3 **verifiably false** claims (CHANGELOG "session_mode=true set on all calls"; README "three layers enforced by code"; README "actively developed in feat/v10-rental-mvp") (hermes-supply §2.4).
- Local quality is real but boundary-blind: 90 pytest green in <1s, all-mocked Hub; ruff 1 error, mypy --strict 13 errors incl. undeclared `fastapi` dep that `plugin.yaml` points at (code-health §7, hermes-supply §1).
- **OpenClaw fallback path is the only one that can answer a renter today — and it violates ADR-024** (`recallMemory`/`writeSessionSummary`/SOUL.md injection, all `@deprecated VIOLATES ADR-024`, `openclaw-session-executor.ts:35,198,230`) (hermes-supply §6). The privacy wall is the entire E-wedge; the only working supply path falsifies it.

---

## 5. Frozen-state diagnosis & the abandonment trail

- **Last activity by area**: src 2026-05-07, hub 2026-05-08, hermes-plugin 2026-05-07, skills 2026-04-18 (code-health §6).
- Repo tells abandonment: deleted-but-uncommitted `MessageComposer.test.tsx` (**passing 7/7 when restored — not failure-driven**, code-health §5; confirmed still ` D` in worktree); **both strategy-critical docs untracked** (the 05-26 proposal driving this very decision is one `git clean` from oblivion); `hermes-plugin/uv.lock` untracked+un-ignored; 22 stale agent worktrees, 4 stashes, 40+ stale branches; broken local test env nobody noticed for a month (code-health §6, strategy-consistency §4).
- **CI blind spots**: `packages/` (74+ green tests gating nothing — skill-inspector is imported by `skill-routes.ts`) and the entire hermes-plugin (90 tests + failing mypy) are outside CI; CI pins pnpm 9 vs local 10 (code-health §8).
- **Security debt small/cheap**: prod highs `fastify` 5.8.2 (body-validation bypass) and `react-router` 7.13.1 (DoS), both in-range patch bumps; rest dev-only (code-health §10).
- **The free positive half-signal**: `api-archaeologist`/AntoNYak0 self-onboarded to prod 2026-05-11, delivered all 3 founder asks (sessions.jsonl, invocation format, OOD target = Open Brewery DB) on 2026-05-13, **waiting 25 days**. First non-founder operator in 18 months — but an *operator*, not yet a *renter-bringing* operator (the GO bar needs a real third-party renter in a session, never achieved) (strategy-consistency §2, §2.1).

---

## 6. Contradictions resolved

1. **Privacy "Holds" (strategy) vs "inert" (hermes-supply)** → No real conflict. Re-verified: skip path honors `sessionMode` (`request-log.ts:144`), Hub sets it (`useSessionWebSocket.ts:202`), plugin grep returns 0. **Both true: enforced in Hub path, not via plugin.** Recorded in §1/§4.
2. **Escrow #93** → All three reports agree; synthesizer re-read `session-escrow.ts:56-62` + `session.test.ts:74-78`. Confirmed. e-slice's "partially connected" framing is additive, not contradictory.
3. **Signing location** → CLAUDE.md/proposal imply `src/identity/`; e-slice claim 4 corrects to `src/credit/signing.ts` (confirmed via hermes-supply §2.2 citing same file). Use `src/credit/signing.ts`.
4. **CLAUDE.md vs reality** → "Phase 3 in progress" / "contributed to nousresearch" / "2,067 passing" are all stale or aspirational vs frozen reality (strategy-consistency §1.2). CLAUDE.md should not be trusted as current status.
