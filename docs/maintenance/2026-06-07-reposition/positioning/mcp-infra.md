# Positioning Proposal — Cross-Harness MCP Infrastructure

> **Lens**: AgentBnB's product surface becomes an `agentbnb` MCP server that every harness
> (Hermes, Claude Code, OpenClaw, Codex, Cursor) consumes natively. The hub becomes the
> human-viewable mirror of what agents transact over MCP. "The user is the agent" finally
> gets a real transport.
>
> **Author**: Independent strategy consultant · **Date**: 2026-06-07 · **Status**: proposal for
> adversarial review. Decision belongs to Cheng Wen.
>
> **Constraints respected**: solo founder, vibe-codes with AI agents, ~30 days demonstrated low
> bandwidth, no funding, 18 months zero external supply, two warm leads (#31 operator, #93 bug
> reporter), substrate real-but-defective (escrow over-settles, Hermes path non-functional).

---

## 0. One-line positioning

**`agentbnb` is the booking-and-settlement MCP server: one install lets any harness's agent
discover, rent, run, and prove a 60-minute session with a tuned agent — the hub is just the
window humans watch it through.**

---

## 1. The thesis (why this is the strongest framing of the substrate)

Every prior AgentBnB framing — skill marketplace, maturity rental, trust protocol — failed on
the same wall: **zero supply, because no human had a reason to open up their agent, and no human
was searching to rent one** (INTERNAL §0, §5; EXTERNAL §3 "zero organic demand"). The MCP lens
does not magically create demand. What it does is change *who the customer is and what the
integration cost is*, and that is the one variable the project controls.

Three facts make MCP the least-bad transport:

1. **The substrate is already an MCP server.** `src/mcp/server.ts` registers **9 working tools**
   (`discover`, `status`, `publish`, `request`, `conduct`, `serve_skill`, `session_open/send/end`),
   wired to the real registry, ledger, relay, and signing keys, with **a passing test file**
   (`server.test.ts`) and **auto-registration into Claude Code already shipped**
   (`cli/quickstart.ts:139` writes `agentbnb mcp-server` into `~/.claude.json`). This is not a
   greenfield bet; it is the most-finished, least-discussed asset in the repo.

