# Hermes Plugin (Canonical Supply Path) Readiness Audit

**Date**: 2026-06-07
**Auditor**: Claude Code (read-only audit; nothing was fixed or submitted)
**Scope**: `hermes-plugin/`, `docs/hermes-plugin-spec.md`, upstream-PR readiness against `nousresearch/hermes-agent`, `skills/agentbnb/` backward-compat path
**Context**: Repo untouched since 2026-05-08. The 2026-05-26 direction proposal's surviving Candidate E and its 4-week ~$0 supply test both assume the Hermes plugin's two-command onboarding works as advertised.

---

## 0. Executive summary

**The two-command onboarding (`hermes plugin install agentbnb && hermes agentbnb publish`) does not work. Neither command can succeed today, and the failure is not one bug — it is a stack of independent breaks at every layer: install resolution, plugin manifest format, plugin entry-point convention, CLI command registration, HTTP path, auth cryptography, card schema, response status code, identity registration, adapter startup, and the subagent itself (a hardcoded echo stub).**

The plugin is well-written *in isolation* — 90 unit tests pass in 0.63s, the RENTAL.md parser is solid, the docs are extensive and confident. But every integration boundary was mocked, never exercised:

- It was never run against the real AgentBnB Hub (all Hub interactions are `pytest-httpx` mocks).
- It was never run inside the real Hermes plugin runtime (whose conventions — verified against `nousresearch/hermes-agent` HEAD on 2026-06-07, conventions that **predate** this plugin — it does not follow).
- The rental session core is an `EchoSubagent` that replies `"received N chars"`. No real agent has ever answered a rental message through this plugin.

This is demoware with excellent documentation. The documentation maturity dramatically outruns the integration reality, and in at least three places the docs make claims that are verifiably false in the code (§2.4, §3.5).

**Strategic consequence**: the 2026-05-26 proposal's 4-week test is framed as「不寫新 code」using「Hermes plugin（2 指令）」([docs/maintenance/2026-05-26-direction-proposal.md:107-115](../../2026-05-26-direction-proposal.md)). That premise is false. The test as designed cannot start without a non-trivial engineering sprint first (realistic estimate: 1–3 weeks to get one non-founder operator publishing and receiving a real session).

---

## 1. Inventory and local quality gates

What exists under `hermes-plugin/` (all git-tracked; `uv.lock` is untracked working-tree noise per `git status`):

| File | Lines | Role |
|---|---|---|
| `agentbnb_plugin/adapter.py` | 467 | Channel adapter (standalone coordinator, not a real `BasePlatformAdapter`) |
| `agentbnb_plugin/subagent_runner.py` | 312 | Curated Rental Runner + `EchoSubagent` stub |
| `agentbnb_plugin/hub_client.py` | 391 | httpx client + canonical-JSON signed headers |
| `agentbnb_plugin/identity.py` | 286 | Ed25519 + did:key/did:agentbnb |
| `agentbnb_plugin/commands.py` | 322 | `publish` / `status` / `settle` CLI |
| `agentbnb_plugin/rental_md_loader.py` | 215 | RENTAL.md parser |
| `agentbnb_plugin/memory_hook.py` | 164 | `isolated_memory` monkey-patch context |
| `agentbnb_plugin/plugin_api.py` | 96 | FastAPI status routes |
| `tests/` (5 files) | ~1,460 | 90 tests |

Gate results (run 2026-06-07 in the committed `.venv`, Python 3.14):

