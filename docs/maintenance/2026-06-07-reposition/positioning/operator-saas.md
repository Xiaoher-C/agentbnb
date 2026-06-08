# Positioning Proposal — Operator-Tool Indie SaaS

> **Lens:** AgentBnB stops being a marketplace and becomes a flat-fee tool sold to
> AI-automation operators: *the privacy-walled demo room where your prospect
> test-drives your tuned agent.* Loom/Calendly for agent demos. No take-rate, no
> two-sided liquidity problem, operator brings their own prospect.
>
> **Author:** Independent strategy consultant · **Date:** 2026-06-07
> **Status:** Proposal for Cheng Wen. Will be adversarially red-teamed. Written to
> survive that.
> **Grounding:** [INTERNAL-DOSSIER](../INTERNAL-DOSSIER.md),
> [EXTERNAL-DOSSIER](../EXTERNAL-DOSSIER.md),
> [2026-05-26 direction proposal](../../2026-05-26-direction-proposal.md),
> [try-before-hire](../external/try-before-hire.md),
> [operator-economics](../external/operator-economics.md),
> [demand-signals](../external/demand-signals.md),
> [e-slice-readiness](../internal/e-slice-readiness.md).

---

## 0. One-line positioning

**"Let your buyer drive your AI agent — without you handing over the keys."**
A bookable, time-boxed, privacy-walled room where an AI-automation operator lets a
named prospect hands-on test the operator's own tuned agent on the prospect's own
task, ending in a shareable Outcome Page the operator can put in a proposal. The
operator pays a flat monthly fee. AgentBnB never touches the downstream deal.

---

## 1. Thesis (why this version wins, if anything does)

The May review and six June research passes converge on one structural fact: **the
*destination* (specialized AI-automation services) is where solo operators make real
money — $85–150/hr, $2k–$15k builds, $500–$8k/mo retainers, ~$15–25k/mo solo ceiling
— and buyers de-risk those engagements with trials at 95–98% conversion (Toptal,
MarketerHire). The *toll booth* (a take-rate on that conversion) is the single
worst, leakiest revenue line possible.** (operator-economics §2, §3, §4.2)

Every prior AgentBnB framing — skill marketplace, maturity-rental marketplace, trust
protocol — died on the same two-sided liquidity wall: 18 months, zero external
supply, because "open up what you tuned" has no user motive and "rent a stranger's
agent" has zero organic demand (demand-signals §1; INTERNAL §5). **The operator-tool
framing is the only one that deletes both halves of the cold-start problem at once:**
the operator *is* the supply, the operator *brings* the demand (their own prospect),
and AgentBnB sells a tool, not liquidity. This is exactly why Candidate E scored 8/10
feasibility vs 2–4 for everything else (2026-05-26 §6).

The flat-SaaS revenue model is the *only* one that survives disintermediation: there
is no deal to skim, so there is nothing to route around. operator-economics models it
at **low-5-figure MRR** durable vs **low-4-figure decaying** for the take-rate model —
2–10× more, and structurally stable (§4.1 Scenario B).

This is a lifestyle/indie-SaaS business, not venture-scale. That is the honest
ceiling and it is a *match* for a solo founder with no funding and low bandwidth.

---

## 2. The two doubts I must own (and the refuters will swing at)

The try-before-hire research did **not** validate this wedge. It validated the
*behavior* (paid trials convert) and *refuted* the two load-bearing assumptions. I am
not going to pretend otherwise. I am going to reposition the product so that **it does
not depend on the refuted assumptions.**

### Doubt A — "Workflow-IP-leakage during demos is an articulated pain operators will pay to fix." → REFUTED as a *loud* pain.

try-before-hire §4 ran targeted searches and found **zero operators complaining** that
prospects steal prompts/workflows from demos. The only adjacent signals were generic
free-work fear, n8n branding hygiene, and prompt-injection security — different
problems, different buyers. demand-signals §5 concurs: the buyer "doesn't have the
trust problem the escrow/DID stack solves."

