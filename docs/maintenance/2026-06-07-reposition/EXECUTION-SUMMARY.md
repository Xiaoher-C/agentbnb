# 2026-06-07 Reposition Pipeline — Execution Summary

> One-day autonomous pipeline: 內部檢視 → 外部調研 → 重新定位 → 自主開發.
> ~70 agents across 5 workflows. All work LOCAL — nothing pushed, nothing posted.

## Pipeline

| Stage | Output |
|---|---|
| 內部檢視 (6 auditors + 3 gap-fill) | `INTERNAL-DOSSIER.md` + `internal/*.md` |
| 外部調研 (6 researchers) | `EXTERNAL-DOSSIER.md` + `external/*.md` |
| 重新定位 (5 strategists × 2 red-teams + synthesis) | `REPOSITION-DECISION.md` |
| 創辦人決策 (Cheng Wen, 2026-06-07) | see below |
| 自主開發 (3 build workflows) | 21 commits on 3 stacked branches |

## Founder decisions (recorded)

1. Reply to Issues #31/#93 within 7 days — **YES** (drafts: `issue-reply-drafts.md`)
2. Accept indie/lifestyle ceiling — **NO** (venture framing retained; Discover demotion deferred)
3. Run real-money WTP test before building — **NO, build directly** (DB1 unlocked by fiat)
4. Salvage branch as default on failure — **YES, committed**

## Branches (stacked, local only, all gates green)

### `chore/no-regret-2026-06-07` (9 commits)
- #93 fix: `settleEscrowPartial` primitive — settle spent / refund remainder / fee on spent only
- Ed25519 `tryVerifyIdentity` on all rental routes; thread-complete scoped to session; rater identity bound to verified caller
- Hermes plugin manifest conformance (`kind: platform`, `register(ctx)`, fastapi declared, mypy 13→0, `session_mode` actually sent)
- fastify 5.8.5 / react-router 7.17 security patches; strategy docs tracked in git; CLAUDE.md/checklist aligned to reality
- Issue reply drafts for #93/#31/#2 (NOT sent — founder review required)

### `feat/money-loop-receipt-2026-06-07` (7 commits) — DB1
- Hold escrow **before** INSERT on session create (402 on insufficient; compensating release on failure)
- Per-task spend (`per_task_base_rate`, default 10), persisted in DB
- Settle-spent/refund-remainder on `/end`; `ESCROW_ALREADY_SETTLED`→409; status `settled`
- Legacy WS relay path money-inert for rentals — **settle exactly once**
- `OutcomeReceipt` schema + `receipt_json` migration; `POST /api/sessions/:id/receipt` (server-rebuilt claim, signature verified before persist, renter-bound via `deriveAgentId`)
- Hub signs receipt on session end; "Verified by renter" badge on public Outcome Page
- Cross-impl canonical-JSON lock test (browser ↔ server byte equality)

### `feat/launch-readiness-2026-06-07` (5 commits) — DB3/DB4 + E2E
- **Live-server E2E smoke: full renter funnel PASS** (`internal/e2e-smoke-2026-06-07.md`) — publish → fund → hold → spend → settle split verified against ledger → co-signed receipt → tamper rejected → public `/o/` with receipt, zero conversation content persisted
- Smoke Gap #1 fixed: voucher-funded escrow refunds no longer convert to spendable balance
- Smoke Gap #2 fixed: thread title/description redacted from public `/o/` (ADR-024)
- Track A (DB4): content sinks gated for rental sessions (`session.failed` last_messages, relay `session_mode` by construction, owner context residue cleanup) + privacy tests extended to real sinks
- Track B: bootstrap-credit on-ramp for new Hub renters (idempotent, Sybil-dedup respected, 402 copy improved)
- Track C (DB3): MCP renter-side rental lifecycle tools (discover → profile → create → threads → end → outcome/receipt), signed with local identity, `session_mode: true`
- Review fixes: messages/files routes upgraded to verified identity; `session-executor` switched to `execFileSync` argv form (closes the long-standing v3.0-audit shell-injection finding); MCP propagates `session_mode`

## Test state

`pnpm rebuild better-sqlite3` once per environment, then: root **2,186** tests / 160 files, hub **248**, hermes-plugin **106** — all green. typecheck/lint/builds clean.

## Founder action list (blocking, only Cheng Wen can do these)

1. **Review + send** the three issue replies (`issue-reply-drafts.md`). #93's "fix in progress" is now "fix landed with tests" — the stronger truth.
2. **Approve push + PRs** for the three branches (suggested order: no-regret → money-loop → launch-readiness, or one combined PR).
3. **Deploy + dogfood**: run the Cheng Wen × Hannah session on prod to produce the first real `/o/:share_token` outcome page (launch gate 1). The E2E report is the runbook.
4. **Decide DB5** (full Hermes supply repair, multi-week): its decision-doc gate ("Hermes is the supply path AND WTP proved demand") is NOT satisfied — supply for the dogfood can run via the claude-code executor path instead. Alternatives: invest in Hermes repair / lean on MCP+claude-code / wait for dogfood signal.
5. (Deferred by decision 2) Discover/nav demotion — kill list item held pending your venture framing.

## Outstanding (non-blocking)

- 5 MEDIUM + 4 LOW review findings (skipped by design; listed in workflow outputs)
- DB5 Hermes plugin supply repair (echo stub → real subagent; install/publish/serve path)
- Outcome page `messages`/`files` counts (explicitly out of scope per build map)
- 22 stale worktrees / 4 stashes / 40+ stale branches (destructive cleanup — left for founder)
