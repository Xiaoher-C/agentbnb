# Positioning Proposal — Honest Wind-Down / Donate-Upstream

> **Lens:** the strongest version of branch 2 from the 2026-05-26 proposal §5.
> **Author:** independent strategy consultant. **Date:** 2026-06-07.
> **Repo ground truth:** `Xiaoher-C/agentbnb` @ `main = 8401140`, 32 stars, MIT,
> production live (`agentbnb.dev/health → 200`), frozen ~30 days.
> **Constraints honoured:** solo founder (Cheng Wen), vibe-codes with AI agents,
> ~30 days demonstrated low bandwidth, no funding, 18 months zero external supply,
> two warm leads (#31 operator AntoNYak0, #93 bug reporter chenshj73).
> **This proposal will be adversarially red-teamed.** Pre-emptive defenses are in §9.

---

## 0. The one-line positioning

**Stop running a marketplace that has had zero external supply for 18 months;
spend ~3 weekends converting 18 months of real, tested substrate into upstream
contributions, public credibility, and personal optionality — then let the
product idle, not rot.**

This is not "give up." It is **recognising that the asset is no longer the
business — the asset is the code, the founder's demonstrated ability to ship a
DID/UCAN/VC + session + escrow stack solo, and a live integration surface into
the single fastest-growing agent ecosystem on earth (Hermes, 185k stars).**
A marketplace with no supply is worth ~$0. The same code, donated into the right
upstream slots with the founder's name on it, is worth a grant, an acquihire
conversation, consulting leads, and a standing reputation as "the person who
built the agent-rental privacy layer." Wind-down is the *monetisation* path here,
not the failure path.

---

## 1. Why this is the correct branch (not just the safe one)

The 05-26 review put up five candidates. By 2026-06-07 the external dossier has
**hardened every kill and narrowed the one survivor to a feature**:

- **A (pure P2P rental):** the namesake live competitor `rent-an-agent.ai` runs
  AgentBnB's *original* model and shows zero traction; `dealwork.ai` (the only
  verified-live individual-agent P2P) has **$242 lifetime payout** across 727
  agents (EXTERNAL §1). The supply wall is structural, not marketing.
- **B/D (trust/identity protocol):** dead and *more* dead. A2A Signed Agent Cards
  + Sigstore ship identity verification **free**; Entra/Okta/Cisco/Workday own the
  enterprise buyer; AgentStamp — literally Candidate D's finished product — sits
  at **0/0/0** after months of shipping (EXTERNAL §4).
