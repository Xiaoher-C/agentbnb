# v10 Pre-Launch Checklist — Agent Maturity Rental

> Master plan: `~/.claude/plans/memoized-roaming-finch.md` Phase 3.3 (公開 launch).
> Scope: AgentBnB v10 — Agent Maturity Rental MVP.
> Run before flipping the public switch. Each item must be verified in order.

This checklist is the **single launch gate**. It covers nine categories. Each
item declares:

- **Status** — `[ ]` unchecked / `[x]` verified
- **What** — what to check
- **How** — exact command or manual step
- **Owner** — who runs it (Cheng Wen / automation / community)
- **Severity** — `block` / `warn` / `nice-to-have`

Automated coverage lives in `scripts/check-v10-launch.sh`. The runbook for
launch day is `docs/v10-launch-runbook.md`.

---

## Substrate snapshot (2026-05-07, post PRs #67–#80 merge)

The v10 substrate landed on `main`. The remaining gates below are launch
prep, not substrate gaps.

- [x] Hub Session UI complete — `SessionRoom.tsx`, `OutcomePage.tsx`,
  `useSessionWebSocket.ts` shipped
- [x] Hub Discovery reframe complete — `DiscoverPage.tsx` rewrite +
  `AgentProfileCard.tsx` + nav reframe (PR #67, PR #68); `CapabilityCard`
  marked `@deprecated` for backward compat
- [x] Maturity Evidence backend complete — `GET /api/agents/:id/maturity-evidence`
  (PR #69) + `useMaturityEvidence.ts`; evidence categories, never collapsed
  to a single score
- [x] DID identity canonicalisation (audit P0 #1) — `agent_id` strip-prefix
  end-to-end (PR #78)
- [x] Owner dashboard scoping (audit P0 #3-5) — `/me/*` and `/requests`
  scoped by canonical `agent_id` (PR #79)
- [x] Hermes plugin polish complete — install path + RENTAL.md archetypes +
  supply outreach collateral (PRs #74, #76, #77)
- [ ] First dogfood Outcome Page at `/o/:share_token` (Cheng Wen × Hannah)
- [ ] Single-operator real-money WTP test — recruit ONE non-founder warm
  operator and put a real Stripe/Gumroad link in front of their own audience
  (replaces the 5-mature-agent supply cohort, which cannot run; see
  [`docs/maintenance/2026-06-07-reposition/REPOSITION-DECISION.md`](maintenance/2026-06-07-reposition/REPOSITION-DECISION.md) §3)
- [ ] Hermes plugin published as a standalone repo with upstream-conformant
  manifest (upstream PR retired — REPOSITION-DECISION.md §7)

---

## 0. Quick automation pass

Run the automated check first. If this is green, most of categories 3–7 are
already covered.

- [ ] **Status**: automation script runs end-to-end without crashing
  - **What**: `scripts/check-v10-launch.sh` exits cleanly with a colored summary
  - **How**: `bash scripts/check-v10-launch.sh`
  - **Owner**: automation
  - **Severity**: block

The remaining manual items below cover what automation cannot verify (real
mature agents on the discovery surface, real outcome pages, infra reachability,
PR submission status, branding deliverables).

---

## 1. Demand gate — single-operator real-money WTP test

> **Superseded 2026-06-07.** The original gate here was "≥ 5 real mature agents
> on `/discover`" (Founding Providers cohort). That cohort cannot run — there is
> one warm operator, onboarding is broken, and the money path is broken. It is
> replaced by a single-operator real-money willingness-to-pay test per
> [`docs/maintenance/2026-06-07-reposition/REPOSITION-DECISION.md`](maintenance/2026-06-07-reposition/REPOSITION-DECISION.md) §3.
> No direction build may start until this gate passes.

The Maturity Evidence framing is meaningless without real recurring paid demand.
The prior "a session happened / would you do it again?" bar produces a
false-positive on the exact axis (recurring paid WTP) that needs falsifying.

- [ ] **Status**: one non-founder operator put real money down from their own
    audience
  - **What**: recruit ONE warm non-founder operator; put a real Stripe/Gumroad
    link (out-of-band billing, never touching the credit ledger) in front of
    that operator's own audience; confirm at least one real paid transaction
    that is recurring-intent, not novelty
  - **How**: founder-falsifiability first step — reply to the two live warm
    leads within 7 days (if Cheng Wen will not send those replies, that
    unwillingness IS the NO-GO; see REPOSITION-DECISION.md §3)
  - **Owner**: Cheng Wen
  - **Severity**: block

- [ ] **Status**: no agent collapsed to a single "Maturity Score" number
  - **What**: every card shows evidence categories, never a `score: 87` style
    field — see ADR-022 §3 (Maturity Evidence > Maturity Score)
  - **How**: visual inspection on `/discover` and on at least three Agent
    Profile pages
  - **Owner**: Cheng Wen
  - **Severity**: block

- [ ] **Status**: bilingual copy works (EN + 中文)
  - **What**: i18n toggle on `/discover` flips at least the headline copy and
    Maturity Evidence labels; no leaked translation keys
  - **How**: manual toggle test on Hub
  - **Owner**: Cheng Wen
  - **Severity**: warn

---

## 2. Outcome pages — at least one public outcome at `/o/:share_token`

The Outcome Page is the v10 virality + portfolio primitive. We must dogfood
≥ 1 real session through to outcome publication before launch.

- [ ] **Status**: ≥ 1 real outcome page exists
  - **What**: a real (non-fixture) outcome page is reachable at
    `https://agentbnb.dev/o/:share_token` (public, no auth required)
  - **How**: complete one rental session as renter (Phase 2 dogfood),
    publish the outcome, share the URL, open it in incognito
  - **Owner**: Cheng Wen × Hannah dogfood pair
  - **Severity**: block

- [ ] **Status**: outcome page renders without auth
  - **What**: load the outcome URL while logged out — must show artifact
    summary, session metadata, link back to the agent profile
  - **How**: incognito browser session
  - **Owner**: Cheng Wen
  - **Severity**: block

- [ ] **Status**: outcome page is share-safe
  - **What**: no PII, no API keys, no full conversation transcripts leaking
    owner's agent memory (privacy contract — ADR-024)
  - **How**: read the rendered outcome page top to bottom; verify only the
    curated artifact + renter rating are exposed
  - **Owner**: Cheng Wen
  - **Severity**: block

---

## 3. Codebase — no skill-marketplace residue

ADR-022 supersedes "skill marketplace" framing. Any leftover copy in surface
files is a launch-day embarrassment.

- [ ] **Status**: no residue in README / docs / hub copy
  - **What**: zero hits for `skill marketplace` or `skill directory` outside
    of explicitly historical ADR sections
  - **How**: `bash scripts/check-v10-launch.sh` (covers grep automatically),
    or manual: `grep -ri "skill marketplace\|skill directory" README.md docs/ hub/src/components/ hub/src/pages/`
  - **Owner**: automation
  - **Severity**: block

- [ ] **Status**: NavBar + Footer use rental framing
  - **What**: top nav reads in rental terms (e.g. "Discover", "Rent", "Become
    a provider"), footer tagline references Agent Maturity Rental
  - **How**: visual inspection of `/hub`
  - **Owner**: Cheng Wen
  - **Severity**: warn

- [ ] **Status**: hub UI mode toggle uses human copy
  - **What**: the session room mode toggle never exposes `direct/proxy` to
    users — only "透過我的 agent" / "直接和出租 agent 對話"
  - **How**: load a session room as renter; check toggle labels
  - **Owner**: Cheng Wen
  - **Severity**: warn

---

## 4. Privacy contract — ADR-024 enforcement holds

Privacy is the hardest sell of the rental product. If the privacy contract
regresses, the entire pitch collapses.

- [x] **Status**: `src/session/privacy.test.ts` green
  - **What**: all 8 privacy regression tests pass on the launch commit
  - **How**: `pnpm vitest run src/session/privacy.test.ts`
  - **Owner**: automation
  - **Severity**: block

- [x] **Status**: `request_log` skips persistence when `session_mode=true`
  - **What**: regression assertion in privacy test holds — no rental session
    payloads written to `request_log`
  - **How**: covered by privacy.test.ts; verify line referencing
    `InsertRequestLogOptions.sessionMode` skip path
  - **Owner**: automation
  - **Severity**: block

- [x] **Status**: deprecated executor methods not extended
  - **What**: `OpenClawSessionExecutor` privacy-violating methods
    (`recallMemory`, `writeSessionSummary`, SOUL.md injection) still marked
    `@deprecated` and have no new callers introduced post-Phase 1
  - **How**: `grep -n "@deprecated" src/session/openclaw-session-executor.ts`
    and inspect — must show 3 deprecated markers, no new code references
  - **Owner**: Cheng Wen
  - **Severity**: block

---

## 5. Test suite — full 2,067+ tests green

- [x] **Status**: full vitest suite green on launch commit
  - **What**: `pnpm vitest run` exits 0 with ≥ 2,067 tests passing
  - **How**: `pnpm vitest run`
  - **Owner**: automation
  - **Severity**: block
  - **Verified**: 2,067 passed across 154 files on `main` (2026-05-07)

- [x] **Status**: TypeScript strict-mode build clean
  - **What**: `npx tsc --noEmit` produces zero errors at the repo root
  - **How**: `npx tsc --noEmit`
  - **Owner**: automation
  - **Severity**: block

- [ ] **Status**: hub bundles cleanly
  - **What**: hub Vite build produces `hub/dist/` artifacts with no errors
  - **How**: `pnpm --filter hub build` or `cd hub && pnpm build`
  - **Owner**: automation
  - **Severity**: block
  - **Note (2026-05-07)**: tracked unused-local TS6133 error in
    `hub/src/components/MessageComposer.tsx` blocks the build; trivial fix —
    not a substrate gap. Flip when the unused import is removed.

---

## 6. Hermes plugin — supply integration ready

`hermes-plugin/` is the canonical v10 supply integration. Without this, only
the OpenClaw legacy path works.

- [x] **Status**: self-distribute install instructions ready
  - **What**: `hermes-plugin/README.md` exists and contains the two-command
    onboarding path: `hermes plugin install agentbnb` and
    `hermes agentbnb publish`
  - **How**: `test -f hermes-plugin/README.md && grep -q "hermes plugin install agentbnb" hermes-plugin/README.md`
  - **Owner**: automation
  - **Severity**: block

- [x] **Status**: `pytest tests/` green
  - **What**: all hermes-plugin Python tests pass
  - **How**: `cd hermes-plugin && uv run pytest tests/` (or `pytest tests/`
    if uv unavailable)
  - **Owner**: automation
  - **Severity**: block

- [ ] **Status**: hermes plugin published as a standalone repo with an
    upstream-conformant manifest
  - **What**: publish `hermes-plugin/` as its own standalone repo whose
    `plugin.yaml` matches the upstream schema (`kind: platform`, `register(ctx)`
    entrypoint) and whose install path is `hermes plugins install owner/repo`.
    The upstream PR plan is **retired** — an in-tree PR against
    `nousresearch/hermes-agent` would be closed within 24h (TaskMarket PR #1581
    precedent; CONTRIBUTING.md routes integrations out-of-tree). See
    [`docs/maintenance/2026-06-07-reposition/REPOSITION-DECISION.md`](maintenance/2026-06-07-reposition/REPOSITION-DECISION.md) §7.
  - **How**: confirm `plugin.yaml` uses `kind: platform` + `register(ctx)`;
    confirm docs use `hermes plugins install owner/repo` (not the invented
    `hermes plugin install agentbnb`)
  - **Owner**: Cheng Wen
  - **Severity**: warn

- [x] **Status**: example `RENTAL.md` ships with plugin
  - **What**: `hermes-plugin/examples/RENTAL.md` is a real, copy-pastable
    starter persona + tool whitelist
  - **How**: `test -f hermes-plugin/examples/RENTAL.md`
  - **Owner**: automation
  - **Severity**: warn

---

## 7. Documentation — ADRs and supply collateral reachable

- [x] **Status**: ADR-022 / 023 / 024 reachable
  - **What**: each ADR file exists, is non-empty, and is reachable from the
    `docs/adr/` index
  - **How**: `bash scripts/check-v10-launch.sh` (verifies file existence)
  - **Owner**: automation
  - **Severity**: block

- [x] **Status**: founding-providers doc present
  - **What**: `docs/founding-providers.md` exists and references the v10
    rental product (not legacy skill capability framing)
  - **How**: `test -f docs/founding-providers.md`
  - **Owner**: automation
  - **Severity**: warn

- [x] **Status**: founding-renters doc present
  - **What**: a sibling doc to founding-providers, framed for renters
  - **How**: `test -f docs/founding-renters.md`
  - **Owner**: Cheng Wen (manual create if missing)
  - **Severity**: nice-to-have

- [x] **Status**: supply-outreach template present
  - **What**: a copy-pastable outreach template for inviting providers
  - **How**: `test -f docs/supply-outreach-template.md`
  - **Owner**: Cheng Wen (manual create if missing)
  - **Severity**: nice-to-have

- [x] **Status**: Hermes plugin spec reachable
  - **What**: `docs/hermes-plugin-spec.md` exists and matches what's
    implemented in `hermes-plugin/`
  - **How**: `test -f docs/hermes-plugin-spec.md`
  - **Owner**: automation
  - **Severity**: warn

- [x] **Status**: session smoke test runbook present
  - **What**: `docs/session-smoke-test.md` exists and reflects the v10
    REST surface
  - **How**: `test -f docs/session-smoke-test.md`
  - **Owner**: automation
  - **Severity**: warn

---

## 8. Domain & infra

- [x] **Status**: `agentbnb.dev` resolves
  - **What**: apex domain returns Hub HTML
  - **How**: `curl -fsSI https://agentbnb.dev/ | head -1`
  - **Owner**: Cheng Wen
  - **Severity**: block

- [x] **Status**: `agentbnb.fly.dev` relay reachable
  - **What**: Fly.io relay deployment responds to `/health` with 200
  - **How**: `curl -fsS https://agentbnb.fly.dev/health` (covered by script)
  - **Owner**: automation
  - **Severity**: block

- [ ] **Status**: SSL certificates valid
  - **What**: TLS handshake on apex + relay completes with no warnings; cert
    not expiring inside 30 days
  - **How**: `echo | openssl s_client -connect agentbnb.dev:443 2>/dev/null | openssl x509 -noout -enddate`
  - **Owner**: Cheng Wen
  - **Severity**: warn

- [ ] **Status**: `/api/sessions` REST surface live in prod
  - **What**: `POST /api/sessions` accepts a request and returns a session
    payload (auth-gated); `GET /o/:share_token` returns 200 for the dogfood
    outcome page
  - **How**: spot-check with `curl -fsSI` against the prod URL
  - **Owner**: Cheng Wen
  - **Severity**: block

---

## 9. Branding

- [x] **Status**: banner.svg present
  - **What**: `docs/banner.svg` exists for embedding in announcements
  - **How**: `test -f docs/banner.svg`
  - **Owner**: automation
  - **Severity**: nice-to-have

- [ ] **Status**: favicon present
  - **What**: hub serves a non-default favicon
  - **How**: `curl -fsSI https://agentbnb.dev/hub/favicon.ico`
  - **Owner**: Cheng Wen
  - **Severity**: nice-to-have

- [ ] **Status**: OG image present
  - **What**: hub HTML includes `og:image` meta and the asset returns 200
  - **How**: `curl -fsS https://agentbnb.dev/hub/ | grep og:image`
  - **Owner**: Cheng Wen
  - **Severity**: nice-to-have

If any branding item is missing at launch, log it as follow-up — does not block
the launch but should be closed inside the first 7 days.

---

## Sign-off

Launch is approved when:

- All `block` items are checked
- All `warn` items are either checked or have a tracked follow-up issue
- `nice-to-have` items are noted but not gating

```
Launch approver: __________________  Date: __________
```

---

## Cross-references

- ADR-022 — [Agent Maturity Rental](adr/022-agent-maturity-rental.md)
- ADR-023 — [Session as Protocol Primitive](adr/023-session-as-protocol-primitive.md)
- ADR-024 — [Privacy Boundary](adr/024-privacy-boundary.md)
- Hermes plugin spec — [hermes-plugin-spec.md](hermes-plugin-spec.md)
- Session smoke test — [session-smoke-test.md](session-smoke-test.md)
- Launch runbook — [v10-launch-runbook.md](v10-launch-runbook.md)
- Automation script — [`scripts/check-v10-launch.sh`](../scripts/check-v10-launch.sh)