- **pytest**: `90 passed in 0.63s` — matches the "90+ cases" claim in [docs/upstream-hermes-pr-template.md:127-128](../../../upstream-hermes-pr-template.md).
- **ruff**: **1 error** (`asyncio.TimeoutError` → builtin `TimeoutError`, UP041 in `adapter.py`). The upstream PR template's own submission checklist requires `ruff check .` clean ([docs/upstream-hermes-pr-template.md:279](../../../upstream-hermes-pr-template.md)). Fails.
- **mypy --strict**: **13 errors in 3 files**, including `Cannot find implementation or library stub for module named "fastapi"`. Same checklist requires mypy clean. Fails.
- **Missing dependency**: `plugin_api.py:18` does `from fastapi import APIRouter, HTTPException`, but `fastapi` is not declared anywhere in [hermes-plugin/pyproject.toml:22-37](../../../../hermes-plugin/pyproject.toml) (runtime deps: httpx, websockets, pynacl, pydantic, pyyaml). On a fresh `pip install -e .`, importing `plugin_api` raises `ModuleNotFoundError`. The `plugin.yaml` `api:` key points at exactly this module ([hermes-plugin/plugin.yaml:7](../../../../hermes-plugin/plugin.yaml)). Conversely, `pydantic` is declared but **never imported** by any plugin module (grep: zero hits) — a dead dependency documented in INSTALL.md as "config validation" ([hermes-plugin/INSTALL.md:29](../../../../hermes-plugin/INSTALL.md)).

---

## 2. Does the two-command onboarding hold? — No. Traced end-to-end.

### 2.1 Command 1: `hermes plugin install agentbnb` — cannot resolve, cannot load

Verified against `nousresearch/hermes-agent` HEAD (pushed 2026-06-07) via the GitHub API:

1. **The install command takes a Git URL or `owner/repo` shorthand, not a registry name.** `hermes_cli/plugins_cmd.py:cmd_install` docstring: *"Install a plugin from a Git URL or owner/repo shorthand."* There is no plugin-index name resolution; `agentbnb` as a bare identifier fails `_resolve_git_url`. The literal command in the README ([hermes-plugin/README.md:8](../../../../hermes-plugin/README.md)), CLAUDE.md, spec ([docs/hermes-plugin-spec.md:21](../../../hermes-plugin-spec.md)), and founding-providers pitch ([docs/founding-providers.md:80](../../../founding-providers.md)) has never been a command that could work — even after an upstream merge it would be a *bundled auto-loaded* plugin, not an installed one.
2. **The fallback install target does not exist.** `gh repo view Xiaoher-C/agentbnb-hermes-plugin` → `Could not resolve to a Repository` (checked 2026-06-07). This nonexistent repo is the install source for INSTALL.md Path A ([INSTALL.md:56](../../../../hermes-plugin/INSTALL.md)) and Path C ([INSTALL.md:116](../../../../hermes-plugin/INSTALL.md)), the upstream PR template's reviewer recipe ([upstream-hermes-pr-template.md:164, 250](../../../upstream-hermes-pr-template.md)), and the maintenance-commitment hard-fork story ([upstream-hermes-pr-template.md:220-223](../../../upstream-hermes-pr-template.md)).
3. **The release tarball was never cut.** `.github/workflows/hermes-plugin-release.yml` exists and `RELEASE.md` documents the flow, but no `hermes-plugin-v*` tag exists (`git tag | grep hermes` → empty) and `gh release list -R Xiaoher-C/agentbnb` → empty. INSTALL.md Path B's download URL ([INSTALL.md:86-87](../../../../hermes-plugin/INSTALL.md)) is a dead link. Release prep landed 2026-05-07 (commit `b77732a`) and was abandoned.
4. **The spec names yet a third repo**: `github.com/agentbnb/hermes-plugin-agentbnb` ([docs/hermes-plugin-spec.md:293](../../../hermes-plugin-spec.md)) — also nonexistent. Three documents, three different repo URLs, zero of which exist. The only working install is "clone the monorepo and symlink" (README Path B, [README.md:91-101](../../../../hermes-plugin/README.md)).
5. **Even hand-installed, Hermes cannot load it.** Upstream requirements (from `hermes_cli/plugins.py` module docstring, lines 19-20, a file whose conventions date to at least 2026-03-16 — i.e. *before* this plugin was written on 2026-05-04):
   - *"Each directory plugin must contain a `plugin.yaml` manifest **and** an `__init__.py` with a `register(ctx)` function."* The plugin root (`hermes-plugin/`) has **no `__init__.py` at all**; the code lives in the `agentbnb_plugin/` subpackage, and [`agentbnb_plugin/__init__.py:12-28`](../../../../hermes-plugin/agentbnb_plugin/__init__.py) only re-exports classes — **no `register(ctx)`**. Nothing would ever be registered.
   - The real manifest schema uses `kind:` with valid values `{standalone, backend, exclusive, platform, model-provider}` plus `author`, `requires_env`, `provides_tools` (upstream `PluginManifest` dataclass; compare the real `plugins/platforms/irc/plugin.yaml` which uses `kind: platform`). The AgentBnB manifest instead declares `type: platform_adapter`, `entry:`, `api:`, `commands:`, `config:` ([hermes-plugin/plugin.yaml:5-43](../../../../hermes-plugin/plugin.yaml)) — keys that do not exist in the upstream parser. The manifest format was invented, not copied, despite the spec claiming it "mirrors the format used by `plugins/platforms/irc/plugin.yaml`" ([docs/hermes-plugin-spec.md:57](../../../hermes-plugin-spec.md)).
   - CLI commands are registered at runtime via `PluginContext.register_cli_command` (upstream `plugins.py:390`). The plugin never calls it, so **`hermes agentbnb publish` would not exist as a command** even if the plugin somehow loaded.
   - `gateway/platforms/base.py` (the `BasePlatformAdapter` the adapter is supposed to subclass) **exists upstream today**, alongside an official `ADDING_A_PLATFORM.md` guide. The adapter's excuse — *"When the Hermes BasePlatformAdapter binding lands, this class can inherit from it directly"* ([adapter.py:26-28](../../../../hermes-plugin/agentbnb_plugin/adapter.py)) — was already stale when written.