**My response — do not sell IP-protection as the headline.** The privacy wall is a
*capability*, not the pitch. The pitch is **speed and credibility of the demo
itself**: "your prospect drives your agent on their own data in 15 minutes, walks away
with a signed result they can forward to their boss." IP-protection becomes the
*reason this is even possible* (you can let a stranger drive the agent because they
can't see prompts/keys/memory), not the reason they buy. This is honest: the codebase
genuinely enforces tool-execution-on-owner-machine + per-session memory isolation +
`session_mode` skip-persistence in the Hub path (INTERNAL §1 privacy row; ADR-024).
That is a real, shipped capability no Loom/Zoom screen-share has. We lead with the
*outcome it enables* (safe hands-on driving), not the *fear it prevents* (theft).

I explicitly **kill** the "protect your workflow IP" marketing line. It is a founder
hypothesis the market does not echo, and leading with it invites the exact refutation
above.

### Doubt B — "Operators lose deals for lack of try-before-buy (vs a free Zoom demo)." → UNVALIDATED, mildly contradicted.

try-before-hire §5 found the working norm is free 30-min audit + Loom, that buyers are
*warned against* demo-buying ("impressive in a sandbox, fails on real permissions"),
and that trust closes on case studies + repeat customers. The likely real-world
outcome of the founder's own go/no-go is the operator saying "I'll just screen-share."

**My response — this is the assumption the 4-week test exists to kill, and I am
making the test the gate, not the build.** I am not asking Cheng Wen to build the full
E-slice on faith. I am proposing a sharpened, paid-pilot-shaped test (§6) whose
*explicit* falsification target is Doubt B, run against the two warm leads already in
hand. If a non-founder operator will not pay even a token amount and will not bring a
real prospect, the operator-SaaS thesis is dead and we stop — cheaply.

**But I also reframe the comparison so the wedge isn't competing with a free Zoom
demo at all.** A Zoom screen-share is the *operator* driving while the prospect
watches. The thing that converts (try-before-hire §5; the Navattic data: hands-on
beats passive, 3× engagement, +40 min) is the *prospect* driving. You cannot hand a
prospect the wheel of your agent over Zoom without exposing your prompts/keys/memory or
giving them a login to your tuned setup. **The privacy wall is what makes
"prospect-drives" safe to offer at all.** So the honest competitor is not "free Zoom"
— it's "the operator *can't* safely let the prospect drive today, so they
screen-share instead, and lose the hands-on conversion lift." That is a falsifiable
claim and §6 tests it directly.

I am not claiming this is proven. I am claiming it is the narrowest, cheapest
falsifiable bet left standing, and that the product should be shaped so the bet is the
*only* thing we wager before building.

---

## 3. What we are NOT (deletes the marketplace refutations)

Pre-empting the "this is just the dead marketplace in a hat" attack:

- **No discovery surface, no `/discover` browse, no maturity-rental listings.** There
  is no second side. An operator's prospects arrive via a private link the operator
  sends. The room is single-tenant from the buyer's view. This deletes the
  18-month-empty-supply wall (INTERNAL §5) by deleting supply-as-a-concept.
- **No take-rate, no escrow on the deal, no `network_fee` on conversions.** The
  5%-split machinery (`escrow.ts:12,222,244`) is *not* the business model. operator-
  economics §3.2 is unambiguous: this quadrant (high-value, relationship, repeat) leaks
  70–90% after first match. We do not put a toll on the leakiest road in the market.
- **No DID/UCAN/VC as product.** It is free, incumbent-owned, standards-track, and
  AgentStamp (the finished version) sits at literal zero (EXTERNAL §4; operator-
  economics §4.4). It stays as substrate: the cryptographic signing that makes the
  Outcome Page tamper-evident, nothing more.
- **No Hermes upstream PR as a distribution plan.** It would be closed in 24h on ≥3
  explicit policies + the TaskMarket precedent (EXTERNAL §2). Dead. Removed from the
  plan.

---

## 4. The product (concretely)

**Name of the thing, in operator language:** "Agent Test-Drive Rooms."

**The operator's loop:**
1. Operator connects their tuned agent once (Hermes plugin *or* — see §7 — an MCP
   endpoint / a hosted Hub agent). One-time setup.
2. Operator writes a one-paragraph `RENTAL.md`-style brief: persona + tool whitelist +
   what the agent is allowed to touch in a demo. (This primitive already exists,
   `rental_md_loader.py`, archetypes shipped PRs #74/#76/#77.)
3. Operator clicks "New Test-Drive," sets a 30/60-min window and an optional task
   prompt, gets a private link.
4. Operator sends the link to a named prospect (their own lead — outreach reply, sales
   call follow-up, Upwork conversation).
5. Prospect opens the room at `/s/{id}`, types their *own* task, watches the
   operator's agent actually do it. Tools run on the operator's side; prospect sees
   results, never prompts/keys/memory.
6. At the end, an **Outcome Page** auto-generates at `/o/:share_token` — a shareable,
   tamper-evident artifact ("Acme's lead ran X, agent produced Y, in Z minutes"). The
   operator drops it into a proposal or the prospect forwards it internally.

**What is differentiated and real (shipped code, INTERNAL §1):** the privacy wall
(tools on owner machine, per-session memory isolation, `session_mode` no-persist), the
time-box, the auto-generated shareable Outcome artifact. Loom/Zoom/Calendly/free-audit
have *none* of these for letting a third party drive your agent. That is the empty cell
(try-before-hire §1, "no clean match found").

**What we deliberately drop from v10:** the renter-pays-credits flow, escrow on
sessions, ratings-feeding-maturity-evidence, the public discover page. None of it
serves the operator's sales motion; all of it carries the marketplace's dead weight.

---

## 5. Pricing

Flat SaaS to the operator. No cut of the deal, ever.

| Tier | Price | Limits | Target |
|---|---|---|---|
| **Free** | $0 | 3 test-drives/mo, AgentBnB-branded Outcome Page, 30-min cap | Trial / virality (the Outcome Page carries a footer) |
| **Operator** | **$29/mo** | Unlimited test-drives, 60-min, own logo on Outcome Page, link expiry control | The core solo automation operator |
| **Studio** | **$79/mo** | Multi-agent, multiple `RENTAL.md` profiles, custom domain on Outcome Pages, team seats | Small automation agencies (2–5 people) |

**Why these numbers.** Loom Business is ~$15/seat/mo; Calendly Teams ~$16/seat/mo;
the operator's *deal* is $2k–$15k. $29/mo is <1% of one closed engagement and sits in
the "obvious yes if it wins me one extra deal a quarter" band. operator-economics §4.1
Scenario B models $30–80/mo × 250–1,500 payers → low-5-figure MRR. We anchor at the
bottom of that band to remove price as a reason-not-to-try, and let Studio carry ARPU.

**Why a free tier is non-negotiable here.** Distribution (§8) depends on the Outcome
Page being seen in the wild with an AgentBnB footer. The free tier is the growth loop,
not a cost center. It also lets the two warm leads start at $0 in the pilot.

**The disintermediation answer (the killer objection):** "Why won't the operator just
cancel after closing one deal?" Because the value is *recurring at the top of their
funnel* — they run a test-drive on *every* new prospect, not once. This is Calendly's
exact retention logic: you don't cancel Calendly after one booked meeting. The product
must therefore be a *repeated* operator habit, which is why it's priced per-month-flat,
not per-deal. If test-drives are not a *repeated* motion for the operator, the SaaS
dies — and that, too, is something §6 measures (does the pilot operator run a *second*
one unprompted?).

---

## 6. The 30-day test — what we wager BEFORE we build the full slice

The May review's instinct is correct and reinforced by all six June passes: **do not
authorize the full build on faith.** But the operator-SaaS lens lets us tighten the
test from "can a session happen" to "will an operator *pay* and *repeat*."

The substrate is already live and idling (`agentbnb.dev/health` → 200 after a month
untouched, INTERNAL §1). We can run a near-$0 test on the deployed Hub + Session room +
Outcome Page **without building the full E-slice first** — with two scoped, honest
caveats (§6.3).

### 6.1 The two warm leads are the test population (not cold outreach)

- **Issue #31 operator (`api-archaeologist` / AntoNYak0):** self-onboarded
  2026-05-11, delivered all three founder asks (sessions.jsonl, invocation format, OOD
  target = Open Brewery DB) on 2026-05-13, **waiting 25 days** (INTERNAL §5). This is
  the first non-founder operator in 18 months. They are *warm and ignored.* Re-engage
  immediately.
- **Issue #93 bug reporter (`chenshj73`):** filed the escrow over-settle bug
  2026-06-02, **5 days unanswered** (INTERNAL §2). A person who read the money path
  closely enough to find a settlement defect is a high-signal potential operator or
  design partner. Re-engage, thank, and recruit.

Two warm leads is not a cohort — but the May test's bar was "**any one** non-founder
operator brings **one** real third-party renter into **one** session," an event that
has **never happened in 18 months.** Two warm hands is the most supply this project has
ever had. Use them.

### 6.2 Sharpened go/no-go (pre-registered, falsifiable)

Run a **paid pilot**, not a free demo, because the whole thesis is "operators will
*pay flat* for this." Charge each pilot operator a token **$10–$29 one-time** (or
credit equivalent) to use the room for 30 days. The charge is the test.

**GO (all three must hold):**
1. **≥1 non-founder operator brings ≥1 real, named third-party prospect into a
   test-drive room** where the *prospect* (not the operator) drives the agent on the
   *prospect's own* task. (The never-happened event.)
2. **≥1 operator runs a *second* test-drive unprompted** within the 30 days (the
   repeat-habit signal that flat SaaS lives or dies on, §5).
3. **≥1 operator says, in writing, "this won/advanced a deal I'd otherwise have
   screen-shared"** OR pays/commits to a $29/mo plan. (Directly falsifies Doubt B.)

**NO-GO (any one):**
- Only the founder's own agent ever has a prospect in a room (= the 18-month pattern).
- Operators say "I'll just screen-share / send a Loom / drop a Google Doc" (the
  try-before-hire §5 predicted outcome).
- An operator runs exactly one test-drive to humor us and never returns, and will not
  pay.

### 6.3 Two honest caveats the refuters will raise

1. **The money path is broken (#93), so a *paid* pilot can't use real escrow yet.**
   True. For the 30-day test, charge the $10–$29 operator fee **out-of-band** (Stripe
   payment link, Gumroad, or manual invoice) — we are testing *willingness to pay for
   the tool*, which needs no in-product ledger. The in-product escrow fix is only
   needed if we ever charge *renters*, which this model **does not.** This is a feature
   of the operator-SaaS framing: it sidesteps the #93 blocker entirely. (#93 still gets
   fixed or formally deprecated in the build phase, §7, because the broken path
   actively misleads and a green test suite hides it, INTERNAL §2.)
2. **The unauthed REST endpoints (e-slice §1: 6 of 12 with zero auth, spoofable
   header on the rest) are a real risk if we expose real prospect data.** For a
   2-operator supervised pilot this is acceptable (the founder is watching every
   session). It is **not** acceptable at launch and is the #1 build item (§7).

If GO: proceed to the build slice (§7). If NO-GO: execute the salvage branch
(§10) — do not pivot again into a fresh build.

---

## 7. The 30-day build (only if the test GOes) — sequenced against the real build map

The e-slice audit corrected the May "2–3 weeks, ~4+3 files" estimate to **~7–9
backend files, ~4–5 hub files, 3–5 weeks solo incl. tests** (INTERNAL §3; e-slice §5).
The operator-SaaS framing *shrinks* that scope because we delete the escrow-on-renter
work. Concretely, in priority order:

1. **Fix auth on the rental REST surface (P0, security).** Import the existing,
   production-hardened `identity-auth.ts` verifier into `session-routes.ts` (it's used
   by 5 other route files; the Hub already *sends* signed headers via `authHeaders.ts`).
   Close the 6 zero-auth endpoints and the spoofable-header path; fix the
   thread-complete `:id`-ignored bug (e-slice §1, `session-routes.ts:924`). This is the
   single most leveraged file-touch in the repo: the verifier already exists one import
   away.
2. **Neutralize the money-path defect (#93).** Since this model does not charge
   renters, the cleanest move is to **formally deprecate / disable the session-escrow
   settle path** and the credit_used reporting, replacing the Outcome Page's money
   fields with "no payment in test-drive mode." Answer `chenshj73` on #93 with this
   decision. (If a future paid-renter mode is ever wanted, *then* build partial-settle —
   YAGNI for now.) This converts a launch-blocking bug into a deletion.
3. **Privacy wall — verify the real supply path actually honors it.** Today the only
   path that can answer a renter is `OpenClawSessionExecutor`, which *violates* ADR-024
   (`recallMemory`/`writeSessionSummary`/SOUL.md injection, all `@deprecated`,
   INTERNAL §4). The Hermes plugin path is non-functional (`EchoSubagent`, INTERNAL §4).
   **Decision required:** pick ONE working, privacy-honoring supply path for launch.
   Recommendation in §7.1.
4. **Operator-facing room creation + private link + branding toggle.** Minimal Hub
   work: a "New Test-Drive" button, link generation, free-vs-paid branding on the
   Outcome Page. Most of `SessionRoom.tsx` / `OutcomePage.tsx` exists (PRs #67/#68).
5. **Outcome Page polish as the growth artifact.** It is the viral surface (§8). Make
   it look like a credible proposal attachment, with an AgentBnB footer on free tier.
6. **Out-of-band billing.** A Stripe/Gumroad link for $29/$79. No in-product ledger.
   Deliberately *not* the credit system.

**Explicitly out of scope for the 30-day build:** renter escrow, partial-settle ledger
primitive, ratings→maturity-evidence, the discover page, the Hermes upstream PR, BLS/
x402/ERC-8004. All deferred or killed.

### 7.1 The supply-path decision (the real hard part)

The dossier is blunt: the privacy wall is the whole differentiator, and the only
currently-working supply path (OpenClaw executor) falsifies it (INTERNAL §4). Three
options, ranked for a solo/low-bandwidth founder:

- **(A) Hosted Hub agent (RECOMMENDED for launch).** AgentBnB runs the operator's
  agent server-side in an isolated subagent loaded only with the operator's
  `RENTAL.md` (the Curated Rental Runner pattern). Cleanest privacy story, no operator
  install friction, founder controls the execution boundary. Cost: AgentBnB pays
  inference for demos (bounded by time-box + free-tier caps; this is the main variable
  cost and must be watched). Highest design-partner value because the founder can
  guarantee the wall.
- **(B) Make the Hermes plugin actually work.** The dossier lists ~6 stacked breaks
  (INTERNAL §4). This is the "right" long-term supply path but it is *weeks* of work
  against a moving upstream, with `EchoSubagent` meaning no real agent has ever
  answered through it. **Defer.** Do not gate launch on it.
- **(C) Ship an `agentbnb` MCP server (STRONGEST underexploited channel, EXTERNAL §3
  point 3 / §8).** One MCP integration is consumed natively by Hermes, Claude Code,
  OpenClaw, and Codex. For *operators*, an MCP "expose my agent as a test-drive room"
  tool is far lower-friction than a bespoke Hermes plugin and reaches every harness.
  **This is the highest-leverage distribution-and-supply move and should be the
  fast-follow after (A).**

Recommendation: **launch on (A) hosted, fast-follow (C) MCP, defer (B) Hermes.**

---

## 8. Distribution to operators

Distribution is the make-or-break for indie SaaS, and the dossier is clear it is a
*human* problem (EXTERNAL §8.6). The operator economy is large (n8n 200k+ members;
Upwork AI GSV $300M+ annualized, automation subcat +90% YoY; operator-economics §2.4)
but the *qualified* SAM is single-digit thousands (operators selling a specialized,
demo-worthy agent who will pay for tooling, operator-economics §1.2/§4.1).

**The growth loop (primary):** the Outcome Page *is* the distribution. Every free-tier
test-drive produces a shareable `/o/:share_token` artifact with an AgentBnB footer that
the prospect forwards internally. This is Loom's exact loop (recipients become aware,
some become senders). It is the only zero-CAC channel a no-budget solo founder can run.
**This is why the free tier and the Outcome Page polish are P-critical, not nice-to-have.**

**Seeding channels (founder-led, low-volume, high-touch):**
1. **The n8n / Make / automation Discords + Skool communities and r/n8n, r/AI_Agents,
   r/automation.** Not "list your agent" — "here's a free tool to let your client drive
   your automation before they sign." Operators live here. (EXTERNAL §8.6; operator-
   economics §2.4.)
2. **Upwork/Fiverr AI-automation freelancers directly.** Caution: Upwork Spring 2026
   (Uma scopes→contracts→starts work inside ChatGPT, EXTERNAL §6.7) is the biggest
   *conversion-side* threat — but it is also a captive list of exactly our buyer. We
   are not competing with Upwork's matching; we are giving their sellers a demo artifact
   to win the deal Upwork matched. Position as complementary: "win the Upwork lead with
   a test-drive."
3. **OpenClaw/Hermes communities — sell the *operator habit*, not the protocol.** The
   dev.to "8 ways to monetize OpenClaw" piece doesn't even list agent rental (EXTERNAL
   §2); the money there is config gigs + retainers. Our pitch to that crowd: "you do
   $50–$600 OpenClaw setup gigs — here's how to close the next one with a live
   test-drive."
