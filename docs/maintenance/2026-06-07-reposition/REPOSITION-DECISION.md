# AgentBnB Repositioning — Final Decision (2026-06-07)

> **Audience:** Cheng Wen Chen (founder, sole developer).
> **Author:** Final synthesis strategist, after 5 positioning proposals + 5 adversarial
> red-team passes + 2 dossiers (internal/external) + 4 deep internal code reports.
> **Status:** Decision-ready. Every economic claim is honored against the red-team verdicts;
> no refuted economics are resurrected with optimism. Code claims cite `file:line` from the
> build-map and renter-experience reports.
> **Repo:** `@ main = 8401140`, frozen ~30 days (last commit 2026-05-08).

---

## 0. The decision in five sentences

1. **All five positionings were refuted on BOTH economics and execution.** There is no venture-scale path here; the honest ceiling is **indie/lifestyle SaaS (low-five-figure MRR best case) or donate-and-harvest** — say it plainly.
2. **The binding constraint is not the code — it is the founder's decision/ops queue** (INTERNAL §0): the first external operator in 18 months and a correct external bug report have both sat unanswered for 25 and 5 days while the repo froze.
3. **Recommended positioning is a narrow merge** — *demand-first "buyer-co-signed Outcome Receipt"* as the headline artifact, *operator-flat-SaaS* as the only non-leaky money model, *MCP server* as the only cheap cross-ecosystem distribution surface — **but it is GATED behind one cheap real-money willingness-to-pay test, not authorized as a build.**
4. **A meaningful block of work is correct under every surviving direction AND under the donate/wind-down default** — that NO-REGRET work order (escrow #93 fix, participant-auth, repo hygiene, warm-lead replies) should start immediately and unconditionally.
5. **The realistic default — given the founder's demonstrated sprint-then-vanish pattern — is the salvage branch (harvest substrate, donate primitives, honest postmortem).** This is the DEFAULT, not the fallback. Anything beyond the no-regret work order requires Cheng Wen to clear exactly four decisions in §6.

---

## 1. Why every venture path is dead (honoring the red team)

The five proposals are variations on the same wedge. The red team refuted all five on identical structural grounds, all of which I accept:

| Refuted claim | Evidence | Source |
|---|---|---|
| Operators will pay $20-80/mo for a privacy-walled demo/receipt | Zero organic demand across 18 phrasings; zero verified creators >$1k/mo; dealwork.ai $242 lifetime; Poe top $110-175/mo | EXTERNAL §3, §5; demand-signals §1 |
| The privacy wall is a differentiator | Anthropic Managed Agents shipped "decouple brain from hands" as first-party infra at $0.08/hr; 2-of-6 researchers refute IP-leakage as an articulated pain | EXTERNAL §1, §7 |
| Take-rate / network_fee is collectible | Highest-leakage quadrant (relationship-based, repeat); cold-start fix (operators bring own audience) and take-rate are structurally incompatible | EXTERNAL §5, §8.4 |
| DID/UCAN/VC / Outcome Receipt is a product | Free (A2A Signed Cards + Sigstore), incumbent-owned (Entra/Okta/Workday), standards-track (ERC-8004/SCITT); AgentStamp = the finished comparable at literal 0/0/0; Sello is stronger prior art | EXTERNAL §4 |
| Hermes upstream PR = distribution | CONTRIBUTING.md routes integrations out-of-tree; PR #1581 (TaskMarket) closed in 24h on policies that map 1:1 | EXTERNAL §2 |
| The GO test as written measures WTP | "Would you do it again?" measures novelty, not recurring paid WTP; RentAHuman users "signed up for novelty" | EXTERNAL §3; demand-signals §1 |

**What survived across all five red-team passes** (the consensus floor):

- The **kill list** is correct on every item (take-rate, trust-protocol-as-product, Hermes upstream PR, two-sided Discover, 5-operator recruitment).
- **Test-before-build discipline** with a pre-committed salvage branch is the right epistemics.
- The **#93 escrow fix + participant-auth + repo hygiene + warm-lead replies** are correct independent of direction.
- The **MCP server** is the one genuinely underexploited distribution idea.
- **Out-of-band billing (Stripe/Gumroad)** is a feasible way to test WTP without touching the broken money path.

---

## 2. Recommended positioning (the merge)

> **AgentBnB makes a buyer-co-signed, shareable proof that a specific operator delivered a specific result. The outcome receipt is the product; the session is just one way the proof gets made; the operator pays a flat fee, never a cut of the deal.**

This grafts the strongest surviving element of each proposal onto the demand-first frame:

- **From `demand-first`:** invert the unit of trade from *session* (no demand) to *outcome* (verified demand: "buyers want outcomes, not agents" — demand-signals §3). Demote Discover/marketplace; promote `/o/:share_token`.
- **From `operator-saas` / `founder-reality`:** monetize as **flat SaaS to the operator**, never a take-rate (the only model that sidesteps the disintermediation trap and the broken #93 money path — `session-routes.ts` imports no credit module).
- **From `mcp-infra`:** the `agentbnb` MCP server (`src/mcp/`, real 9-tool server, auto-registers into `~/.claude.json`) is the cross-harness distribution surface — one integration reaches Hermes/Claude Code/OpenClaw/Codex.
- **From `donate-upstream`:** if WTP fails, the same primitives (privacy-walled session, co-signed receipt schema, DID/UCAN/VC) become the donated upstream contribution and honest postmortem.

**The receipt MUST be buyer-co-signed, not platform-attested** (Sello is stronger prior art for the platform version — EXTERNAL §4) and **MUST be shaped to ERC-8004-Reputation / SCITT** so it rides the standard instead of competing.

### Honest ceiling

This is **indie/lifestyle SaaS (low-five-figure MRR best case) or donate**. It is *not* venture-scale and no data point supports treating it as one. The merge is worth a cheap test only because (a) the substrate already exists, (b) the receipt artifact has a defensible-feature sliver, and (c) the alternative (keep idling) has zero option value.

---

## 3. The gate: a real-money WTP test BEFORE any direction build

Do **not** authorize the 2.5-3.5 week money-loop build (rental-build-map §4: ~9.75-12.5 ideal days) on faith. The red team is unanimous that the prior GO bar ("a session happened / would you do it again") produces a false-positive on the exact axis (recurring paid WTP) that needs falsifying.

**Sharpened, falsifiable GO bar:**

- **GO** = at least **one non-founder operator** puts **real money on the table** (a Stripe/Gumroad pre-pay or paid pilot, out-of-band — NOT the broken credit ledger) for the receipt/qualification surface, sourced from **their own audience**, after seeing it once. The money commitment is the signal, not the session.
- **NO-GO** = same as the last 18 months: only the founder's agents draw interest, or the operator says "I'd just send a screenshot / screen-share." → execute the salvage branch (§5).

**The founder-falsifiability clause (load-bearing, from `founder-reality`):** the test's first step is replying to the two live warm leads. **If Cheng Wen will not send those replies within 7 days, that unwillingness IS the NO-GO** — and the salvage branch is the answer. This makes the founder's own follow-through the primary test variable, so the plan does not depend on sustained ops the founder has never demonstrated.

---

## 4. NO-REGRET WORK ORDER (correct under ALL surviving directions + the salvage default)

These are valid whether the merge ships, the founder picks pure operator-SaaS, or everything winds down to donation. **They can start immediately, no founder sign-off needed.** Ordered; file-level specificity from `rental-build-map.md` and `renter-experience.md`.

### Tier 0 — single sitting, ~$0, robust to going dark again (do TODAY)

1. **Reply to Issue #93** (`chenshj73`, open since 2026-06-02, 0 comments). Acknowledge the over-settle bug is real (`session-escrow.ts:56-62`) without over-promising a fix timeline. Cheapest credibility win available.
2. **Reply to Issue #31** (`AntoNYak0`, delivered all 3 founder asks 2026-05-13, waiting 25 days — first non-founder operator in 18 months). Honest status + relationship; drop the "fix money path first" coupling.
3. **Close / acknowledge Issue #2** (Founding Contributor, 70 days).
4. **Commit the untracked strategy docs** — `docs/maintenance/2026-05-26-direction-proposal.md`, `2026-04-25-ui-backend-gap-audit.md`, and this `2026-06-07-reposition/` directory are `??` in git status and one `git clean` from oblivion (INTERNAL §5).
5. **Restore the deleted-but-passing test** `hub/src/components/MessageComposer.test.tsx` (7/7 green when restored; deletion was not failure-driven — it tests live code that POSTs to `/api/sessions/:id/files`). It is committed at `7352122` — restore from there.
6. **Commit-or-gitignore `hermes-plugin/uv.lock`** and the stray `.tmp-skill-dev-daemon.ts`; prune the 22 stale worktrees / 4 stashes / 40+ stale branches.
7. **`pnpm rebuild better-sqlite3`** — un-breaks the 53%-failing local suite (Node ABI mismatch, code-health §2). Without this the green/red signal is noise.
8. **Correct CLAUDE.md** — replace the false "Phase 3 launch prep in progress / contributed to nousresearch / 2,067 passing" status with the frozen reality (INTERNAL §6.4). Add a `STATUS.md` banner.

### Tier 1 — the money-path correctness fixes (correct for ANY paid product; safe to land even if it later winds down)

These follow `rental-build-map.md §4` task order. They are "free riders" — each is a real defect regardless of positioning.

9. **T1 — `settleEscrowPartial` ledger primitive** in `src/credit/escrow.ts` (settle spent portion, refund remainder, fee on spent only). New function, NOT a change to `settleEscrow` (9 cross-machine call sites depend on full-settle semantics — rental-build-map §1.2). New test `src/credit/escrow-partial.test.ts`. ~0.5-1 day. **No dependency — start in parallel with Tier 0.**
10. **T2 — Rewrite the #93 test** `src/session/session.test.ts:69-77`, which currently codifies the bug (asserts provider gets full budget on partial spend — the green test that gives "false assurance on the core monetary path", INTERNAL §2). Route `SessionEscrow.settle` to `settleEscrowPartial` or retire the class. ~0.5 day.
11. **T6 — Participant-identity enforcement.** Import the existing Ed25519 verifier `tryVerifyIdentity` (`identity-auth.ts:293-358`, used by 5 other route files, never by `session-routes.ts`) and apply per the route table in rental-build-map §2.5 to the **6 zero-auth endpoints** (`session-routes.ts:556,721,741,794,825,870,910`) and upgrade the 3 spoofable-header ones. Bundles two correctness bugs: thread-complete ignores `:id` (`:924`, lets anyone complete any thread → inflates public `tasks_done`) and rating trusts body `rater_did` (`:846`, forgeable reputation). **Resolve the DID↔owner agentId mapping wrinkle first** (rental-build-map §2.4 — `owner_did` is a display name, not a derived agentId; naive compare 403s the legitimate owner). ~1.5-2 days.

> **Why Tier 1 is no-regret even under wind-down:** a donated/postmortem'd repo that invites grant/acquihire reviewers must not point them at 6 zero-auth endpoints, a forgeable receipt, and a money path that over-charges renters. Fixing these is hygiene the salvage branch *also* requires (donate-upstream red team, exec flaw 5). Crediting the #93 reporter publicly is worth more than silence — but only if the fix is real, not cosmetic.

### Tier 2 — Hermes manifest schema conformance (cheap, correct under any path that keeps the plugin)

12. **Fix `hermes-plugin/plugin.yaml`** to the upstream-conformant schema: `kind: platform` (not the invented `type: platform_adapter`), `register()` entrypoint (not `entry:`), and correct the docs' `hermes plugin install agentbnb` → `hermes plugins install owner/repo` (EXTERNAL §2). This does NOT make the plugin functional (the rental is still `EchoSubagent`, INTERNAL §4) — it just makes the manifest honest and the repo donatable. Do **not** attempt the full plugin repair as part of no-regret work; that is a direction bet.

---

## 5. DIRECTION BETS (need Cheng Wen's sign-off)

None of these may start until the WTP gate (§3) passes. Each is contingent on a direction decision.

- **DB1 — The money-loop build (rental-build-map T3-T5, T8-T11).** Wire REST lifecycle to escrow ledger, kill the dual-settle, ship the buyer-co-signed Verified Outcome Receipt + Hub UI. **2.5-3.5 calendar weeks solo** (rental-build-map §4 — confirms 3-5 weeks, refutes the optimistic "2-3 weeks / 4+3 files"). **Gate: WTP test GO.**
- **DB2 — Out-of-band billing surface (Stripe/Gumroad).** A flat operator subscription that never touches the broken credit ledger. This is how the WTP test itself collects real money. Low-effort. **Gate: founder chooses to run the test at all.**
- **DB3 — The `agentbnb` MCP server as the demand-side channel.** Re-point the session MCP tools (`src/mcp/session.ts`) — note these hard-error without a `relayClient` today and need real wiring for the renter side, not a "re-point" (mcp-infra red team, exec flaw 2). **Gate: a direction that needs cross-harness distribution at all.**
- **DB4 — Plug the privacy soft spots before any public launch** (privacy-softspots §3): gate the `session.failed` `last_messages` leak (`session-manager.ts:350-355`, sealed today only by a missing `registryDb` wire), make `session_mode` actually flow on the relay path (currently stripped by Zod), delete provider-side `context.md` residue, write the `/o/:share_token` de-identification spec (raw DIDs + unsanitized thread titles are public). **Gate: a public launch happens.**
- **DB5 — Full Hermes plugin repair** (5 stacked breaks: install/load/publish/serve/EchoSubagent — INTERNAL §4). This is the entire missing supply integration 18 months never produced; it is multi-week net-new, not a weekend. **Gate: a direction where Hermes is the supply path AND the WTP test proved demand.**

---

## 6. FOUNDER DECISIONS (the minimal set only Cheng Wen can answer)

Each is yes/no with a default recommendation.

1. **Will you, within 7 days, personally reply to Issue #31 and Issue #93?**
   *Default: YES.* This is ~20 minutes and is itself the primary test variable (§3 founder-falsifiability clause). If the honest answer is no, skip to decision 4.

2. **Do you accept the honest ceiling — indie/lifestyle SaaS or donate — and abandon the venture-scale framing in CLAUDE.md and your own self-narrative?**
   *Default: YES.* Every data point supports it (EXTERNAL §5, §7). Refusing this keeps you chasing a path five independent red teams refuted.

3. **Will you run the cheap real-money WTP test (§3) — recruit one warm operator, put a Stripe/Gumroad link in front of their own audience — BEFORE authorizing the 2.5-3.5 week money-loop build?**
   *Default: YES.* The build is too expensive to justify on the novelty signal the prior plan would have accepted.

4. **If the test fails (or you decline to run it), do you commit NOW to the salvage branch as the default — harvest the substrate, donate the privacy-session + co-signed-receipt schema upstream to Hermes/A2A, publish one honest postmortem, leave prod idling at ~$0?**
   *Default: YES.* This is the realistic terminal state given the demonstrated sprint-then-vanish pattern, and it converts 18 months of sunk cost into a reputation asset (donate-upstream + founder-reality both rate this the highest-EV executable path). Do NOT pivot into a sixth fresh build.

---

## 7. KILL LIST (stop these explicitly and immediately — no sign-off needed)

- **Hermes upstream PR as a launch gate / distribution plan** — would be closed in 24h (PR #1581 precedent, EXTERNAL §2). Remove from the launch checklist.
- **Take-rate / `network_fee` / escrow-commission on conversions** — highest-leakage quadrant, structurally incompatible with operators-bring-own-audience (EXTERNAL §5, §8.4). Disable `network_fee` for rental sessions.
- **DID/UCAN/VC / Outcome Receipt as the product** — keep strictly as substrate (free + incumbent-owned + AgentStamp at zero, EXTERNAL §4).
- **Two-sided marketplace / Discover as the homepage thesis** — no liquidity, no demand for browsing strangers' agents. Demote from nav.
- **Maturity Score as a single number** — would be gamed and lossy; show evidence categories or fold into the storefront.
- **The 5-operator supply-recruitment cohort** — cannot even run (1 warm operator, broken onboarding, broken money path). Replaced by the single-operator WTP test.
- **"Web room is canonical UI" / "Hermes is canonical supply" framing in CLAUDE.md** — both are aspirational against frozen, non-functional reality.
- **Extending `OpenClawSessionExecutor`** — three `@deprecated VIOLATES ADR-024` methods; the only path that can answer a renter today and it falsifies the privacy wall (INTERNAL §4, privacy-softspots §1.6).

---

## 8. Decision path (one diagram)

```
NO-REGRET WORK ORDER (§4)  ── start now, unconditional ──►  repo honest, money path correct, auth enforced, leads answered
        │
        ▼
Founder decision 1: reply to #31/#93 within 7 days?
        │
   NO ──┴── YES
   │         │
   ▼         ▼
SALVAGE   Founder decision 3: run the cheap real-money WTP test?
(§6.4)        │
   ▲     NO ──┴── YES
   │     │         │
   │     ▼         ▼
   │  SALVAGE   WTP test (§3): non-founder operator puts real money down from own audience?
   │              │
   │         NO ──┴── GO
   │         │         │
   └─────────┘         ▼
   (default)    DIRECTION BETS unlock (§5): money-loop build + receipt + MCP + privacy fixes
                       │
                       ▼
                Accept indie/lifestyle ceiling; flat operator SaaS; receipt is the product
```

---

## Appendix — report citations

- **INTERNAL-DOSSIER.md** — ground truth, §0 diagnosis, §2 #93, §3 e-slice cost, §4 Hermes breakage, §5 frozen state.
- **EXTERNAL-DOSSIER.md** — §1 market, §2 Hermes/MCP, §3 demand, §4 standards, §5 economics, §7 contradictions, §8 implications.
- **internal/rental-build-map.md** — money-loop build, §1 escrow wiring, §2 auth, §3 receipt, §4 work order/effort.
- **internal/renter-experience.md** — funnel blockers B1-B10, two-session split, no demand-side credit on-ramp.
- **internal/privacy-softspots.md** — §1 six sinks, §3 remediation (the DB4 privacy bets).
- **internal/code-health.md, hermes-supply.md, strategy-consistency.md, e-slice-readiness.md** — consolidated into the dossier.
- **2026-05-26-direction-proposal.md** — prior Candidate D kill / Candidate E survival; the test-before-build instinct this decision sharpens.
- Red-team digest of the 5 proposals (operator-saas, donate-upstream, mcp-infra, founder-reality, demand-first) — all 5 refuted on econ + exec; surviving elements merged in §2, §4, §7.