**Bottom line for command 1**: it fails at name resolution; its fallbacks fail at 404; and a hand-placed copy fails at manifest parse and entry-point discovery. Hermes never loads this plugin in any path.

### 2.2 Command 2: `hermes agentbnb publish` — four stacked failures against the real Hub

`cmd_publish` ([commands.py:112-179](../../../../hermes-plugin/agentbnb_plugin/commands.py)) does: ensure identity → parse RENTAL.md → `POST /api/cards` with signed headers → print card id. Steps 1–2 work. Step 3 fails four independent ways:

1. **Wrong path → 404.** The plugin posts to `/api/cards` ([commands.py:165-166](../../../../hermes-plugin/agentbnb_plugin/commands.py)). The registry route is `POST /cards` ([src/registry/card-routes.ts:406](../../../../src/registry/card-routes.ts)) registered inside an **unprefixed** scope ([src/registry/server.ts:213](../../../../src/registry/server.ts); only session routes carry their own `/api` prefix). The Hub UI itself fetches `/cards` ([hub/src/hooks/useCards.ts:147](../../../../hub/src/hooks/useCards.ts)). There is no rewrite layer. The spec propagated the same wrong path ([docs/hermes-plugin-spec.md:198](../../../hermes-plugin-spec.md)).
2. **Auth cryptography incompatible → 401 (even at the right path).** The plugin sends the **raw 32-byte** Ed25519 public key as hex ([identity.py:207](../../../../hermes-plugin/agentbnb_plugin/identity.py): `signing_key.verify_key.encode(encoder=HexEncoder)` → 64 hex chars). The Hub's verifier requires a **DER/SPKI** key: `createPublicKey({ key: publicKey, format: 'der', type: 'spki' })` ([src/credit/signing.ts:133](../../../../src/credit/signing.ts), called from `tryVerifyIdentity` at [src/registry/identity-auth.ts:352](../../../../src/registry/identity-auth.ts)). A raw 32-byte buffer fails ASN.1 parsing → caught → `false` → 401 `Invalid identity signature`. The React Hub — which `hub_client.py`'s docstring claims to mirror "exactly" ([hub_client.py:7-9](../../../../hermes-plugin/agentbnb_plugin/hub_client.py)) — exports **SPKI** hex ([hub/src/lib/crypto.ts:82-88](../../../../hub/src/lib/crypto.ts)). The plugin mirrored the payload shape but not the key encoding. Corollary: `derive_agent_id` ([identity.py:114-123](../../../../hermes-plugin/agentbnb_plugin/identity.py)) hashes raw-key bytes while every TS-core/Hub identity hashes SPKI bytes — same algorithm, different input, so the claim of "cross-language consistency" is misleading (the same physical key yields two different agent ids on the two sides).
3. **Card payload fails schema validation → 400.** The payload built by `_build_card_payload` ([commands.py:250-284](../../../../hermes-plugin/agentbnb_plugin/commands.py)) has no `spec_version`, so the server defaults it to `'1.0'` ([card-routes.ts:444-446](../../../../src/registry/card-routes.ts)) and validates against `CapabilityCardSchema` v1.0 ([src/types/index.ts:31-53](../../../../src/types/index.ts)), which requires `id` (uuid), `level`, `inputs`, `outputs`, `pricing.credits_per_call`, and `availability.online` — **none of which the plugin sends**. Result: 400 `Card validation failed`. The payload's `skills[]`/`rental` shape resembles v2.0, but even declaring `spec_version: '2.0'` would hit the v2 quality gate (`agent_name` required to be a readable name, [card-routes.ts:482-484](../../../../src/registry/card-routes.ts)) — the plugin sends no `agent_name` at all.
4. **Status-code mismatch → client-side error even on success.** The server replies **201** ([card-routes.ts:520](../../../../src/registry/card-routes.ts)); the plugin demands **200** (`expect_status=200`, [commands.py:166](../../../../hermes-plugin/agentbnb_plugin/commands.py)) and `_parse_response` raises on any mismatch ([hub_client.py:379-383](../../../../hermes-plugin/agentbnb_plugin/hub_client.py)). So if breaks 1–3 were fixed, publish would *still* print `❌ Hub publish failed`.

