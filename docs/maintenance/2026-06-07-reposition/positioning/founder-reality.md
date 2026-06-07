# Positioning Proposal — Founder-Reality Lens

> **Author:** Independent strategy consultant (founder-reality pragmatist lens)
> **Date:** 2026-06-07
> **For:** Cheng Wen Chen, solo founder, AgentBnB
> **Method:** Weights *revealed behavior* over *stated intent*. Every recommendation is
> sized to survive THIS founder's actual operating pattern, not an idealized one.
> Grounded in the four required documents; citations are to those documents and to
> `file:line` evidence they verified.

---

## 0. The positioning, in one line

**AgentBnB is a finished privacy-walled agent-session substrate looking for one paying use; the founder's job for the next 30 days is not to build, it is to send three replies and run one real session — and to decide, by evidence, whether this is a company or a portfolio asset.**

Positioning statement I am proposing the founder adopt internally:

> **"A privacy-walled room where you let a prospect drive your tuned agent on their real task, then hand them a shareable proof it worked — sold as a tool to the operator, never as a cut of their deal."**

But — and this is the founder-reality crux — **the positioning is not the bottleneck. The operating model is.** A correct positioning executed by a founder who freezes at his decision queue for 30 days produces exactly what the last 18 months produced: nothing. So this document spends most of its weight on the operating model and on what the founder must stop telling himself.

---

## 1. What the evidence about the *founder* actually says

I am not analyzing a product. I am analyzing a founder's revealed operating pattern, because that pattern — not the market, not the code — is what killed every prior version.

The ground truth (all verified, all in the dossiers):