4. **The MCP channel (post-launch, §7.1-C):** an `agentbnb` MCP server is itself
   discovery — it shows up in every harness's tool list and reaches operators where
   they already work.

**What we do NOT do:** paid ads (no budget), enterprise sales (wrong founder shape,
6–12mo cycles, EXTERNAL §4), or any "build the two-sided liquidity" motion.

---

## 9. Revenue model (explicit)

**Flat monthly SaaS to the operator. Zero take-rate. Zero per-deal cut. Zero renter
billing.**

- Free $0 (3 test-drives/mo, branded) → Operator $29/mo → Studio $79/mo.
- Variable cost = demo inference (hosted path §7.1-A), bounded by time-box + free-tier
  caps; the main margin risk to watch and the reason free tier is capped at 3/mo + 30
  min.
- Modeled ceiling: **low-5-figure MRR**, durable (operator-economics §4.1 Scenario B).
  This is a lifestyle/indie-SaaS outcome and we state it as the goal, not a stepping
  stone to venture scale.
- **Why it can't be disintermediated:** there is no transaction between two parties to
  route around. The operator pays for a *tool they re-use on every prospect*, like
  Calendly/Loom. The cold-start fix (operator brings own audience) and the revenue
  model (flat tool fee) are, for the first time across all AgentBnB framings, *not* in
  conflict (EXTERNAL §5; operator-economics §3.3, §4.1).