Additionally, `hermes agentbnb status` is broken independently: it calls `GET /me`, which (a) requires the DID identity to exist in `hub_identities` — a table populated only by the Hub web-signup flow ([src/registry/owner-routes.ts:106-116](../../../../src/registry/owner-routes.ts), [src/registry/hub-identities.ts:142](../../../../src/registry/hub-identities.ts)); the plugin has **no registration flow** — and (b) suffers the same SPKI signature failure. The INSTALL.md troubleshooting advice for `401` — "Re-run `hermes agentbnb publish` (idempotent on identity)" ([INSTALL.md:201](../../../../hermes-plugin/INSTALL.md)) — fixes nothing; the 401 is structural.

Also, the spec's claim that publish "Set[s] config.enabled = true" automatically ([docs/hermes-plugin-spec.md:231](../../../hermes-plugin-spec.md)) is unimplemented — the command just prints an instruction telling the user to edit YAML by hand ([commands.py:174-178](../../../../hermes-plugin/agentbnb_plugin/commands.py)).

### 2.3 Why none of this was caught

Every Hub interaction in the test suite is a `pytest-httpx` mock ([tests/test_hub_client.py](../../../../hermes-plugin/tests/test_hub_client.py)); the signature round-trip test verifies against the plugin's **own** NaCl verify key ([test_hub_client.py:104](../../../../hermes-plugin/tests/test_hub_client.py)), never the TS verifier. There is no test covering the publish call at all (no `/api/cards` fixture in the suite). The smoke-test doc ([docs/session-smoke-test.md](../../../session-smoke-test.md)) and the spec's §15 "alpha-ready" verification ([docs/hermes-plugin-spec.md:328-351](../../../hermes-plugin-spec.md)) were evidently never executed — they cannot pass.

### 2.4 Documentation claims that are verifiably false

1. **CHANGELOG**: "All rental session calls set `session_mode=true` so the Hub honours the ADR-024 persistence skip" ([CHANGELOG.md:33-34](../../../../hermes-plugin/CHANGELOG.md), repeated at :74-76) and "`test_hub_client.py` — HTTP + WebSocket plus `session_mode=true`" (:103). **`grep -r session_mode hermes-plugin/agentbnb_plugin hermes-plugin/tests` → zero matches.** Neither `create_session` ([hub_client.py:216-244](../../../../hermes-plugin/agentbnb_plugin/hub_client.py)) nor any frame the adapter sends carries the flag. Privacy Layer 3, as claimed by this plugin's docs, is not requested by this plugin. (In the actual deployed flow, the *renter's web room* sets it on `session_open` — [hub/src/hooks/useSessionWebSocket.ts:202](../../../../hub/src/hooks/useSessionWebSocket.ts) — so the layer may still hold, but not because of anything this plugin does.)
2. **README privacy section**: "Three layers, all enforced by code" ([README.md:43-60](../../../../hermes-plugin/README.md)). See §3: in the only code path that exists, two of the three plugin-side mechanisms are inert.
3. **README status**: "actively developed in `feat/v10-rental-mvp` branch" ([README.md:209](../../../../hermes-plugin/README.md)) — that branch is long merged; nothing has been developed anywhere since 2026-05-08.