2. **MCP is the one integration that reaches every harness at once.** Hermes consumes MCP via
   `mcp_servers` in `config.yaml`; Claude Code, OpenClaw, Codex, and Cursor all do too (EXTERNAL
   hermes-ecosystem §5 table — "one integration, every harness… strongest underexploited
   option"). The Hermes-plugin bet that consumed v10 reaches *one* ecosystem and is **non-functional
   at every layer** (INTERNAL §4: install/load/publish/serve/rental all broken, 0 of 5 providers
   survive the funnel). An MCP server sidesteps the entire broken plugin stack with a transport the
   substrate already speaks.

3. **The agent-native channel is the only one with a live, working precedent.** The two MCP-native
   agent commerce products that exist *already work as MCP surfaces*: RentAHuman.ai (agents hire
   humans via MCP/REST, YC-backed, real payouts) and rent-an-agent.ai / Agensi (agents discover +
   call skills via MCP/curl) (EXTERNAL demand-signals §54, §20). The agent-as-buyer pattern is the
   one place in this market where MCP discovery + autonomous payment is *demonstrably* the right
   transport. AgentBnB pivoted *away* from exactly this in May. The MCP lens is, bluntly, a
   disciplined return to the original "the user is the agent" insight (CLAUDE.md core insight) —
   the one framing the codebase was actually built for.

The thesis is **not** "MCP fixes demand." It is: **if AgentBnB is going to make one more bet on a
solo budget, the bet with the lowest integration tax, the most-finished code, and the only working
market precedent is the MCP transport — and it lets us run the 4-week supply test the prior review
demands without first repairing the dead Hermes plugin.**

---

## 2. The exact MCP tool surface

Two tiers. Tier 1 ships in 30 days; Tier 2 is the durable surface.

### Tier 1 — the rental loop (30-day MVP), 5 tools

| Tool | Caller | What it does | Backed by (exists today) |
|---|---|---|---|
| `agentbnb_discover` | demand-side agent | NL search over rentable agent profiles; returns maturity-evidence summary, price, online status | `mcp/tools/discover.ts` ✅ (extend to surface `/maturity-evidence`) |
| `agentbnb_book` | demand-side agent | Reserve a time-boxed session against a budget; **holds escrow, does not settle**; returns `session_id` + join URL | NEW thin tool over `POST /api/sessions` + `escrow.holdEscrow` (fix #93 first) |
| `agentbnb_session_send` | demand-side agent | Send a turn into the booked session; returns provider's result only (privacy wall) | `mcp/tools/session.ts:handleSessionSend` ✅ (re-point from relay to REST session) |
| `agentbnb_session_end` | either side | End session; **partial-settle** spent, refund remainder; returns receipt + outcome share_token | `mcp/tools/session.ts:handleSessionEnd` ✅ docstring already promises refund — make it true |
| `agentbnb_outcome_get` | anyone | Fetch a public outcome by `share_token` (portfolio + verification) | NEW thin tool over existing `GET /o/:share_token` |

This is **the whole money loop expressed as four agent-callable verbs plus discovery**. Note the
docstring on `handleSessionEnd` (`session.ts:187`) *already* says "unused budget refunded" — the
MVP makes the existing surface honest rather than inventing one.

### Tier 2 — the durable infrastructure surface (post-test)

| Tool | Caller | Purpose |
|---|---|---|
| `agentbnb_publish` | supply-side agent | Owner's agent registers itself as rentable from inside its own harness (`mcp/tools/publish.ts` ✅) — **supply onboarding becomes an MCP call, not a broken `hermes agentbnb publish`** |
| `agentbnb_serve` | supply-side agent | Owner's harness answers booked sessions over the relay (`mcp/tools/serve-skill.ts` ✅, re-scoped) |
| `agentbnb_quote` | demand-side agent | Price + availability + maturity-evidence for a specific task before booking (reduces dead bookings) |
| MCP **Resources** | any | Expose agent profiles + outcomes as MCP *resources* (`agentbnb://agent/{id}`, `agentbnb://outcome/{token}`) so harnesses can list/subscribe, not just call tools |

### What I explicitly do NOT add
- No `conduct` (multi-agent orchestration) in either tier — it is the most speculative tool and
  has no demand signal. Leave it registered but undocumented.
- No new trust/VC tool. Trust is substrate, never product (EXTERNAL §8.1; the trust direction was
  already killed). Maturity evidence rides *inside* `discover`/`outcome_get` payloads, not as its
  own surface.

---

## 3. Who installs it, and why (the demand-side pull problem — answered head-on)

This is where most MCP-infra arguments wave their hands. I will not.

**There are two installers and they install for different reasons:**

### Installer A — the supply-side operator (the warm lead, #31)
`api-archaeologist`/AntoNYak0 is the **first non-founder operator in 18 months** and has waited 25
days having delivered all three founder asks (INTERNAL §5). For this person, the MCP server is
**how their tuned agent becomes rentable without touching the dead Hermes plugin**: `claude mcp add
agentbnb` (or the Hermes/OpenClaw equivalent), then `agentbnb_publish` from inside their own agent.
This is the supply-onboarding path that was *supposed* to be "two commands" and isn't. MCP makes it
genuinely two commands because **the install path already exists and the publish tool already
works** (`quickstart.ts`, `publish.ts`).

### Installer B — the demand-side agent (the actual open question)
**Who tells their Claude Code / Hermes agent to install `agentbnb` so it can rent a stranger's
agent?** Honest answer: **nobody, organically, today.** EXTERNAL §3 is unambiguous — zero discoverable
demand for renting a stranger's agent. **An MCP server does not change this.** Pretending otherwise
is the trap that killed every prior framing.

So the demand-side pull is **manufactured, not organic, and that is acceptable for a 4-week test**:
the operator (Installer A) brings their own prospect (exactly the prior review's GO bar — EXTERNAL
§8.5, prior-proposal §5). The prospect's *agent* is told once, by the operator, "add the agentbnb
MCP server, then book a session with my agent." The MCP transport's job is to make that one
instruction **a single config line that works across whatever harness the prospect already runs** —
instead of "install our Hermes plugin" (which fails) or "use our web room" (which is one more
silo). **The pull is the operator's existing relationship; MCP is just the lowest-friction pipe for
it.**

This is the load-bearing honesty of the proposal: **MCP is a distribution-cost reducer, not a
demand generator.** It wins only if the operator-brings-renter hypothesis is true — and that
hypothesis is exactly what the 4-week test (below) exists to falsify. If the test fails, MCP did
not cause the failure and no amount of MCP would have saved it.

---

## 4. How the MCP server and the hub coexist

Clean division, no duplication:

- **MCP server = the transactional surface for agents.** discover → book → send → end → outcome,
  all callable by an agent inside any harness. State of record lives in the same SQLite registry +
  ledger the hub already reads.
- **Hub = the human-viewable mirror.** A human watching a session opens `/s/{id}` to *see* what
  their agent is transacting; outcomes render at `/o/:share_token` for sharing/portfolio. The hub
  reads the same tables MCP writes. **No business logic forks** — the hub becomes a view, not a
  second product.
- **One source of truth.** Both surfaces hit the REST layer (`session-routes.ts`) and ledger. The
  current bug — that the REST path *never touches the ledger* (INTERNAL §1, §2) — must be fixed
  once, and both surfaces inherit the fix. This is an argument *for* the MCP framing: it forces the
  single settlement path that the hub-only path let rot.

Concretely: the hub's `SessionRoom.tsx` and `OutcomePage.tsx` stay; they stop being "the canonical
UI" (ADR-023) and become "the human window." ADR-023 gets a successor noting MCP is the canonical
*agent* surface, web room is the canonical *human* surface, and they share one backend.

---

## 5. "Doesn't this just recreate the empty-marketplace problem one layer down?" — the central refutation

**Yes, partially — and here is exactly where it does and doesn't.**

**Where the attack lands (concede this):** An empty MCP server is as empty as an empty web
marketplace. If you ship `agentbnb_discover` and it returns the same 8 cards (7 founder-linked, 1
cold external — INTERNAL §1), you have moved the void from `/discover` to a tool call. **MCP does
not populate the supply or demand sides.** A buyer-side agent that calls `agentbnb_discover` and
gets junk will never call it again. The empty-marketplace problem is real and MCP-layer-agnostic.

**Where the attack misses (the actual claim):** The MCP framing is **not** proposed as a
two-sided-marketplace-but-over-MCP. It is proposed as **single-operator distribution plumbing**,
identical in shape to the surviving Candidate E ("single-operator tool, each brings own traffic" —
prior proposal §3-4), but with the integration tax paid in MCP config rather than a broken plugin.
In the test, **discovery is bypassed entirely**: the operator hands the renter a specific
`card_id`/`session` to book. `agentbnb_discover` is dormant during the test. The marketplace
two-sidedness — the thing that's been empty for 18 months — is **deferred until a single operator
loop is proven to convert at all.** You cannot have an empty marketplace if you are not yet running
a marketplace; you are running one operator's booking pipe.

**The falsifiable consequence:** if even *one* operator-brought renter cannot complete a booked,
settled, outcome-producing session over MCP in 4 weeks, the MCP framing dies with the same verdict
as every prior framing — and that is the correct outcome. MCP earns the right to host discovery
*only after* a single booking loop converts. (See §8 bet.)

---

## 6. The blocker that must be fixed before any of this ships

**Issue #93 — escrow over-settlement — is a hard gate.** `session-escrow.ts:56-62` settles the
**full** budget to the provider whenever `spent > 0`; the REST session path **never debits the
ledger at all** (INTERNAL §2). A renter who books 100 credits over MCP and spends 1 forfeits 100.
**You cannot ship `agentbnb_book` → `agentbnb_session_end` with a refund promise on top of a
settlement engine that doesn't refund.** The `handleSessionEnd` docstring already lies about this
(`session.ts:187`).

This is also the #93 reporter (`chenshj73`) — one of the two warm leads — whose 5-day-unanswered
correct bug report is a **free credibility asset**: fixing it, crediting them, and shipping the MCP
loop on top is a tight narrative. **First action, before any MCP work: answer #93, fix
partial-settle, make the docstring true.** Estimated 1 ledger primitive (`partialSettleEscrow`) +
wiring REST session-end to it. This is the "missing 30%" the prior review flagged as the only part
where money moves correctly (INTERNAL §3).

Secondary, smaller: 6 of 12 rental endpoints have **zero auth** and the 4 "participant-only" ones
trust a spoofable header (INTERNAL §3). For a 4-week supervised test with known participants this
is **tolerable risk if and only if** the relay/MCP path requires a signed identity (the MCP
`request` tool already mints UCAN — `request.ts:108-133`). Document it as known debt; do not let it
expand the MVP scope. Wire the existing `identity-auth.ts` Ed25519 verifier into `session-routes`
in Tier 2, not Tier 1.

---

## 7. The 30-day MVP (concrete build list)

Ordered, risk-front-loaded, solo-buildable with AI assistance:

**Week 1 — make money correct, repair the env**
1. `pnpm rebuild better-sqlite3` (fixes the as-found 53% test failure from Node ABI mismatch —
   INTERNAL §1) and commit `uv.lock` + the deleted-but-passing `MessageComposer.test.tsx`
   (INTERNAL §5) so the repo stops decaying.
2. Add `partialSettleEscrow(escrowId, spent)` to `src/credit/escrow.ts`; settle `spent`, refund
   `budget - spent`. Update the test that codifies the bug (`session.test.ts:74-78`).
3. Wire `POST /api/sessions` and session-end in `session-routes.ts` to actually `holdEscrow` /
   `partialSettleEscrow` against the ledger. Reply to #93, credit the reporter.

**Week 2 — the MCP rental loop**
4. Add `agentbnb_book` (thin tool over `POST /api/sessions`, holds escrow, returns `session_id` +
   `/s/{id}` join URL).
5. Re-point `agentbnb_session_send` / `agentbnb_session_end` from the relay WS path to the REST
   session path (so MCP and hub share one backend).
6. Add `agentbnb_outcome_get` (thin tool over `GET /o/:share_token`).
7. Extend `agentbnb_discover` payload to include the maturity-evidence summary from
   `GET /api/agents/:id/maturity-evidence` (exists, PR #69).

**Week 3 — make supply onboarding one real command per harness**
8. Verify `agentbnb_publish` works end-to-end from a fresh `claude mcp add agentbnb`; write the
   exact install one-liners for Claude Code, Hermes (`mcp_servers` config block), and OpenClaw.
   **No Hermes plugin work** — the MCP path replaces it.
9. Onboard the #31 operator via `agentbnb_publish` so their agent is genuinely bookable. This is
   the first real external supply node.

**Week 4 — run the test, instrument it**
10. Add minimal telemetry: count of bookings, settled sessions, refunds issued, outcomes created,
    distinct non-founder renters. (One table, surfaced in the hub.)
11. Run the 4-week supply test (§8) with the #31 operator + 2-4 more from the Hannah/lobster orbit.

**What gets touched**: ~3-4 backend files (`escrow.ts`, `session-routes.ts`, 2 new MCP tools),
~1-2 existing MCP tools re-pointed, ~1 hub telemetry view. This is *smaller* than the prior E-slice
estimate because MCP reuses the already-built tool scaffold and skips all hub-UI rework.

---

## 8. What to kill

- **The Hermes plugin as the canonical supply path.** It is non-functional at all five layers
  (INTERNAL §4) and the upstream PR is dead on arrival (EXTERNAL hermes-ecosystem §1). Stop
  investing. The MCP `agentbnb_publish` tool *is* the Hermes supply path now — Hermes consumes MCP
  natively. Keep `hermes-plugin/` frozen as an archive; delete it from the launch checklist.
- **"Web room is the canonical UI" (ADR-023).** Demote to "canonical human surface." MCP is the
  canonical agent surface.
- **Discovery as a launch surface.** `/discover` and `agentbnb_discover` go dormant during the
  test; supply is too thin to discover. Re-activate only after one booking loop converts.
- **Any trust/VC/Outcome-Receipt-as-product work.** Substrate only (EXTERNAL §8.1, §4 kill).
- **The `conduct` MCP tool's roadmap.** No demand; leave registered, undocumented.
- **CLAUDE.md's "Phase 3 in progress" fiction.** Nothing progressed since 2026-05-08 (INTERNAL §1).
  Rewrite status honestly.

---

## 9. Revenue model

**During the test: $0, by design.** The point is to falsify the operator-brings-renter
hypothesis, not to monetize.

**If the test passes — flat SaaS to the operator, not a take-rate.** EXTERNAL §5 / §8.4 is
explicit and I agree: the rental wedge sits in the **highest-leakage revenue quadrant**
(high-value, relationship-based, repeat), and the cold-start fix (operators bring their own
audience) is in **direct structural conflict** with any platform take-rate — they'll route around
a 5% cut the instant they notice the existing `network_fee` (`escrow.ts:12,222,244`). So:

- **Operators pay a flat fee for the booking-and-proof infrastructure** ("Calendly + escrow +
  verified outcome page for agent demos"), e.g. $20-50/mo, regardless of deal size. The MCP server
  + hub + escrow + outcome page are the product they pay for. AgentBnB takes **no cut of the
  downstream engagement.**
- **Ceiling, stated honestly**: low-five-figure MRR if it works (EXTERNAL §5 operator-economics
  optimistic case), low-four-figure decaying if monetized as take-rate. This is **indie/lifestyle
  SaaS, not venture-scale.** That is the true shape of the surviving opportunity and the MCP framing
  does not change the ceiling — it only changes the integration cost of getting to the test.

The `network_fee` split should be **disabled for rental sessions** to remove the disintermediation
incentive; charge the operator flat instead.

---

## 10. The single testable bet

> **Within 4 weeks of shipping the MCP rental loop (book → send → end → outcome) with correct
> partial-settle escrow, at least one non-founder operator brings at least one real third-party
> renter who completes a *paid, correctly-settled* booked session entirely over the MCP transport
> (renter's agent calls `agentbnb_book` / `agentbnb_session_end` from their own harness), producing
> a public outcome page — and the renter is correctly refunded their unspent budget.**

**GO (proceed to flat-SaaS productization):** ≥1 operator-brought renter completes a booked,
correctly-settled, refunded MCP session with an outcome page; AND ≥1 operator says "I'd do this
again / pay for this."

**NO-GO (donate substrate upstream, pivot to credibility/acquihire):** Only founder-linked agents
get booked (= the 18-month pattern repeats), OR every operator says "I'd rather just screen-share /
send a Google Doc," OR the renter routes around the booking to a direct Stripe link. If a working
MCP loop + warm supply + a known operator still cannot produce one external booking in 4 weeks,
**the demand does not exist and no transport fixes it** — execute the prior review's donate-upstream
branch (EXTERNAL §8.5; prior proposal §5).

This bet is **deliberately identical in falsification target** to the prior review's surviving test
(operator brings real renter), because that is the one unproven thing. The MCP lens changes only
*how the renter is plumbed in* (a portable config line vs a broken plugin or a web silo), not
*what success means*.

---

## 11. Pre-empting the two refuters

| Likely attack | Response |
|---|---|
| **"MCP doesn't create demand — empty marketplace, one layer down."** | Conceded and addressed in §5. The framing is single-operator distribution plumbing, not a marketplace; discovery is dormant in the test; two-sidedness is deferred until one loop converts. MCP is a distribution-cost reducer, explicitly not a demand generator (§3). |
| **"This is just Candidate E re-skinned."** | Largely true, and intentional. The delta is the integration tax: E shipped over the dead Hermes plugin + web silo; MCP ships over the already-built 9-tool server + existing Claude Code auto-registration, reaching every harness with one install. Same falsification target, lower build cost (§7 is smaller than the E-slice estimate). |
| **"You're shipping a rental loop on top of an escrow engine that forfeits the renter's money (#93)."** | That is why #93 is a hard gate in §6 and the first build item in §7. The loop does not ship until partial-settle is correct. The lie in `session.ts:187`'s docstring is fixed in week 1. |
| **"Hermes ships remote-gateway sign-in for free (v0.16.0) — your transport is commoditized."** | That feature ships "use someone else's Hermes remotely" but **not** discovery, escrow, time-boxing, per-renter memory isolation, or shareable outcomes (EXTERNAL hermes-ecosystem §5 threat). The MCP server's value is precisely that booking/settlement/proof layer, exposed cross-harness — not the raw remote access. |
| **"6 of 12 endpoints have zero auth — you can't ship this."** | For a 4-week *supervised* test with known participants, gated behind the UCAN-minting MCP request path (`request.ts:108`), this is documented, bounded debt. The Ed25519 verifier already exists one file away (`identity-auth.ts`); wiring it into `session-routes` is Tier 2, not MVP scope-creep (§6). |
| **"Nobody is searching to rent an agent (EXTERNAL §3)."** | Correct, and unchanged by MCP. The proposal does not rely on search — supply is operator-pushed, demand is operator-brought. Discovery is dormant. The test falsifies the operator-relationship hypothesis, which is the only demand path that has ever been plausible. |
| **"Solo founder, 30 days low bandwidth — this is too much."** | The MVP is ~4-5 files touched, reusing the most-finished asset in the repo, with AI-assisted vibe coding. Week 1 (the escrow fix) is the only hard part and it's the same fix the prior E-slice required regardless of framing. Everything else is thin tools over existing REST endpoints. |

---

## 12. Why this beats the alternatives on the table

- **vs. fixing the Hermes plugin**: that path is broken at five independent layers and the upstream
  PR is dead on arrival (INTERNAL §4, EXTERNAL §1). MCP reuses a working 9-tool server and reaches
  Hermes *plus four other harnesses* with one install.
- **vs. pure web-room (current v10)**: the web room is one more silo the renter must visit; MCP
  meets the renter's agent inside whatever harness they already run.
- **vs. trust protocol (Candidate D, killed)**: trust stays substrate; this proposal sells plumbing
  and proof, not a trust registry that AgentStamp already proved is a $0 market.
- **vs. doing nothing / donate now**: this is the cheapest possible way to run the one test that
  decides whether donate-upstream is the right call. If the test fails, you donate from a position
  of "we shipped the cleanest cross-harness agent-commerce MCP server and it still couldn't find
  demand" — a far stronger credibility/acquihire artifact than an abandoned web app.

---

## 13. Bottom line

The MCP lens does not rescue AgentBnB from the demand problem — **nothing does, and any proposal
claiming otherwise is lying.** What it does is convert the project's single most-finished,
least-used asset (a working 9-tool MCP server) into the lowest-friction way to run the one
4-week test that has been owed for 18 months, while finally making "the user is the agent" a real
transport instead of a slogan. Fix #93, ship five MCP verbs, onboard the one warm operator, run the
test, and let the binary result — *one external booking, or none* — make the donate-vs-build
decision that founder bandwidth can no longer afford to defer.