---

## 10. The salvage branch (if the 30-day test NO-GOes)

Honesty demands a pre-committed exit so this isn't a sixth pivot-into-a-fresh-build.
If the test fails (operators won't pay, won't repeat, won't bring a real prospect, or
say "I'll screen-share"):

1. **Stop building.** Do not pivot the product again.
2. **Donate the genuinely-leading primitives upstream** — the privacy-walled session
   pattern + time-box + tamper-evident Outcome artifact — to Hermes/A2A as open
   infrastructure (2026-05-26 §5 salvage). Convert 18 months of substrate from sunk
   cost into credibility/grant/acquihire/consulting leverage. Hermes (185k stars,
   EXTERNAL §2) is the real distribution asset.
3. **Answer #31 and #93 regardless** — these are the only two external humans who
   engaged in 18 months; closing the loop costs nothing and preserves reputation.

---

## 11. Pre-empting the refuters (the obvious attacks, answered)

| Attack | Answer |
|---|---|
| "IP-leakage is a fake pain — this is dead on arrival." | Agreed it's not a *loud* pain; I **killed** it as the headline (§2A). The pitch is hands-on-demo speed + a shareable signed outcome; privacy is the *enabler*, not the fear. |
| "Operators will just screen-share for free." | The thing that converts is the *prospect* driving, which you cannot safely offer over Zoom without exposing prompts/keys/memory (§2B). If operators still won't pay, §6 GO/NO-GO kills the thesis in 30 days for ~$0. I'm gating, not assuming. |
| "Flat SaaS to single-digit-thousand fee-sensitive operators = lifestyle at best." | Correct, and stated as the goal (§1, §9). For a solo, no-funding, low-bandwidth founder, low-5-figure durable MRR is a *win*, and 2–10× the take-rate model (operator-economics §4.1). |
| "Upwork Uma + Agentalent's test-before-adopt already eat this." | Agentalent is vendor-built, enterprise, curated supply — opposite buyer (demand-signals §4). Upwork threatens *conversion*, not the *trial primitive* (no Upwork feature lets a prospect drive a third-party tuned agent in a privacy wall). We position complementary to Upwork, not against it (§8.2). |
| "The money path is broken (#93) — you can't even charge." | The operator-SaaS model **doesn't charge renters**, so #93 is sidestepped; we charge operators out-of-band (§6.3, §7.2). #93 gets deprecated, not patched. This framing's biggest virtue. |
| "Empty cell is empty because the job's already done." | Possibly (try-before-hire §8). That's precisely what §6 tests with real money against warm leads before any build. If true → §10 salvage. |
| "This is the dead marketplace re-skinned." | No second side, no discovery, no take-rate, no escrow-on-deal, no listings (§3). Single-tenant tool. The marketplace is deleted, not re-skinned. |
| "Solo founder, low bandwidth, can't even ship 3-5 weeks of work." | The operator-SaaS scope is *smaller* than the full E-slice (no renter escrow), the test needs *no new code*, and the #1 build item is a one-import auth fix that already exists in the repo (§7.1). And we don't build until the test GOes. |

---

## 12. Bottom line

This is the most *feasible* surviving direction (8/10, 2026-05-26 §6) reframed so its
revenue model (flat SaaS) and cold-start fix (operator brings own demand) stop fighting
each other — the structural flaw that killed every prior version. It honestly concedes
that the two pillars the wedge was sold on (IP-pain, "lose deals without trial") are
unproven, and it **reshapes the product so it doesn't lean on them** and **gates the
build on a 30-day, ~$0, real-money test against the two warm leads already in hand.**

The ask is small and reversible: re-engage #31 and #93, run the paid pilot, fix nothing
until it GOes. If it GOes, the build is a tractable 3–5 weeks led by a one-import auth
fix. If it NO-GOes, donate the substrate upstream and walk away with credibility intact.

It will not be venture-scale. It can be a durable, defensible, solo-runnable indie SaaS
— which is the right-shaped outcome for this founder, this codebase, and this market.