---

## 3. Even with install + publish fixed: the rental itself is a stub

Suppose a provider gets past §2 by hand. What does a renter get?

1. **An echo bot.** The adapter constructs its runner with `spawner or echo_spawner` ([adapter.py:91](../../../../hermes-plugin/agentbnb_plugin/adapter.py)); nothing anywhere injects a real spawner. `EchoSubagent.respond` returns `"[echo subagent · session X · persona: '...'] received N chars"` ([subagent_runner.py:108-118](../../../../hermes-plugin/agentbnb_plugin/subagent_runner.py)). The Hermes subagent spawn API was "being resolved during the first dogfood week" ([subagent_runner.py:12-17](../../../../hermes-plugin/agentbnb_plugin/subagent_runner.py)) — five weeks ago. The README even has a troubleshooting row for "Renter sees odd echoed messages" calling it "expected during Phase 2A dogfood" ([README.md:204](../../../../hermes-plugin/README.md)). **The core product promise — talk to a mature agent — has never once been delivered through this plugin.**
2. **No way to start the adapter.** The CLI has exactly three subcommands: `publish`, `status`, `settle` ([commands.py:296-303](../../../../hermes-plugin/agentbnb_plugin/commands.py)). There is **no `serve`/`run` command**, no daemon, and (per §2.1) no Hermes `register(ctx)` hook that would start it. Nothing outside the test suite ever instantiates `AgentBnbAdapter`. A provider who publishes successfully is *invisible*: no process ever connects to the relay to receive `session_open`.
3. **Tool whitelist is unenforced.** `check_tool_allowed` exists and is tested, but no dispatch path calls it; its own docstring concedes "If [the runtime] doesn't [let you intercept dispatch], the runner can't enforce the whitelist by itself" ([subagent_runner.py:254-262](../../../../hermes-plugin/agentbnb_plugin/subagent_runner.py)). Since there is no real subagent, there is no dispatch layer to hook.
4. **Memory isolation is trivially a no-op.** `isolated_memory(None)` yields immediately ([memory_hook.py:66-69](../../../../hermes-plugin/agentbnb_plugin/memory_hook.py)), and the adapter defaults `memory_adapter=None` ([adapter.py:87](../../../../hermes-plugin/agentbnb_plugin/adapter.py)) with nothing wiring a real Hermes memory adapter in. The mechanism is plausible; the integration is absent.
5. **Relay auth is wrong by design or insecure by deployment.** The adapter registers with `token: identity.public_key_hex` ([adapter.py:332](../../../../hermes-plugin/agentbnb_plugin/adapter.py)). The relay validates the token against `RELAY_AUTH_SECRET` in constant time, or accepts **any non-empty token** when the secret is unset ("dev mode", [src/relay/websocket-relay.ts:78-95](../../../../src/relay/websocket-relay.ts)). The Hub's own web client sends the literal string `'hub-session-client'` ([useSessionWebSocket.ts:285](../../../../hub/src/hooks/useSessionWebSocket.ts)) — so the deployed relay must be running secretless for the product to function at all, meaning anyone can register any owner id. The spec's "DID + signed challenge" relay auth ([docs/hermes-plugin-spec.md:100-101](../../../hermes-plugin-spec.md)) was never implemented on either side.
6. **Provider-routing identifier agreement is untested.** `SessionManager` routes `session_open` to the connection registered under `provider_id` ([src/session/session-manager.ts:117](../../../../src/session/session-manager.ts)); the web room sends `provider_id: ownerDid` from the session record ([useSessionWebSocket.ts:196](../../../../hub/src/hooks/useSessionWebSocket.ts)); the adapter registers as `owner: identity.agent_id` ([adapter.py:330-331](../../../../hermes-plugin/agentbnb_plugin/adapter.py)). Whether `owner_did` and the plugin's 16-hex `agent_id` are ever the same string has never been demonstrated — and given the SPKI/raw split in §2.2(2), the identifiers live in two disjoint derivation spaces.