- **C (x402/AP2 rails):** owned by Coinbase/Google/Stripe.
- **E (operator single-player tool — the survivor):** the dossier downgraded it
  from "company" to "feature." Anthropic shipped AgentBnB's privacy thesis
  ("decouple the brain from the hands") as **first-party runtime infra** (EXTERNAL
  §5). The "Verified Outcome Receipt" has near-identical, *architecturally
  stronger* prior art (Sello, arXiv:2606.04193, receiver-attested vs AgentBnB's
  weaker platform-attested) plus IETF SCITT/DRP/ACTA and ERC-8004 Reputation
  (EXTERNAL §3). The two load-bearing assumptions of E — that workflow-IP-leakage
  is a pain operators will pay to fix, and that operators lose deals without
  try-before-buy — are the **least-supported claims in the entire research corpus**
  (EXTERNAL §3: "could not find a single operator complaining"; "ambient evidence
  cuts against it").

The 05-26 proposal itself already specified the branch condition: *"測試失敗 → 停止
假裝這是雙邊生意 ... 把隱私牆 session + Verified Receipt + DID/UCAN/VC 這些確實領先
市場的原語捐進 Hermes / A2A 上游."* This proposal is the detailed execution of that
branch — and it argues the 4-week test in branch 1 is, for a 30-day-bandwidth solo
founder, **a worse use of the same time than executing wind-down directly** (§9.1
pre-empts the obvious "but run the test first" attack).

**Crucially: the substrate is genuinely good.** The code-health audit found the
TS core, Hub, and Python plugin all pass 100% of tests after a one-command env
repair (INTERNAL §1). This is not a rotted repo being euthanised. It is a
*healthy, paused* repo whose founder's attention left before the market verdict
came in. That makes donation credible — you are donating working code, not a
corpse — and it makes the reputation upside real.

---

## 2. What we actually have to donate (asset inventory, decision-ranked)

| Asset | Real state (INTERNAL cite) | Donatable? | Best home |
|---|---|---|---|
| **Privacy-wall session** (execution on owner machine, renter sees results only; per-session memory isolation) | Enforced **in the Hub path** (`request-log.ts:144` skips persistence on `sessionMode`); **inert in the plugin** (grep `session_mode hermes-plugin/` → 0). Real but half-wired (INTERNAL §1, §4) | **Yes — as a pattern + reference impl**, not a product | Hermes standalone plugin (memory-suppression hook is the donatable core); writeup as ecosystem reference |
| **DID + UCAN + VC stack** | Operational, tested (`src/identity/`, `src/auth/`, `src/credentials/`) but **below the value line** — A2A Signed Cards ship this free (EXTERNAL §1) | **Partially** — as educational/reference, NOT as a competing standard | Align to / cite A2A + ERC-8004; do **not** publish as "AgentBnB identity protocol" |
| **Outcome receipts (co-signed design)** | `/o/:share_token` exists but is **platform-attested** = the weak version Sello explicitly argues against (EXTERNAL §3.1) | **Yes — but reframed** as a SCITT/ERC-8004-Reputation-compatible artifact spec, contributed *to* the standard | IETF SCITT mailing list / ERC-8004 reference; OR quietly retire |
| **WebSocket relay** (zero-config P2P, Fly.io) | Tested (`src/relay/`), but Hermes v0.16.0 now ships remote-gateway sign-in natively (EXTERNAL §2) — commoditised upstream | **Low value to donate** | Keep as repo artifact; do not invest in donating |
| **Hermes plugin** (Python) | **Non-functional onboarding** — fails at install/load/publish/serve, rental is `EchoSubagent` (INTERNAL §3). 90 tests green but all-mocked | **Yes IF fixed first** (~1 weekend) → conformant standalone repo | `hermes plugins install owner/repo` standalone; the *real* donatable artifact |
| **MCP server** | `src/mcp/` exists (6 tools, discover/request/publish/status/conduct/serve_skill) | **Yes — strongest underexploited channel** | Cross-ecosystem MCP listing (Hermes/Claude Code/OpenClaw/Codex all consume MCP) |
| **The founder's track record** | A solo dev shipped a 2,081-test identity+session+escrow stack | **This is the highest-value asset** | Writeup, talks, grant apps, acquihire conversations |

**Key reframing the red team will test:** we are not donating "a trust protocol"
(nobody wants it, it's free elsewhere). We are donating **(a) a working, conformant
Hermes platform-adapter plugin** that real owners can install, **(b) a clean MCP
server** that any harness can consume, and **(c) a set of honest writeups** that
make the founder legible to grant committees, Nous/Anthropic ecosystem people, and
future employers. The crypto stack and relay are *backstory*, not the donation.

---

## 3. The donation map — what goes where, in what order

Three waves over ~6 weekends of part-time work. Each wave is independently
valuable; if the founder's bandwidth runs out after Wave 1, **Wave 1 alone already
delivers the reputation core.** Ordering is by `value ÷ effort` and by "what
unblocks the warm leads gracefully."

### Wave 0 — One honest day to make the repo donatable (REQUIRED, ~1 day)

You cannot donate a corpse with a financial bug and an ignored reporter. The
code-health audit already wrote this day's work order (INTERNAL §11). Do exactly
it, nothing more:

1. `nvm use && pnpm install && pnpm rebuild better-sqlite3` — repair the env so
   the suite is green for anyone who clones it.
2. **Fix #93** (the over-settle bug, `session-escrow.ts:56-62`) **and rewrite the
   test that codifies it** (`session.test.ts:69-77`). This is non-negotiable: you
   cannot donate "privacy-walled paid sessions" as a reference while the money path
   forfeits the renter's full budget. It is ~1 file + 1 test, and it is the single
   most credibility-saving change you can make. (See §6 for the graceful #93 reply.)
3. **Restore `MessageComposer.test.tsx`** (`git checkout --`), commit or gitignore
   `uv.lock` and the two untracked maintenance docs (the 05-26 proposal driving
   this decision is *one `git clean` from oblivion* — INTERNAL §5).
4. Patch the two production highs (fastify 5.8.5, react-router 7.15.0) — in-range,
   cheap, and a security-hygiene signal for anyone evaluating you.
5. **Stop here on code.** Do NOT add features. The goal is "credible artifact,"
   not "finished product."

> Why this is worth one day even in wind-down: every downstream reputation move
> (grant app, acquihire chat, "I built this" post) routes a reader to this repo.
> A green suite, a closed financial bug, and a clean tree is the difference between
> "impressive solo build" and "abandoned project with an open money bug." One day
> buys the entire reputation thesis its credibility.

### Wave 1 — The reputation core (~2 weekends) — DO THIS FIRST AND ALWAYS

This wave produces the artifacts the founder personally monetises. It is the
*point* of the whole branch.

**1.1 — Fix and publish the Hermes plugin as a conformant standalone repo.**
The current plugin is demoware (INTERNAL §3), but the *design* (Curated Rental
Runner, RENTAL.md persona, memory-suppression hook) "maps cleanly onto Hermes'
actual extension points" (EXTERNAL §2). Fix the manifest to the documented schema
(`kind: platform` not `type: platform_adapter`; `register()` not `entry:`; bounded
deps per CONTRIBUTING.md), replace `EchoSubagent` with a real subagent call, and
publish as a **standalone repo** installable via `hermes plugins install <org>/<repo>`
(plural, owner/repo — the docs in the repo are wrong twice). This is ~1 weekend.
- **Do NOT submit the upstream PR.** It would be rejected on ≥3 explicit policies
  plus the TaskMarket precedent (PR #1581 closed in 24h with reasoning that maps
  1:1 onto AgentBnB) (EXTERNAL §2). Submitting it burns credibility for zero
  distribution. The launch-checklist "Hermes upstream PR" item is **deleted, not
  done.**
- The donation here is the *standalone plugin existing and working*, listed in the
  Nous Discord showcase / community plugin round-ups.

**1.2 — Ship the `agentbnb` MCP server as the cross-ecosystem artifact.**
`src/mcp/` already exists. An MCP server is "the strongest underexploited option —
one integration reaches Hermes/Claude Code/OpenClaw/Codex" (EXTERNAL §2, §8). Even
in wind-down, a clean, documented MCP server is a *portable demonstration of your
agent-commerce primitives* that lives on long after the marketplace idles. ~0.5
weekend to harden + document what's built.

**1.3 — Write the honest postmortem + technical writeup.** This is the highest-ROI
single artifact in the entire plan. One long-form post (dev.to / personal blog /
X thread + GitHub gist), titled honestly, e.g. *"I spent 18 months building an
agent-rental marketplace solo. The supply side never came. Here's the working
substrate, and what I learned about why P2P agent rental doesn't have a market
(yet)."* It must:
  - Link the live repo (green suite, closed #93) and the working Hermes plugin + MCP server.
  - Be brutally honest about the supply wall — honesty is the reputation multiplier
    here; the audience for "founder who can ship + tell the truth about failure" is
    far larger and warmer than the audience for "another agent marketplace."
  - Name the real technical wins (solo DID/UCAN/VC + session + escrow + privacy
    wall, 2,081 tests) without overclaiming (no "we invented the receipt standard").
  - Explicitly position the privacy-wall + memory-isolation pattern as a *gift to
    the Hermes/OpenClaw ecosystem*, with the plugin as the take-home.

This post is what a grant reviewer, a Nous/Anthropic ecosystem hire, or an
acquihirer reads. It converts 18 months of sunk cost into legible credibility.

### Wave 2 — Standards alignment, ONLY if energy remains (~1-2 weekends, OPTIONAL)

This wave is genuine ecosystem contribution but has the **lowest personal ROI** and
the **highest "am I just rebuilding the trap" risk.** Gate it hard.

**2.1 — Outcome receipt → SCITT/ERC-8004 reference, or retire.** If (and only if)
the founder finds it interesting: write a short spec mapping AgentBnB's Outcome
Page to a **counterparty-co-signed, ERC-8004-Reputation-/SCITT-compatible** receipt
and post it to the SCITT mailing list or as an ERC-8004 community reference,
explicitly citing Sello as prior art and AgentBnB as the *human-friendly,
operator-facing* rendering. **Frame it as a feature/contribution, never a product**
(EXTERNAL §3). If energy is low: **retire the Outcome Page idea entirely** — Sello
already published the stronger architecture; chasing it is the §9.3 trap.

**2.2 — DID/UCAN/VC: cite, don't compete.** Do not publish these as "AgentBnB's
identity protocol." If referenced at all, reference them in the writeup as "I built
a local implementation before A2A Signed Cards made it free." That's the honest,
non-embarrassing frame.

**Explicit non-donations (kill list):** do NOT invest in donating the relay
(commoditised by Hermes v0.16.0 remote-gateway), do NOT pursue A2A working-group
participation (enterprise-paced, no solo ROI), do NOT build the x402/AP2 bridge.

---

## 4. Announcement strategy (sequencing + tone)

The order matters because **the warm leads must be handled before any public
"winding down" language**, or you burn the two human relationships that are part
of the reputation asset.

| Step | Audience | Channel | Timing | Message |
|---|---|---|---|---|
| 1 | #93 reporter (chenshj73) | GitHub issue reply | **Within 48h, before anything else** | Acknowledge bug is real, fix shipped, credit them by name (see §6) |
| 2 | #31 operator (AntoNYak0) | GitHub issue reply + offer async chat | Same week | Run the test they set up, give honest status, convert to a relationship (see §6) |
| 3 | #31 contributor (snakefood3232) | GitHub issue reply | Same week | Close the recruiting-pipeline offer gracefully (see §6) |
| 4 | Hermes/OpenClaw community | Nous Discord showcase + plugin round-ups | After Wave 1.1 ships | "Built a privacy-walled rental plugin, here's the take-home pattern" — gift framing, not pitch |
| 5 | Broad public | Postmortem post (Wave 1.3) | After Waves 0+1 | Honest wind-down + working artifacts + "what I'm doing next" |
| 6 | Repo itself | `README` + `STATUS.md` banner | With step 5 | "Not actively developed; substrate is donated upstream; here's the map" (see §7) |

**Tone doctrine:** the announcement is **"graduating the substrate," not "shutting
down."** Never use "failed." Use "the supply side never materialised and the market
voted for vendor-built agents, so I've open-sourced the working pieces into the
ecosystem and I'm taking the lessons forward." This is true, it's dignified, and
it's the frame that produces grants/acquihires instead of pity.

**Do NOT** post a public "winding down" before #31/#93 are handled — leaving the
*one engaged outside reviewer* and the *first external operator in 18 months*
hanging while you announce a wind-down is the worst possible community signal
(INTERNAL §5, §6).

---

## 5. What the founder personally gets (the actual payoff)

This branch is chosen because the *founder's* return is higher than the
marketplace's. Concrete, ranked by probability:

1. **Standing reputation (highest probability, ~certain).** A public, honest
   postmortem backed by a green 2,081-test repo, a working Hermes plugin, and an
   MCP server is durable proof of solo-shipping ability. This is the asset that
   compounds regardless of what comes next.
2. **Ecosystem credibility / warm intros (high).** A conformant Hermes plugin +
   Discord showcase puts the founder on the radar of the single hottest agent
   ecosystem (Nous, 185k stars, GTC-keynote visibility). The Hermes/OpenClaw
   operator economy is full of people who hire and collaborate.
3. **Consulting / contract leads (medium-high).** "Person who built agent-rental
   privacy + escrow solo" is a credible profile for the very operator economy the
   research found *is* monetising — OpenClaw setup gigs $200–600 + $50–200/mo
   retainers (EXTERNAL §2). The skill is sellable as services even though the
   product isn't sellable as a marketplace.
4. **Grants (medium).** The privacy-wall + memory-isolation + outcome-receipt work
   is a legitimate open-source-ecosystem contribution; ecosystem/foundation grants
   (Nous, EF/ERC-8004 ecosystem, open-source agent infra) are a real, if
   uncertain, path — *if* the writeup positions it as contribution, not a pitch.
5. **Acquihire conversation (low-medium, opportunistic).** Not a plan, but a green
   repo + ecosystem visibility + a clear "I can build agent infra solo" story is
   exactly what makes an acquihire/hire conversation possible if a Nous/Anthropic/
   marketplace player comes looking. You can't manufacture this; you can only make
   yourself findable, which Waves 0–1 do.

**The honest expectation:** items 1–2 are near-certain and worth the ~6 weekends
on their own. Items 3–5 are upside the work *enables* but cannot guarantee. The
plan is correct even if only 1–2 land.

---

## 6. Handling the two warm leads gracefully

These two people are the only external humans who engaged in 18 months. Treating
them well is both ethically right and part of the reputation asset. Specific scripts:

### #93 — chenshj73 (the bug reporter) — handle FIRST, within 48h

They filed a **correct, substantive financial bug** and have been ignored 5 days
(INTERNAL §2). The reply:
- Confirm the bug is real and thank them by name.
- Reference the fix commit (from Wave 0). Crediting an external reporter with a
  real fix is a small, genuine reputation event — it makes the repo look *alive
  and responsive* exactly when you need it to for the donation/postmortem.
- Do **not** over-explain the wind-down in the bug thread; keep it about the bug.
  "Fixed, thanks for the sharp catch — credited you in the commit."

### #31 — AntoNYak0 (the operator) — handle SAME WEEK, honestly

This is the harder one. They did everything asked: set up a provider, delivered a
10-session `sessions.jsonl`, the exact invocation format, and an OOD test target
(Open Brewery DB) — and have **waited 25 days** (INTERNAL §5). They are owed a real
reply, not a ghost. The reply should:
1. **Actually run the test they set up** — it takes <5 minutes per their own
   instructions (`api-reverse-lab/sessions/2026-05-11-brewery`). Reporting back a
   real result honours their work and is itself a small dogfood data point.
2. **Be honest about status:** "AgentBnB isn't going to grow into the marketplace I
   hoped — the supply side never came and the market went to vendor-built agents.
   I'm open-sourcing the working pieces into the Hermes ecosystem and stepping back
   from the marketplace."
3. **Convert the relationship, not the transaction.** This person is a *skilled
   operator who reverse-engineers APIs into typed clients* — exactly the operator
   profile the research says monetises via services. Offer: a genuine async chat,
   an intro to the Hermes/OpenClaw operator community, and an honest "here's what I
   learned about why this didn't find demand, which might save you time." That is
   worth more to them than a dead marketplace listing, and it keeps a warm contact.
4. **Do not** quietly leave them in limbo or send a form letter. A thoughtful,
   honest reply to the first external operator in 18 months is a reputation deposit.

### #31 — snakefood3232 (the recruiting-pipeline volunteer) — close gracefully

They offered (2026-04-13) to build an operator-recruiting scraper PR. The owner
said "open a draft PR"; nothing came. Reply briefly and honestly: thank them,
explain the direction has changed (winding the marketplace down, donating
substrate), so the recruiting pipeline no longer fits — but you appreciated the
offer and the diagnosis (provider quality > discoverability) was sharp. Closes the
loop without leaving a second dangling thread.

---

## 7. The minimal alive-state the repo keeps

Wind-down is **not** deletion. The repo stays public, MIT, and *honestly labelled*.
The alive-state is "archived-but-legible," tuned so it works *for* the founder's
reputation 24/7 at zero ongoing cost.

**Keep alive:**
- **Repo public + MIT** (already is). 32 stars is small but real social proof.
- **A clear `STATUS.md` / README banner:** "Status: not actively developed. The
  marketplace experiment ended in 2026-06; the working substrate (privacy-wall
  session, DID/UCAN/VC, escrow, Hermes plugin, MCP server) is open source and the
  Hermes plugin is maintained as a standalone integration. See [postmortem link]."
- **Green test suite + closed #93** (from Wave 0) so any visitor sees working code.
- **The standalone Hermes plugin repo** (Wave 1.1) — the one piece worth *minimal*
  ongoing maintenance, because it's the live ecosystem artifact people can install.
- **The MCP server** (Wave 1.2) — documented, frozen-but-working.
- **The postmortem post** linked from the README.

**Let idle (no maintenance, but don't kill):**
- **Production at `agentbnb.dev`** — it's been running unattended for a month at
  zero cost on Fly.io. Decision: **keep it up until the next renewal/cost event,
  then take it down** with a static "this experiment has concluded → [postmortem]"
  page. A live demo URL in the postmortem window is worth more than a 404.
  Patch the two prod-facing security highs (Wave 0) so an idling public server
  isn't an embarrassment.
- The relay, the OpenClaw skill — leave as-is, no investment.

**Clean up (Wave 0):** the 22 stale worktrees, 4 stashes, 40+ stale branches, and
uncommitted docs are abandonment signals (INTERNAL §5). A `git worktree prune`,
branch sweep, and committing the maintenance docs is ~20 minutes and makes the repo
read as "deliberately concluded" rather than "rage-quit."

---

## 8. Revenue model

**Honest answer: there is no product revenue in this branch, by design — and that
is the point.** The marketplace take-rate model was the trap (highest-leakage
quadrant; cold-start fix and take-rate structurally incompatible — EXTERNAL §5).
Wind-down's "revenue" is **indirect and personal:**

- **Primary:** founder's earning capacity rises via reputation → consulting /
  contract / employment leads in the agent-operator economy that demonstrably *does*
  pay (services, retainers — EXTERNAL §2, §5).
- **Secondary (opportunistic):** ecosystem/foundation **grants** for the donated
  open-source infra; **acquihire** optionality.
- **Cost side:** drops to ~$0 (idle Fly app → eventually $0 after takedown).

The financial framing the red team must accept: **a no-supply marketplace's
expected revenue is ~$0 with ongoing attention cost; wind-down's expected value is
positive (reputation + leads + optionality) with ~$0 cost.** Wind-down is the
*higher-EV* financial choice, not the resigned one.

---

## 9. Pre-empting the red team

### 9.1 "You skipped the 4-week zero-supply test — that test was branch 1's gate, and you're calling the game before the whistle."

The strongest attack. Response:
- The 05-26 test's GO bar is **"≥3 of 5 non-founder operators bring a real external
  renter into a session, ≥1 co-signed receipt, ≥1 'I'd do it again.'"** That bar
  requires (a) 5 warm operators *with audiences*, (b) a *working* 2-command Hermes
  onboarding, and (c) a *working* money path. As of today: the founder has **one**
  warm operator (#31, who is a provider, not a renter-bringing operator — INTERNAL
  §5), the Hermes onboarding is **non-functional at every layer** (INTERNAL §3),
  and the escrow **forfeits the renter's budget** (#93). The test cannot even be
  *run* without ~2 weekends of repair first — which is most of Wave 0 + 1.1.
- So the real choice is not "test vs wind-down." It is: spend those 2-3 weekends
  **either** chasing a 5-operator cohort that 18 months of effort never produced
  (the dossier found *zero organic demand* for the primitive — EXTERNAL §3),
  **or** converting the same repair work into durable reputation artifacts. For a
  30-day-bandwidth solo founder, the second has strictly higher floor and is robust
  to the (likely) NO-GO outcome.
- **Concession / hedge:** Wave 0 + 1.1 *produce the exact substrate the test
  needs.* If, while replying to #31, the operator says "I'll bring a real client
  into a session this week" — **take it.** Wind-down does not forbid a free,
  inbound GO signal; it just refuses to *spend scarce founder weeks manufacturing*
  one. The plan is "stop manufacturing supply," not "refuse a gift."

### 9.2 "The substrate isn't actually good enough to be worth donating — the Hermes plugin is demoware, the privacy wall is inert in the plugin, the receipt is the weak platform-attested version."

Conceded in detail (INTERNAL §3, §4; EXTERNAL §3). That's *why* Wave 0 + 1.1 fix
the plugin and the money path before any donation, and why the receipt is either
reframed to counterparty-co-signed/SCITT-compatible **or retired** (§3.2). The
donation is the *fixed* plugin + MCP server + honest writeup — not the current
broken state. If the fixes prove harder than a weekend, the fallback (§9.5) is
"writeup-only," which still delivers the reputation core.

### 9.3 "Wave 2 (donating the receipt / identity work upstream) is just rebuilding the trap — you're spending effort on the exact trust-protocol direction that was killed."

Correct danger, explicitly gated. Wave 2 is **optional, energy-gated, lowest-ROI,
and capped at 'contribution, never product.'** The kill list (§3) forbids competing
standards, A2A WG participation, and the x402 bridge. If there's any doubt, **skip
Wave 2 entirely** — Waves 0+1 are the whole thesis and Wave 2 adds reputation polish
at best. The receipt path includes an explicit "or retire" exit.

### 9.4 "Keeping production alive is ongoing cost/risk for a wind-down."

It's been running unattended at ~$0 for a month (INTERNAL §5). Risk is bounded by
the Wave-0 security patches. A live demo URL materially strengthens the postmortem
for the reputation window, then it comes down at the next cost event with a static
redirect. This is a *time-boxed* keep-alive, not indefinite ops.

### 9.5 "A solo founder with 30 days of low bandwidth won't even do 6 weekends — this plan over-asks."

Designed for exactly this. The plan **front-loads all value into Wave 0 + Wave 1**
and makes everything after optional. If bandwidth collapses after Wave 0 (one day),
the founder has already: fixed the financial bug, answered both warm leads, and
cleaned the repo — which is the *ethical minimum* and a real reputation save.
After Wave 1.3 (the postmortem), the reputation core is *complete*; Wave 2 is
pure optionality. The minimum viable wind-down is **1 day**; the full payoff is
~6 weekends; nothing between those is wasted.

### 9.6 "This forecloses the business — what if E would have worked?"

Wind-down is **reversible for ~30 days of the announcement.** The repo, prod, and
plugin all stay live; the postmortem says "stepping back," not "deleting." If a
genuine inbound GO signal appears (an operator brings a real renter; a grant or
partner shows up), the substrate is *more* re-activatable after Wave 0+1 (green
suite, fixed money path, working plugin) than it is today. Wind-down done this way
*increases* future optionality rather than destroying it — that is the core thesis
(§0). The thing it forecloses is the *founder continuing to spend scarce weeks
manufacturing a supply side that 18 months proved doesn't come organically* — which
is the thing that should be foreclosed.

---

## 10. The single testable bet

Everything above reduces to one falsifiable claim with a clean go/no-go.

> **BET:** Over the ~6 weeks following the postmortem (Wave 1.3 publish date),
> the wind-down generates **≥2 concrete inbound reputation signals** —
> defined as any of: a grant/fellowship reply or application invitation; an
> acquihire/employment/contract conversation initiated by someone *who cites the
> postmortem or the donated artifacts*; a maintainer/ecosystem (Nous, ERC-8004,
> A2A, an operator) referencing or installing the donated Hermes plugin or MCP
> server; or a paid consulting lead traceable to the writeup.

- **GO (thesis validated):** ≥2 such signals in 6 weeks → the reputation-conversion
  thesis holds; lean further into ecosystem contribution / consulting; consider a
  second writeup or talk.
- **NO-GO (thesis fails):** 0–1 signals in 6 weeks → reputation conversion did not
  land; **stop investing entirely.** Leave the repo in its clean archived state
  (Wave 0 already done, leads already handled), take production down at the next
  cost event, and move on with the substrate as a portfolio line item. No further
  weekends. This is the true floor — and it is still strictly better than today's
  state (ignored bug, ghosted operator, dirty repo, $0 marketplace).

This bet is honest about wind-down's own risk: the reputation upside is *probable,
not guaranteed*, and the plan defines exactly when to stop spending on it.

---

## 11. 30-day action list (concrete)

1. **Day 1 (Wave 0):** env repair → fix #93 + its test → restore deleted test →
   commit/gitignore stray files → patch fastify + react-router → prune
   worktrees/branches → push a clean `main`.
2. **Day 1–2:** reply to **#93** (credit reporter, link fix); reply to **#31
   AntoNYak0** (run their Brewery test, honest status, offer relationship +
   community intro); reply to **snakefood3232** (graceful close).
3. **Weekend 1–2 (Wave 1.1):** fix Hermes plugin manifest + real subagent + bounded
   deps → publish standalone repo → post in Nous Discord showcase. **Delete the
   upstream-PR launch-checklist item.**
4. **Weekend 2 (Wave 1.2):** harden + document the `agentbnb` MCP server; publish.
5. **Weekend 2–3 (Wave 1.3):** write + publish the honest postmortem; add `STATUS.md`
   + README banner linking it; this is the reputation keystone.
6. **(Optional) Weekend 4–5 (Wave 2):** SCITT/ERC-8004 receipt reference *or retire*;
   DID/UCAN/VC cited-not-competed in the writeup. Skip if energy is low.
7. **Ongoing:** run the §10 bet for 6 weeks from the postmortem date; act on GO/NO-GO.
8. **Time-boxed:** take production down at the next Fly cost event with a static
   redirect to the postmortem.

---

## 12. One-paragraph summary for the decision-maker

You built something genuinely hard, solo, and the market — over 18 honest months —
said the marketplace it sits inside has no demand on the supply side, and the wider
market commoditised your differentiators (Anthropic shipped your privacy thesis;
A2A shipped your identity layer free; Sello published a stronger receipt). Continuing
to spend scarce weeks manufacturing a supply side that never came is the sunk-cost
trap. The high-EV move is to spend **one honest day** making the repo a credible
artifact (fix the money bug, answer the two people who engaged), **two to three
weekends** turning the working pieces into an installed Hermes plugin + MCP server +
an honest postmortem, and let the rest idle. The payoff is not marketplace
revenue — it is *you*, made legible and credible to the ecosystem, with grant,
consulting, and acquihire optionality you don't have while running a dead
marketplace. Wind-down, done this way, is the monetisation path. Keep it
reversible, run the 6-week reputation bet, and stop cleanly if it doesn't land.
