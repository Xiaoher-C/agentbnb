# Code Health Audit — Ground Truth (2026-06-07)

**Auditor**: Claude Code (read-only audit subagent)
**Repo**: `/Users/leyufounder/Github/agentbnb` @ `main` = `8401140` (last commit 2026-05-08 00:34 +0800)
**Purpose**: Feed the repositioning decision with a brutally honest snapshot of what the codebase actually is, one month after the last commit.

**Audit hygiene disclosure**: No source, config, or doc files were modified. Two environment-only actions were taken to separate *environment rot* from *code rot*: (1) `pnpm rebuild better-sqlite3` (rebuilds a native binary inside `node_modules/` — not source), and (2) the deleted `MessageComposer.test.tsx` was executed in a throwaway `git clone` under `/tmp` (since deleted), never in the working tree. A working-tree restore attempt was correctly blocked by the read-only sandbox policy. Python tests ran in a venv at `/tmp/hermes-plugin-venv` with `PYTHONDONTWRITEBYTECODE=1`.

---

## 1. Executive summary

The code is in much better shape than the environment, the repo hygiene, or the economics. Headline results:

| Check | Result |
|---|---|
| Backend tests (`pnpm vitest run`), as found | **FAIL — 80/155 files failed, 974/2081 tests failed** (env-caused) |
| Backend tests, after rebuilding better-sqlite3 | **PASS — 155/155 files, 2081/2081 tests** |
| `pnpm typecheck` (`tsc --noEmit`) | **PASS, zero errors** |
| `pnpm lint` (eslint) | **PASS — 0 errors, 77 warnings** |
| Hub build (`tsc --noEmit && vite build`) | **PASS in 6.3s** (but 401.6 kB gzip single bundle) |
| Hub tests | **PASS — 31 files, 231 tests** (with 1 test file deleted from working tree) |
| Deleted `MessageComposer.test.tsx` | **Passes 7/7 when restored** — deletion was not failure-driven |
| hermes-plugin pytest | **PASS — 90 tests in 1.31s** |
| hermes-plugin ruff / mypy --strict | 1 lint error / **13 type errors incl. undeclared `fastapi` dependency** |
| packages/ tests (skill-inspector, adapter) | **PASS — 55 + 19 tests, but CI never runs them** |
| Security audit | 38 root vulns (1 critical, 5 high) + 3 hub vulns (1 critical, 1 high) |
| Production (`https://agentbnb.dev/health`) | **200 `{"status":"ok"}`** — still live after a month untouched |
| Open external bug report (issue #93, 2026-06-02) | **CONFIRMED REAL — renters lose their full unspent session budget** |

The single most important finding for a repositioning decision is **#93** (section 9): the core v10 rental primitive — the session escrow — settles the renter's *entire held budget* to the provider whenever any spend occurred. The "refund the remainder" behavior documented in the class's own docstring does not exist, and the test suite *codifies the bug* as expected behavior. An outside reviewer found this and reported it on 2026-06-02; it has sat unanswered for 5 days.

---

## 2. Test suite — claimed vs. actual

**Claim** (CLAUDE.md, "Current State"): *"Tests: 2,067 passing across 154 files (verified `pnpm vitest run` on `main`)"*.

**Actual, as found (first run, 2026-06-07 15:30)**:

```
Test Files  80 failed | 75 passed (155)
     Tests  974 failed | 1098 passed | 9 skipped (2081)
Duration    26.60s
```

So on this machine today, **only 1,098 of 2,081 tests pass** — 53% — not 2,067.

**Root cause** — a single environment fault, not code rot. Every failure traced to:

```
The module '.../node_modules/.pnpm/better-sqlite3@11.10.0/.../better_sqlite3.node'
was compiled against a different Node.js version using NODE_MODULE_VERSION 141.
This version of Node.js requires NODE_MODULE_VERSION 137.
```

- Current runtime: Node `v24.13.1` via nvm (ABI 137), matching `.nvmrc` (`24`).
- The native binary was built under a **Node 25.x** toolchain (ABI 141) — i.e., someone ran an install/build *outside* the engine range that `package.json:111` itself declares (`"node": ">=20.0.0 <25.0.0"`).
- Failure mode: every test that opens SQLite crashed in `beforeEach`, producing cascading `Cannot read properties of undefined (reading 'close')` in `afterEach` (e.g. `src/session/session.test.ts:31`, `:140`).

**Actual, after `pnpm rebuild better-sqlite3` (environment repair only)**:

```
Test Files  155 passed (155)
     Tests  2081 passed (2081)
Duration    39.50s
```

**Verdict on the claim**: the CLAUDE.md number was honest when written (suite has since grown 2,067 → 2,081 tests, 154 → 155 files), and the code passes 100% once the environment is repaired. But the dev environment on the founder's machine has been silently broken — anyone running tests locally in the past weeks saw a 53% pass rate and apparently nobody noticed, which is itself a signal that nobody ran the tests for a month.

Note: the 9 tests reported "skipped" in the broken run all executed and passed in the green run (they appear to be conditionally skipped when DB setup fails).

---

## 3. Typecheck and lint

- `pnpm typecheck` (`tsc --noEmit`, `package.json:53`): **exits 0, zero errors**. (Prerequisite `packages/skill-inspector/dist/` already existed.)
- `pnpm lint` (`eslint src/`, `package.json:52`): **exits 0** — `✖ 77 problems (0 errors, 77 warnings)`. Warnings are all low-grade `no-unused-vars`/`prefer-const` (e.g. `src/session/privacy.test.ts:109`, `src/skills/publish-capability.ts:62`). Cosmetic, not rot.

---

## 4. Hub build health

`cd hub && pnpm build` (`hub/package.json:8` → `tsc --noEmit && vite build`): **succeeds in 6.29s**, 2,914 modules.

Two quality flags from the build output itself:

1. **Bundle size**: `dist/assets/index-CMgKXO6I.js` = **1,353.24 kB minified / 401.61 kB gzip** in a *single chunk*. Vite warns about >500 kB chunks; there is zero code-splitting. For a product whose Hub is described in CLAUDE.md as "the recruiting tool — must be visually polished", a 1.35 MB monolithic bundle (recharts + reactflow + motion + react-markdown all eagerly loaded) is the opposite of polished loading behavior.
2. **Mixed static/dynamic import** of `hub/src/lib/authHeaders.ts` (dynamically imported by `App.tsx`, statically by 16 other files) — the dynamic import is dead weight.

Hub tests: `cd hub && pnpm test` → **31 files / 231 tests, all pass, 3.06s** — in the current working tree, i.e. *without* `MessageComposer.test.tsx` (see next section).

---

## 5. The deleted `MessageComposer.test.tsx` — forensics

`git status` shows ` D hub/src/components/MessageComposer.test.tsx` — deleted in the working tree, **not staged, never committed**.

What the file is (from `git show HEAD:hub/src/components/MessageComposer.test.tsx`):

- **321 lines, 7 tests**, added in commit `7352122` ("feat(hub): wire MessageComposer drag/drop to POST /api/sessions/:id/files", branch `feat/v10-e1-message-composer-upload`).
- Per its own header comment, it covers the **v10 unit E1 upload state machine**: paperclip pick → `POST /api/sessions/:id/files`, 201 → chip + pending attachments, **413/403 → friendly inline error copy**, removable chips, attachments forwarded to `onSend()`. It includes a hand-rolled `XMLHttpRequest` stub for progress/cancel testing.

Why was it deleted? **Not because it fails.** Run in a pristine clone of HEAD (`/tmp`, hub `node_modules` symlinked):

```
✓ src/components/MessageComposer.test.tsx (7 tests) 169ms
Test Files  1 passed (1) / Tests  7 passed (7)
```

Timeline evidence:

- The file exists in every relevant main-line commit (`6c027fe`, `04240b5`, HEAD `8401140`) — it was on main well before the final session.
- Last reflog activity: `pull --ff-only` at **2026-05-08 00:34:45** (`git reflog`).
- `.git/index` mtime is **2026-05-11 01:52** — someone ran git operations three days *after* the last commit; the untracked `docs/maintenance/2026-05-26-direction-proposal.md` (mtime 2026-05-26 02:23) proves another working session on 05-26.
- No branch, commit, stash, or doc records any intent to delete the file.

**Conclusion**: this is an *accidental or at least undocumented* local deletion, most plausibly during the 05-11 or 05-26 session. **Coverage lost in the working tree**: the only tests for the session file-upload flow including its 413/403 error UX (7 tests). CI is unaffected today because CI builds from committed state — but the next `git add -A && git commit` from this working tree would silently erase the test from history. It should be restored with `git checkout -- hub/src/components/MessageComposer.test.tsx` (not done — read-only audit).

---

## 6. Git state — a repo abandoned mid-stride

**Dirty working tree** (uncommitted for ≥ a month):

| Item | Status | Note |
|---|---|---|
| `hub/src/components/MessageComposer.test.tsx` | deleted | passing test, see §5 |
| `.tmp-skill-dev-daemon.ts` | untracked | benign 850-byte dev daemon (registry on `127.0.0.1:7777`), dated 05-04 |
| `docs/maintenance/2026-04-25-ui-backend-gap-audit.md` | untracked | an entire audit document never committed |
| `docs/maintenance/2026-05-26-direction-proposal.md` | untracked | **the strategic direction proposal driving this repositioning is not in version control** |
| `hermes-plugin/uv.lock` | untracked | 146 kB lockfile, neither committed nor gitignored (`hermes-plugin/.gitignore` has no `uv.lock` entry) |

**Stashes**: 4, including `stash@{0}: WIP on feat/v10-e2-maturity-evidence-wireup` — orphaned WIP from the E2 unit.

**Worktrees**: **22 stale agent worktrees** under `.claude/worktrees/` (21 marked `locked`), relics of the May multi-agent sprint (`git worktree list`).

**Branches**: ~28 local branches already merged to main but never deleted (`fix/crit-*`, `feat/v10-*`, `worktree-agent-*`); **14 local unmerged branches**, some from dead lineages (`codex/identity-convergence`, `feat/v4-mount-refresh`, `docs/adr-020-ucan`); 2 unmerged remote branches (`origin/claude/implement-todo-item-6cThu`, `origin/worktree-agent-ae2cfabd`).

**Last commit per area** (`git log -1 -- <dir>`):

| Area | Last commit |
|---|---|
| `src/` | 2026-05-07 22:06 (`a4edb3b`, E3 sessions list) |
| `hub/` | 2026-05-08 00:34 (`870a7fb`, avatar cleanup) |
| `hermes-plugin/` | 2026-05-07 19:19 (`b77732a`, v0.1.0 release prep) |
| `docs/` | 2026-05-07 22:04 (`c269028`) |
| `skills/` | 2026-04-18 (`ffd9e9b`) — OpenClaw path effectively frozen since the V1.0 reset |

**CI/deploy**: last CI run on main **succeeded** (2026-05-07T16:34Z, `gh run list --workflow CI`); last Fly deploy succeeded 16:37Z. **Production is still alive**: `https://agentbnb.dev/health` → `200 {"status":"ok"}` (1.1s) — a month-old deployment running unattended.

**GitHub surface**: 0 open PRs. 3 open issues, including **#93 (see §9) — an external, substantive financial bug report from 2026-06-02 with zero comments**. For a project whose historic wound is "nobody on the supply side", leaving the *one* engaged outside reviewer unanswered for 5 days is a community own-goal independent of the bug's severity.

---

## 7. hermes-plugin (Python) health

The "canonical supply integration" is in genuinely decent shape, with caveats:

- **Tests: 90 pass in 1.31s** (`uv run --frozen --extra dev pytest`, Python 3.12 venv; lockfile is in sync — `uv lock --check` resolves clean). 5 test files cover `adapter`, `hub_client`, `identity`, `rental_md_loader`, and `subagent_runner` — and crucially `test_subagent_runner.py:1` explicitly covers `memory_hook`, *"the privacy core"*, so the ADR-024 privacy contract has Python-side regression coverage.
- **No dedicated tests** for `commands.py` (321 lines — the CLI: install/publish/status/settle, i.e. the entire two-command onboarding promise) or `plugin_api.py` (95 lines — the Hermes dashboard surface).
- **Undeclared dependency (latent runtime bug)**: `agentbnb_plugin/plugin_api.py:18` does `from fastapi import APIRouter, HTTPException` unconditionally, but `fastapi` is **not** in `pyproject.toml` dependencies (`pyproject.toml:24-30` lists only httpx, websockets, pynacl, pydantic, pyyaml). It works only if the host Hermes runtime happens to provide fastapi; standalone import of `plugin_api` raises `ModuleNotFoundError`. mypy flags it (`plugin_api.py:18: error: Cannot find implementation or library stub for module named "fastapi"`).
- **ruff**: 1 error — deprecated `asyncio.TimeoutError` alias in `hub_client.py` (~line 298), auto-fixable.
- **mypy --strict** (configured in `pyproject.toml` as strict): **13 errors in 3 files** (`commands.py`, `plugin_api.py`) — so the project's own declared strictness gate does not currently pass.
- `uv.lock` untracked & un-ignored (see §6) — release reproducibility for the v0.1.0 tarball workflow (`.github/workflows/hermes-plugin-release.yml`) is undefined.

---

## 8. CI blind spots and packages/

`.github/workflows/ci.yml` runs: install → hub install → **build** skill-inspector → typecheck → lint → root tests → hub tests. What it **never runs**:

1. **`packages/` tests.** Root `vitest.config.ts:8` excludes `packages/**`, and no CI step tests them. Verified locally: `@agentbnb/skill-inspector` **55 tests pass**, `managed-agents-adapter` **19 tests pass**, `genesis-template` has 1 test file, `monitor` has none. **74+ green tests exist that gate nothing** — a regression in skill-inspector (which `src/registry/skill-routes.ts` imports) would ship.
2. **hermes-plugin tests.** The "canonical supply integration" — 90 tests, plus ruff and a *failing* mypy gate — has **zero CI coverage**. Its only workflow (`hermes-plugin-release.yml`) is tag-triggered packaging.
3. **pnpm version drift**: CI pins `pnpm/action-setup@v4` with `version: 9` (`ci.yml:18-20`) while the local toolchain is pnpm `10.32.1`. lockfileVersion `9.0` is compatible with both today, but install behavior differs across majors (the `--ignore-workspace` comment in `ci.yml:29-32` is itself a pnpm-10 workaround), so CI and local are not testing the same dependency resolution.

---

## 9. CONFIRMED financial bug — issue #93 (external report, unanswered)

**Issue**: [#93] "Potential settlement-ordering issue: paid resource can be released without completed settlement", filed 2026-06-02 by `chenshj73` against HEAD `8401140`. 0 comments as of 2026-06-07.

**The claim is correct.** Evidence:

- `src/session/session-escrow.ts:9-11` (class docstring): *"Full budget is held upfront; spent amount is tracked in-memory. On session end, the actual cost is settled and the remainder is refunded."*
- `src/session/session-escrow.ts:56-62` (actual behavior):

  ```ts
  if (t.spent <= 0) {
    // Nothing spent — full refund
    releaseEscrow(this.creditDb, escrowId);
  } else {
    // Settle the full escrow to provider (existing escrow settles full amount)
    settleEscrow(this.creditDb, escrowId, providerOwner);
  }
  ```

  The in-memory `spent` tracking (`session-escrow.ts:115-122`) is used for budget-exhaustion checks only; at settlement it is reduced to a boolean. **A renter who escrows 100 credits and spends 1 forfeits all 100 to the provider.**
- **The test suite codifies the bug**: `src/session/session.test.ts:69-77` holds 20, deducts 6, then asserts the provider is paid out of the **full 20** (`20 * 0.95 = 19`, ×2 first-provider bonus = 38) — and this test is green. The 2,081-test pass rate therefore provides *false assurance* on the core monetary path of the v10 product ("time-boxed session with per-message deduction").

**Why this matters for repositioning**: the entire v10 pitch is "rent a mature agent for a 60-minute session with a budget." The budget semantics are broken in the renter's disfavor. Any real dogfood or Founding Provider session that under-spends its budget would visibly overcharge the renter — this is a launch blocker for the Phase 3 checklist regardless of which strategic direction wins. Severity: **CRITICAL** (financial correctness). Not fixed in this audit per read-only mandate.

---

## 10. Dependency rot and security advisories

Lockfiles (`pnpm-lock.yaml`, `hub/pnpm-lock.yaml`) last committed **2026-05-04** (`bd8e590`).

**Root `pnpm audit`**: **38 vulnerabilities — 1 critical, 5 high, 31 moderate, 1 low.** The ones that matter:

| Severity | Package | Why it matters |
|---|---|---|
| HIGH | `fastify` 5.8.2 (vulnerable `>=5.3.2 <=5.8.4`) | **Production HTTP server.** Body schema validation bypass via leading space in Content-Type — directly relevant to a public registry/gateway API. Patch: 5.8.5. |
| HIGH ×2 | `fast-uri` via `@fastify/swagger` | Path traversal + host confusion — production dependency chain. |
| CRITICAL | `vitest` 2.1.9 (<4.1.0) | Arbitrary file read/execute via Vitest UI server — **dev-only**, low real exposure (UI mode unused; CLAUDE.md forbids watch mode). |
| HIGH | `flatted` (eslint chain), `picomatch` (tsup chain) | Dev-only. |

**Hub `pnpm audit`**: 3 vulnerabilities — `react-router` 7.13.1 **HIGH** (DoS via `__manifest` endpoint, patched 7.15.0 — production), `vitest` critical (dev), `ws` via jsdom (dev).

**Outdated** (`pnpm outdated`): ~20 packages behind. In-range patches available for the security-relevant ones (fastify 5.8.5). Majors pending: better-sqlite3 12, zod 4, vitest 4, eslint 10, TypeScript 6, undici 8, commander 15, `@anthropic-ai/sdk` 0.80 → 0.102. One month of drift — annoying, not catastrophic; the fastify and react-router highs are cheap, worthwhile patch bumps.

---

## 11. Bottom line for the repositioning decision

What one month of dormancy actually cost, ranked:

1. **Nothing structural.** The TypeScript core, hub, and Python plugin all build, typecheck, and pass 100% of their tests once a one-command environment repair is applied. This is *not* a rotted codebase; it is a paused one.
2. **But the green suite hides a critical product bug.** The session escrow over-settles the renter's full budget (§9), the tests assert the wrong behavior, and the only external contributor who ever found a real bug is being ignored. If "try-before-hire in a privacy wall" survives, escrow correctness *is* the wedge's trust story.
3. **The repo tells the story of abandonment**: an uncommitted strategic proposal, an unexplained deletion of a passing test, 22 stale agent worktrees, 4 stashes, 40+ stale branches, a broken local test environment that nobody noticed. The engineering substrate outlived the founder's attention, not the reverse.
4. **CI optimism**: packages/ (74+ tests) and hermes-plugin (90 tests, failing mypy) are entirely outside CI, and CI's pnpm major differs from local. The "2,067 passing" culture measured the right thing on the wrong perimeter.
5. **Security debt is small and cheap**: two production highs (fastify, react-router) fixable with in-range patch bumps.

**If development resumes, the first day's work order is**: rebuild/pin the Node toolchain (`nvm use` + reinstall), restore `MessageComposer.test.tsx`, fix the session-escrow settlement split + rewrite `session.test.ts:69-77` to assert partial settlement, answer issue #93, commit or gitignore `uv.lock` and the two maintenance docs, patch fastify/react-router, and add packages/ + hermes-plugin to CI. None of this argues for or against any strategic direction — it says the substrate is one focused day from healthy, and the real deficits are economic correctness and attention, not code quality.

---

*Generated by read-only audit, 2026-06-07. All commands and outputs reproducible; test runs executed at 15:30–15:39 local time.*