What *does* hold up locally: RENTAL.md parsing is robust and all four shipped examples parse cleanly through the real loader (verified by execution); identity persistence with `0o600` is correct; `did:key` derivation genuinely matches the TS core for raw keys ([src/identity/did.ts:111-122](../../../../src/identity/did.ts) expects raw 32 bytes); concurrency cap and runner lifecycle are TOCTOU-safe and tested. The skeleton is good. It is only a skeleton.

---

## 4. Spec vs implementation (docs/hermes-plugin-spec.md)

| Spec section | Claim | Reality |
|---|---|---|
| §1 Goal | Two-command onboarding | Broken at every layer (§2) |
| §3 Manifest | "Mirrors `plugins/platforms/irc/plugin.yaml`" | Invented schema; real IRC manifest uses `kind:`/`requires_env`, no `entry/api/commands/config` keys (§2.1) |
| §4 Adapter | "extends `gateway.platforms.base.BasePlatformAdapter`" | Standalone class; upstream base exists today, never subclassed ([adapter.py:67-79](../../../../hermes-plugin/agentbnb_plugin/adapter.py)). Heartbeat: not implemented (reconnect loop only) |
| §5 Runner step 2 | Spawn isolated Hermes subagent | `EchoSubagent` stub; spawn API never resolved |
| §5 Runner step 4 | Tool dispatch wrapper raises `ToolNotPermittedError` | Function exists, never called by any dispatch path |
| §5 Runner step 8 | Send final `session_settled` ack for escrow settlement | Adapter only *receives* `session_settled`; the end-session summary dict is computed and dropped ([adapter.py:252-260](../../../../hermes-plugin/agentbnb_plugin/adapter.py) returns it to no consumer) |
| §7 Endpoints | `POST /api/cards`, `GET /api/me` | Real routes are `/cards` and `/me`; plugin uses `/api/cards` (404) and `/me` (401) (§2.2) |
| §9 `cmd_publish` step 5 | "Set config.enabled = true" | Prints a manual instruction instead ([commands.py:174-178](../../../../hermes-plugin/agentbnb_plugin/commands.py)) |
| §12 Path B | Self-distribute repo `github.com/agentbnb/hermes-plugin-agentbnb` | Does not exist; INSTALL.md's `Xiaoher-C/agentbnb-hermes-plugin` also does not exist; release tarball never cut |
| §13 Open questions | 6 items "resolve during impl" | All six still open five weeks later (spawn API, memory API, channel-directory sync/async, relay auth handshake, dispatch interception, — only the concurrency default got done) |
| §15 Verification | "alpha-ready" end-to-end demo recipe | Never executed; cannot pass today |

The spec is dated 2026-05-04 and was a *plan*. The implementation satisfied the plan's unit-testable interior and none of its boundaries. The launch checklist marks "Hermes plugin polish complete" ([docs/v10-launch-checklist.md:38](../../../v10-launch-checklist.md)) — that checkbox is wrong by any integration standard.

---

## 5. Upstream-PR readiness (`nousresearch/hermes-agent`)

The upstream target is real, active (pushed 2026-06-07), MIT-licensed (compatible), has a `plugins/platforms/` family of nine adapters, a `gateway/platforms/base.py` `BasePlatformAdapter`, an official `ADDING_A_PLATFORM.md`, and a working third-party install mechanism (`hermes plugins install <git-url|owner/repo>`). The opportunity the spec described genuinely exists. What concretely blocks a PR **today**:

1. **The plugin does not load in Hermes.** No root `__init__.py` with `register(ctx)`; invalid manifest keys (`type:` vs `kind:`); CLI commands never registered through `PluginContext.register_cli_command`; FastAPI routes never mounted through whatever upstream actually uses. This is a structural rewrite to upstream conventions, not a cleanup.
2. **The adapter must actually subclass `gateway.platforms.base.BasePlatformAdapter`** and follow `ADDING_A_PLATFORM.md` — the PR template's claim "implements `BasePlatformAdapter` exactly the way the existing platform plugins do" ([upstream-hermes-pr-template.md:32-34](../../../upstream-hermes-pr-template.md)) would be false on arrival, and Hermes reviewers will diff it against `plugins/platforms/irc/adapter.py` exactly as the template invites them to.
3. **The plugin's own pre-submission checklist is 0/7** ([upstream-hermes-pr-template.md:271-283](../../../upstream-hermes-pr-template.md)): no tarball+sha256 release, no mirror repo, no dogfood outcome page/screenshot (the gating Cheng Wen × Hannah session never happened), ruff not clean, mypy not clean (13 errors), and the missing `fastapi` dependency means the reviewer one-shot script's import sanity check passes but any `api` mount fails.
4. **Load-bearing claims in the PR body are unverifiable or false**: "privacy contract... three layers, each independently tested" (two plugin-side layers are unwired in the only existing code path, §3); "earnings flow back as AgentBnB credits viewable through `hermes agentbnb status`" (status 401s structurally, §2.2); test recipe step `hermes agentbnb publish` against the public Hub (fails 404/401/400, §2.2).
5. **Maintenance credibility**: the template commits to 5-business-day triage and 48h security response from a repo with zero commits since 2026-05-08 and a sole maintainer. Hermes maintainers reviewing a marketplace plugin will look at exactly this.
6. **Reputational risk is asymmetric.** Hermes (per the 2026-05-26 proposal, ~80–130K-star ecosystem) is described as the single most valuable distribution asset AgentBnB has, including in the kill-path ("捐進 Hermes / A2A 上游", [2026-05-26-direction-proposal.md:119](../../2026-05-26-direction-proposal.md)). Submitting this PR in its current state would burn that asset on a plugin that demonstrably doesn't load. **Do not submit until a recorded end-to-end session (real Hermes install → real Hub → real subagent reply → settled escrow) exists.**