1. **The code is not the problem.** 2,081/2,081 tests green after a one-command env repair; prod up after a month untouched; Hub builds clean (INTERNAL §1, §5). The substrate is real.
2. **The founder froze at a decision queue, not at a hard problem.** Last commit 2026-05-08; the only thing standing between "frozen" and "moving" is *answering three questions in a proposal he wrote himself* (strategy-consistency §2, §5).
3. **The first external operator in 18 months self-onboarded, delivered all three asks in 48 hours, and has now waited 25 days for a reply** (strategy-consistency §1.2 #8, §5). The thing 18 months of building never produced *arrived for free* and is dying of non-response.
4. **An external financial-bug report (#93) has sat 5 days unanswered** — and it is a *correct* report of a launch-blocking defect that the green test suite actively hides (INTERNAL §2).
5. **The founder did not even commit the strategy docs.** The 05-26 proposal and the 04-25 audit are untracked — one `git clean` from oblivion (strategy-consistency §4). The decision record this whole repositioning depends on exists only on one laptop.

This is a consistent signature: **bursts of high-quality AI-assisted building, followed by total collapse of ongoing operations the moment the work shifts from "build a thing" to "respond to a human / make a binary call."** The founder can vibe-code a privacy-walled session substrate with DID/UCAN/VC in a weekend. He cannot, on current evidence, send a two-line GitHub reply within three weeks.

**Any positioning that requires sustained outbound human contact — sales calls, operator recruiting, community management, support — will fail with certainty for this founder.** That is the single most important design constraint, and it is larger than any market signal in the external dossier.

---

## 2. What the founder should STOP telling himself

Bluntly, because the dossiers earned it:

- **STOP: "I'm in Phase 3 launch prep / it's in progress."** CLAUDE.md says this; reality is a 30-day freeze with all three gates `[ ]` (INTERNAL §1; strategy-consistency §1.2 #6). Saying "in progress" about a frozen project is how the freeze sustains itself. It is not in progress. It is parked.
- **STOP: "The next step is another build cycle."** Every pivot (skill marketplace → maturity rental → trust protocol temptation) was a *new build* used to *avoid the empty-supply reality* (05-26 proposal §5). The substrate is done. There is nothing left to build that changes the core question. More code is procrastination with a compiler.
- **STOP: "Supply is empty because I haven't marketed enough."** Supply is not empty anymore — it half-arrived inbound and you ignored it. The wound is now self-inflicted, not market-inflicted (strategy-consistency §5).
- **STOP: "The Hermes upstream PR is my distribution."** It would be closed in 24 hours on ≥3 explicit policies, with the TaskMarket PR #1581 precedent mapping 1:1 onto AgentBnB (EXTERNAL §2). "Contributed to nousresearch/hermes-agent" in CLAUDE.md is aspirational fiction — the PR was never sent (INTERNAL §1).
- **STOP: "This is a venture-scale two-sided marketplace."** Every economic data point caps it at lifestyle/indie-SaaS (EXTERNAL §5; operator-economics §4). A take-rate on the conversion sits in the single highest-leakage quadrant that exists (operator-economics §3.2). It is structurally not a marketplace; "a room is a feature, not a marketplace" (operator-economics §4.2).
- **STOP: "I'll do the ops part later when I have time / a co-founder."** You have had 18 months. The ops collapse is a stable trait, not a temporary capacity issue. Design around it, do not promise to fix it.

The honest reframe the founder needs to accept before reading further: **this is most likely a portfolio project that throws off credibility, not a company that throws off venture returns — and that is a perfectly good outcome if pursued deliberately.**

---

## 3. The operating model FIRST (because positioning without it is fiction)

I invert the usual order. For this founder, the operating model is load-bearing and the positioning is decorative. Here is the model that matches the revealed pattern.

### 3.1 The core principle: a 7-day forcing function, not an open-ended plan

The founder does not fail at building; he fails at *open-ended ongoing commitment*. So the entire next chapter is structured as **one binary, time-boxed experiment with a pre-committed kill date**, not a roadmap. The 05-26 proposal already got this right (`先測試、後動工`) and the founder then failed to *start* it — because even the test, as written, was an open-ended "recruit 5 operators" ask that triggers the ops-collapse failure mode.

I shrink it. **The test is one operator, one session, one outcome page — the warm lead who is already waiting.** This is the strategy-consistency report's "single highest-information next action," and I am adopting it wholesale because it is the only version that survives the founder's bandwidth (strategy-consistency §5).

### 3.2 Maximum-automation ops: agents handle the inbox, the founder handles only go/no-go

The founder's ops tolerance is ~0. So ops must be done by agents, with the founder as a one-bit approver. Concretely:

- **A scheduled agent (the founder already has the harness — croner, MCP, Claude Code) watches GitHub Issues + the repo and, on any new external issue or PR, drafts a reply and pings the founder for one-tap approve/send.** The founder's job shrinks from "write a reply" (which he won't do) to "approve a draft" (which he might). This directly addresses the #31/#93 failure mode: a 25-day silence becomes a same-day drafted reply awaiting one click.
- **The drafted-reply pattern is the whole ops model.** Anything that requires the founder to *originate* outbound text will rot. Anything that requires him to *approve or edit* agent-originated text has a chance. Build for the second.

This is not speculative — it is exactly the kind of thing this founder *can* build (a weekend of vibe-coding) and exactly the kind of thing he cannot do by hand.

### 3.3 No sales motion, ever

There is no version of this founder running a sales motion. So the positioning must be one where **distribution is either inbound (operators self-onboard, as AntoNYak0 did) or mechanical (an MCP server that any harness consumes)**. The moment the plan contains "reach out to 5 operators and hand-hold them," it is dead on arrival — strategy-consistency §1.2 #6 already proved that exact ask was never started.

---

## 4. The positioning (now that the operating model is fixed)

Given the constraints, the surviving wedge from both the 05-26 proposal (Candidate E) and the external dossier is the same one — but I am narrowing it harder than either, to match founder reality.

### 4.1 What it is

**"Loom/Calendly for AI-agent demos" — a flat tool sold to the individual operator, not a marketplace.** The operator (a real Upwork/n8n/Hermes/OpenClaw automation freelancer) uses AgentBnB to let a prospect *drive their tuned agent on the prospect's real task, inside a privacy wall that never exposes the operator's prompts, memory, or keys*, ending in a shareable Outcome Page the operator can paste into a proposal.

- **Differentiator (the only one that survives):** the privacy wall. The operator de-risks the demo without giving away the IP that *is* their product. No competitor lets a prospect hands-on-drive a third-party operator's tuned agent without leaking it (EXTERNAL §3; market-landscape "empty cell").
- **Revenue:** flat SaaS to the operator (~$30–80/mo, Loom/Calendly-tier). **Never a take-rate on the downstream engagement** — that is the highest-leakage revenue line that exists and the cold-start fix (operators bring own audience) is in *direct structural conflict* with it (operator-economics §3.2, §4; EXTERNAL §5).
- **Ceiling, stated honestly:** low-five-figure MRR at indie-SaaS success; low-four-figure and decaying if mispriced as take-rate (operator-economics §4.1). This is a lifestyle/portfolio outcome. Accept it explicitly.

### 4.2 Why this and not the alternatives

- **Trust/identity protocol (Candidate D/B):** dead. Free (A2A Signed Cards + Sigstore), incumbent-owned (Entra/Okta/Workday Agent Passport, launched 2026-06-02), and the comparable solo product AgentStamp sits at literal zero adoption (EXTERNAL §4; trust-standards). Wrong founder shape (enterprise compliance sales). Keep DID/UCAN/VC as *substrate only*.
- **Pure P2P personal-agent rental (Candidate A, current v10):** the namesake reality — every marketplace with traction is vendor-built or curated-creator; pure P2P is verified micro-scale ($242 lifetime payout at dealwork.ai) (EXTERNAL §1). Same empty-supply wall that killed 18 months.
- **The narrowed E above** survives all five kill-shots *and* matches the founder's no-sales, inbound-or-mechanical-distribution constraint.

### 4.3 The honest caveat I will not hide from the founder

The external dossier's most uncomfortable finding: **the two load-bearing assumptions of E are the *least*-supported.** (1) No operator was found complaining that IP-leakage during demos is a pain they'd pay to fix. (2) No direct evidence operators lose deals for lack of try-before-buy vs a free Zoom/Loom demo (try-before-hire §3; demand-signals; EXTERNAL §7 contradictions 2–3). The "empty cell" may be empty *because the job is already done* by free Loom + screen-share + Stripe.

This is precisely why the next move is **a test, not a build.** I am not asking the founder to bet on E. I am asking him to spend ~2 hours running one real session that *falsifies or confirms* E's core assumption, against the one warm counterpart who already exists.

---

## 5. The single testable bet (falsifiable, with go/no-go)

> **BET:** A real, non-founder operator (AntoNYak0 / `api-archaeologist`, Issue #31) will run one real credit-paid session with a real third-party task through `/s/{id}`, producing a published `/o/:share_token` Outcome Page, and afterward say "I would do this again / pay for this" — *within the next 14 days, costing the founder under 4 hours total.*

This is the 05-26 proposal's "唯一關鍵二元數字" shrunk from 5 operators to the 1 that is already warm. The GO bar is deliberately the *operator-willingness* signal, since the renter-bringing signal is harder and can be the second test.

- **GO (proceed to build the E slice):** AntoNYak0 completes one real session ending in a real Outcome Page, AND says he'd run another (ideally with one of *his* prospects as renter). This single event has never happened in 18 months.
- **NO-GO (this is a portfolio asset, not a company):** the founder cannot or will not even send the reply within 7 days, OR AntoNYak0 says "I'd just screen-share / send a Google Doc." Either outcome is decisive.

**Crucial founder-reality clause:** *if the founder will not send the one reply that starts this test, that unwillingness is itself the answer to the bet — and the answer is NO-GO.* The test is partly of the market and primarily of the founder. A founder who cannot send one reply to a warm, inbound, 25-days-waiting operator will not run a SaaS business; he should harvest the substrate as credibility (branch 2 below) and move on. This is the kindest true thing in this document.

---

## 6. The two branches, pre-committed now

Decide the *branches* today so the founder is not making a fresh open-ended decision in 14 days (open-ended decisions are exactly what he freezes on).

### 6.1 Branch GO — "It's a small company"

Build the minimal E slice, in this strict order (front-load the part where money moves *correctly*, because that is the only hard part — e-slice §TL;DR):

1. **Fix Issue #93 (full-budget over-settle)** — `session-escrow.ts:56-62`; correct the test that codifies the bug (`session.test.ts:74-78`). This is the trust-killing defect; non-negotiable first.
2. **Wire the REST rental lifecycle to the credit ledger** (the unwired path: `session-routes.ts` imports no credit module) — the real 30%, ~7–9 backend files, one partial-settle ledger primitive (e-slice §5).
3. **Fix the auth holes** — import the existing `identity-auth.ts` Ed25519 verifier (used by 5 other route files, never by session-routes) into the 6 unauthenticated endpoints; fix thread-complete reading only `:tid` (e-slice §1).
4. **Verified Outcome Receipt** — renter-DID co-sign of *boundary metadata only* (ADR-024-compliant); all crypto pieces exist in `src/credit/signing.ts` (e-slice §4).
5. **Position the Hub as operator-tool, not marketplace** — demote `/discover`, foreground "create a demo room for your prospect."

Realistic: **3–5 weeks solo incl. tests** (e-slice §5 — the proposal's "2–3 weeks" is optimistic). Pricing: flat $30–80/mo to the operator. No take-rate.

### 6.2 Branch NO-GO — "It's a portfolio asset" (the likely, and honorable, outcome)

Convert 18 months of sunk cost into reputation, which is the realistic personal-ROI goal for this founder:

1. **Ship the standalone Hermes plugin correctly** — fix the manifest to `kind: platform` + `register()`, publish as `hermes plugins install owner/repo` (Git, no registry), *not* an upstream PR (EXTERNAL §2). ~1–2 days; pure credibility.
2. **Write one honest public post-mortem** ("I built a privacy-walled agent-rental substrate; here's what the market taught me") — the privacy-wall session primitive + DID/UCAN/VC stack are genuinely ahead of market (strategy-consistency §3). This is a credibility asset and a hiring/consulting signal.
3. **Donate the privacy-wall primitives** toward A2A / Hermes ecosystem as open infra. The substrate becomes a portfolio piece and a conversation-starter, not a dead repo.

Personal-ROI target for this branch, stated explicitly: **a credible "I shipped agent-economy infra" portfolio + 1–2 inbound consulting/role conversations**, not revenue.

---

## 7. Concrete next-7-days actions — sized to ~2 hours of founder attention

These are deliberately tiny. The whole point is to defeat the freeze with actions small enough that the ops-collapse failure mode cannot trigger. Total founder time: **~2 hours across the week, none of it open-ended.**

| # | Action | Time | Why this exact thing |
|---|---|---|---|
| 1 | **Send the reply to AntoNYak0 on Issue #31.** Two lines: thank him, propose running one real Open Brewery DB session through `/s/{id}` this week. | 10 min | The single highest-information action; starts the bet; first non-founder operator in 18 months, 25 days waiting (strategy-consistency §5). |
| 2 | **Acknowledge Issue #93 in one comment** ("confirmed real, fix queued"). Do not fix it yet — just stop the silence. | 5 min | A correct external bug report on the money path, unanswered 5 days, is trust-poison; acknowledgment costs nothing (INTERNAL §2). |
| 3 | **`git add` + commit the two untracked strategy docs** (05-26 proposal, 04-25 audit) and this folder. | 5 min | The entire decision record is one `git clean` from oblivion (strategy-consistency §4). Protect the only artifact this repositioning produced. |
| 4 | **Run the env-repair one-liner** (`pnpm rebuild better-sqlite3`) and re-confirm green, so the repo is ready for a live session. | 10 min | The broken local test env (Node ABI mismatch) sat unnoticed a month; clear it before any live run (INTERNAL §1). |
| 5 | **Run the actual AntoNYak0 session** end-to-end through `/s/{id}` → `/o/:share_token` once he replies. | ~60 min | Produces launch-gate-1 outcome page as a by-product AND executes the bet against a real counterpart (strategy-consistency §5). |
| 6 | **Vibe-code the GitHub-inbox drafting agent** (croner + MCP draft-reply-on-new-issue → ping founder for one-tap send). Optional this week, but it is the ops fix that prevents the next 25-day silence. | ~30 min build | Converts the founder's "originate text" failure mode into an "approve text" mode he can sustain (§3.2). |

If the founder completes **#1–#3 only** (20 minutes), the project is already unfrozen relative to 30 days of silence. If he completes #5, the bet has its first data point. If he cannot complete even #1 within 7 days, that is the NO-GO answer (§5), and he should run Branch 6.2.

---

## 8. What to kill explicitly

- **Kill "Phase 3 launch prep in progress" framing** in CLAUDE.md — replace with "frozen; running a 14-day go/no-go test." Self-honesty is the precondition for un-freezing.
- **Kill the Hermes *upstream PR* as a goal** — it will be closed in 24h (EXTERNAL §2). Replace with standalone-plugin publish (Branch NO-GO #1) if pursued at all.
- **Kill any take-rate / marketplace-commission revenue model** — structurally incompatible with the cold-start fix and sits in the max-leakage quadrant (operator-economics §3.2).
- **Kill the 5-operator recruitment plan** — it requires sustained outbound the founder cannot do; replaced by the 1-warm-operator test (§5).
- **Kill the trust-protocol / Outcome-Receipt-as-product ambition** — free, incumbent-owned, AgentStamp at zero (EXTERNAL §4). Keep as substrate only.
- **Kill `/discover` as the homepage hero** if Branch GO — it advertises empty supply; foreground the operator demo-room creation flow instead.
- **Kill the self-narrative "this is a venture company."** Reframe to portfolio-asset-with-optional-upside. This is a kill of an *idea about the project*, and it is the most important one.

---

## 9. Pre-empting the refuters

Two adversarial reviewers will attack this. Here are the obvious attacks and my answers.

**Attack 1 — "You're just restating strategy-consistency's 'reply to AntoNYak0' conclusion; where's the original positioning?"**
The positioning *is* original in one respect that matters: I am asserting that for this founder **the operating model dominates the positioning**, and that the correct primary deliverable is a *forcing-function operating model + an explicit portfolio-vs-company reframe*, not a market position. Strategy-consistency identified the next action; I am embedding it in a pre-committed two-branch decision structure with a founder-falsifiability clause ("if you won't send the reply, that's the NO-GO"). That clause — making the founder's own behavior the primary test variable — is the load-bearing original contribution.

**Attack 2 — "E's core assumption is unproven (IP-leakage pain, demo-loses-deals); you're recommending a build on a shaky wedge."**
I am explicitly *not* recommending a build. §5 makes the build conditional on a ~$0, ~4-hour test that directly probes that exact unproven assumption with a real counterpart. The external dossier's own conclusion is "the 4-week test is the right move, sharpen what it falsifies" (EXTERNAL §8.5); I sharpened it to 14 days / 1 operator to fit founder bandwidth. If the assumption is false, the test reveals it cheaply and Branch NO-GO fires. This is the opposite of betting on a shaky wedge.

**Attack 3 — "A flat-SaaS-to-operator tool still needs a sales motion to acquire operators; you said this founder can't sell."**
Correct, and that is why GO is conditional and the ceiling is stated as indie-SaaS, and why the distribution path is *inbound or mechanical* (operators self-onboard like AntoNYak0; an MCP server reaches every harness — EXTERNAL §2 underexploited channel). If even inbound + mechanical distribution can't acquire operators, the bet fails and NO-GO fires. I am not pretending the founder will run sales; I am pre-committing to fold if no-sales distribution doesn't work.

**Attack 4 — "Branch NO-GO is just 'give up dressed as strategy.'"**
NO-GO is the *higher-EV* branch for this founder given revealed behavior, and it has a concrete personal-ROI target (credibility + consulting/role inbound), a concrete ~2-day action (ship the standalone plugin), and converts a sunk cost into a real asset. Calling the realistic outcome by its true name is the founder-reality lens working, not failing.

**Attack 5 — "The privacy wall — your one differentiator — is undercut by two of six external researchers."**
Acknowledged in §4.3. That contradiction is *the thing the §5 test resolves.* I did not hide it; I built the experiment around it.

---

## 10. Summary

The market analysis is mostly settled and mostly pessimistic; the binding constraint is the founder's revealed inability to do ongoing ops. The right move is not a new positioning to believe in — it is a 14-day, ~2-hour, ~$0 forcing-function test whose first action is sending one reply that is already 25 days overdue, with both branches pre-committed and the founder's own follow-through as the primary test variable. If he runs it, he learns whether this is a small company. If he can't run even step 1, he has his answer, and the honorable move is to harvest 18 months of genuinely-ahead-of-market substrate into a portfolio asset. Either way, the 30-day freeze ends this week or the project is over — and both of those are better than the current limbo.