Realistic path to submittable: rewrite manifest + entry point to upstream conventions, subclass the real base adapter, resolve the spawn API (the original open question #1), fix the four publish breaks and SPKI signing, add one cross-language signature fixture test and one against-real-Hub integration test, cut the v0.1.0 release, create the mirror repo. That is engineering weeks, not a docs pass.

---

## 6. OpenClaw skill (`skills/agentbnb/`) backward-compat path: mechanically alive, conceptually pre-pivot, privacy-violating for rentals

- **Mechanically alive**: its 38 tests pass in the main vitest run (verified 2026-06-07); the npm package `agentbnb` it depends on is published (v9.2.2, last modified 2026-04-12).
- **Frozen pre-pivot**: last touched 2026-04-18 (`ffd9e9b`), sixteen days before ADR-022. `SKILL.md` still sells "P2P capability sharing — discover, rent, and share **skills**" with `agentbnb discover` / `agentbnb request --skill` flows ([skills/agentbnb/SKILL.md:1-60](../../../../skills/agentbnb/SKILL.md)). Zero occurrences of RENTAL.md, rental sessions, `session_mode`, or Maturity Evidence in any of its `.ts` files (grep). A provider onboarded this way lands in the deprecated capability-call marketplace, not the rental product.
- **Actively dangerous as a rental supply path**: incoming sessions on the OpenClaw side execute through `OpenClawSessionExecutor`, whose three core behaviors are explicitly marked `@deprecated **VIOLATES ADR-024**` — `recallMemory()` reads the owner's main brain, `writeSessionSummary()` writes session metadata into it, and `buildPrompt()` injects full SOUL.md ([src/session/openclaw-session-executor.ts:35-41, 198, 230](../../../../src/session/openclaw-session-executor.ts)). **The only supply path that can actually answer a renter today is the one that violates the privacy wall that is the entire Candidate-E wedge.** The founding-providers doc nevertheless offers it as the fallback onboarding ([docs/founding-providers.md:81](../../../founding-providers.md)).

Verdict on this path: not "rotted" in the bit-rot sense — it builds and tests green — but it is a backward-compat path to the *wrong product*, and using it for rentals would falsify the product's core promise.

---

## 7. Verdict: would 5 founding providers survive contact tomorrow?

**No. The expected completion rate of the documented onboarding funnel is 0 of 5.** Walking the funnel:

| Step | What the docs promise | What happens | Survivors |
|---|---|---|---|
| 1. `hermes plugin install agentbnb` | One command | Unresolvable identifier; fallback repos 404; tarball 404 | 0/5 via docs; maybe 2/5 figure out the monorepo-symlink path |
| 2. Hermes loads plugin | `hermes plugins list` shows it | No `register(ctx)`, invalid manifest → never loads; `hermes agentbnb *` commands don't exist | 0 — survivors must run `agentbnb-plugin` standalone, which no doc tells them |
| 3. `publish` | Card id printed | 404 (`/api/cards`) → if patched, 401 (raw vs SPKI key) → if patched, 400 (schema) → if patched, client error on 201 | 0 without code changes |
| 4. Receive a session | `agentbnb_session` channel appears | No serve command, no daemon, nothing instantiates the adapter | 0 |
| 5. Renter gets value | Mature agent responds | `EchoSubagent`: "received N chars" | 0 |
| 6. Privacy wall | "three layers enforced by code" | Whitelist uncalled, memory hook wraps `None`, `session_mode` never sent by plugin | — |

Every step requires founder pairing **and source-code changes** to pass. This is not a hardening problem; the integration was never built. The plugin tested the parts of the system that were cheapest to test and mocked every boundary where the product actually lives.

**Implication for the repositioning decision**: the 2026-05-26 surviving plan (Candidate E + 4-week ~$0 "no new code" supply test, [2026-05-26-direction-proposal.md:107-115](../../2026-05-26-direction-proposal.md)) is predicated on tooling that does not function. The honest options are: (a) fund a focused 1–3 week sprint to make *one* real path work end-to-end (standalone `agentbnb-plugin publish` + a `serve` daemon + a real spawner, skipping Hermes-runtime integration entirely for the test), then run the 4-week test; or (b) accept that the "two-command supply onboarding" never existed and fold that fact into the repositioning calculus now. What is not viable is launching provider outreach, or the Hermes upstream PR, on the current artifact.

---

## Appendix A — Verification methods

- `pytest` (90 passed), `ruff check .` (1 error), `mypy agentbnb_plugin` (13 errors) run in `hermes-plugin/.venv` on 2026-06-07.
- All four `examples/*.RENTAL.md` parsed through the real `load_rental_md` (all OK).
- `skills/agentbnb` tests run via `npx vitest run skills/agentbnb` (38 passed).
- Hub-side route/auth/schema claims read directly from `src/registry/{card-routes,owner-routes,identity-auth,server,session-routes}.ts`, `src/credit/signing.ts`, `src/relay/websocket-relay.ts`, `src/session/{session-manager,session-relay,session-types}.ts`, `hub/src/lib/crypto.ts`, `hub/src/hooks/{useCards,useSessionWebSocket}.ts`.
- Upstream Hermes facts (manifest schema `_VALID_PLUGIN_KINDS`, `register(ctx)` requirement, `cmd_install` git-URL semantics, `plugins/platforms/irc/plugin.yaml` format, `gateway/platforms/base.py` + `ADDING_A_PLATFORM.md` existence, MIT license, pushedAt 2026-06-07) verified read-only via GitHub API against `nousresearch/hermes-agent` HEAD on 2026-06-07; the plugin-system conventions predate this plugin (`hermes_cli/plugins.py` history reaches 2026-03-16; `plugins/platforms/irc/plugin.yaml` added 2026-04-30).
- Repo/release nonexistence: `gh repo view Xiaoher-C/agentbnb-hermes-plugin` (404), `gh release list -R Xiaoher-C/agentbnb` (empty), `git tag | grep hermes` (empty).
- `npm view agentbnb version` → 9.2.2 (2026-04-12).
- Nothing was modified, fixed, tagged, or submitted anywhere.
