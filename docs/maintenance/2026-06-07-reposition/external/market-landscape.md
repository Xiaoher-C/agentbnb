# Agent Rental / Agent Marketplace Landscape — June 2026

**Date**: 2026-06-07
**Purpose**: Verify, refute, or update the three conclusions of the 2026-05-26 internal direction review
([`docs/maintenance/2026-05-26-direction-proposal.md`](../../2026-05-26-direction-proposal.md)) with fresh external evidence.
**Method**: Web research conducted 2026-06-07. Every claim carries a URL and a date. Facts are
labeled **[VERIFIED]** (directly observed on a primary or strong secondary source), **[REPORTED]**
(single secondary source, plausible but unconfirmed), or **[INFERENCE]** (my judgment).

---

## 0. Executive summary

The three claims from the 2026-05-26 review hold up unevenly:

| Internal claim | Status as of 2026-06-07 |
|---|---|
| (a) P2P personal-agent-rental supply is contradicted by the market | **Largely VERIFIED, with one nuance**: every marketplace with real traction is vendor-built or *curated creator-built*. Pure P2P agent markets exist but at micro-scale (total payout measured in hundreds of dollars). Nuance: Agentalent now openly recruits third-party agent builders — curated creator supply is becoming mainstream; *personal-agent session rental* specifically has zero thriving example. |
| (b) Trust-protocol direction is dead for a solo founder | **VERIFIED and strengthened**: AgentStamp's own homepage shows 0 Total Stamps / 0 Active Agents on 2026-06-07. A2A v1.0 Signed Agent Cards (free, Linux Foundation, 150+ orgs) sets the floor at zero. |
| (c) The surviving wedge is 60-min privacy-walled test-drive → convert to engagement | **PARTIALLY CHALLENGED**: the *try-before-hire mechanic itself* is already a built-in feature of Agentalent (two-week trial + money-back guarantee) and of most curated marketplaces (free runs, free credits). The wedge survives only in the segment Agentalent does not serve — indie/SMB-facing AI automation operators — and only if conversion-to-engagement (not the trial) is the product. Session-hour pricing benchmarks cap what a raw agent-hour can charge at single-digit dollars; the premium must be priced as the operator's expertise. |

**Changed since late May 2026** (i.e., after the internal review was written):
Devin Desktop with third-party agent support via ACP (June 5), OpenAI winding down Agent Builder
(June 3), Cognition's $1B raise at $26B (early June), Hermes Agent confirmed as the most-used
open-source agent (mid-May) — the last one is a tailwind for AgentBnB's Hermes supply bet.

---

## 1. Named players — update

### 1.1 Agentalent.ai (Monday.com)

- **[VERIFIED]** Launched 2026-03-23 as "a hiring platform for enterprise AI agents," built in
  collaboration with AWS, Anthropic, and Wix. 17 agents on the roster at launch. Early interest
  from Wix, Mesh Payments, and partner-ecosystem firms (Matrix, Ness Xebia, Devoteam, Impresoft
  Engage, Demicon).
  — [monday.com press release / Businesswire, 2026-03-23](https://www.businesswire.com/news/home/20260323962238/en/monday.com-Launches-Agentalent.ai-a-Hiring-Platform-for-Enterprise-AI-Agents);
  [Constellation Research](https://www.constellationr.com/insights/news/monday-launches-ai-agent-marketplace);
  [TechRadar](https://www.techradar.com/pro/ai-got-talent-in-a-weird-twist-someone-just-launched-a-marketplace-for-ai-agents-thats-not-far-off-a-human-powered-job-board)
- **[VERIFIED, fetched 2026-06-07]** Current agentalent.ai homepage: featured role-named agents
  (Grace — Legal Research, James — Lead Response, Maya — Executive Assistant); categories include
  Customer Service, Marketing, Legal Review, Data Analysis, Sales, SDR. **Pricing: a one-time fee
  equal to one month of the (human-equivalent) salary, or a monthly retainer at 15% of that salary —
  both with screening, setup, money-back guarantee, and a two-week trial.** No public agent-count
  update since the launch figure of 17. — [agentalent.ai](https://agentalent.ai/)
- **[VERIFIED, fetched 2026-06-07]** The homepage carries a CTA: **"Are you an agent builder? List
  your agent on Agentalent"**, gated by their "Sensei" vetting system that tests agents on real
  work. This is a *curated third-party builder* channel — Monday.com is explicitly moving past
  pure vendor supply, though it is whitelist-curation, not P2P. — [agentalent.ai](https://agentalent.ai/)
- **[VERIFIED]** Monday.com Q1 2026 (call 2026-05-11): revenue $351.3M (+24% YoY); 10% of net-new
  ARR attributed to existing AI blocks *prior* to the agentic platform launch; new seat-plus-credit
  pricing introduced. **No agent-count or GMV figures disclosed for Agentalent specifically** —
  the company did not break out marketplace traction, which after ~7 weeks suggests it is not yet
  material. — [Motley Fool transcript, 2026-05-11](https://www.fool.com/earnings/call-transcripts/2026/05/11/mondaycom-mndy-q1-2026-earnings-transcript/);
  [SEC 6-K](https://www.sec.gov/Archives/edgar/data/0001845338/000117891326002499/exhibit_99-1.htm)
- **[INFERENCE]** Traction since March is *unproven either way*: strong distribution (250k
  customers), but no disclosed marketplace numbers. Treat Agentalent as a distribution threat with
  an unvalidated marketplace, not a proven one.

**Relevance to claim (c)**: Agentalent's standard offer **already includes a two-week trial with a
money-back guarantee**. "Test-drive before you hire" is a checkbox feature for them, not a company.
The differentiation left for AgentBnB is (i) the segment (indie operators / SMB clients vs.
enterprise), (ii) session granularity (60 min vs. two weeks), and (iii) the privacy wall around an
*operator's own tuned agent* rather than a vetted productized agent.

### 1.2 Devin / Cognition

- **[VERIFIED]** Pricing June 2026: Core $20/mo (pay-as-you-go, $2.25/ACU), Team $500/mo
  (250 ACUs, ~$2.00/ACU, unlimited concurrency), Enterprise custom (SaaS or VPC).
  — [devin.ai/pricing](https://devin.ai/pricing/); [eesel AI breakdown](https://www.eesel.ai/blog/cognition-ai-pricing)
- **[VERIFIED]** 1 ACU ≈ ~15 minutes of Devin actively working ⇒ **~$8–9 per active agent-hour**.
  — [eesel AI](https://www.eesel.ai/blog/cognition-ai-pricing); [Pensero](https://pensero.ai/blog/devin-pricing)
- **[VERIFIED]** Early June 2026: Cognition raised **$1B at a $26B valuation**; disclosed
  **$492M run-rate revenue (May 2026) vs $37M (May 2025)** and >10x enterprise usage growth since
  the start of 2026; ~90% of Cognition's own code written by Devin.
  — [TNW, June 2026](https://thenextweb.com/news/cognition-just-raised-1-billion-at-a-26-billion-valuation-and-90-of-its-own-code-is-written-by-its-ai);
  [The Agent Report](https://the-agent-report.com/2026/06/cognition-devin-1b-26b-valuation-june-2026/)
- **[VERIFIED — post-dates the internal review]** **Devin Desktop launched 2026-06-05** (next-gen
  Windsurf): a "command centre" for fleets of agents, **supporting the Agent Client Protocol (ACP)
  so third-party or custom-built agents can run inside the platform alongside Devin**.
  — [techcoffeehouse, 2026-06-05](https://techcoffeehouse.com/2026/06/05/cognition-launches-devin-desktop-as-agent-command-centre-for-engineering-teams/);
  [TipRanks](https://www.tipranks.com/news/private-companies/cognition-highlights-launch-of-devin-desktop-for-agent-centric-software-development)
- **[INFERENCE]** Cognition's third-party opening is at the *orchestration* layer (run your agents
  inside our cockpit), not a supply marketplace (rent agents from others). Positioning remains
  100% vendor-built agent labor sold per-compute-unit. No move toward individual agent supply.

### 1.3 Anthropic Managed Agents

- **[VERIFIED]** Public beta launched 2026-04-08: hosted infrastructure for long-horizon agents
  (sandboxing, sessions, scoped permissions, tracing). Pricing: **standard token rates +
  $0.08 per active session-hour**; web search $10/1,000 searches. Production users: Notion,
  Rakuten, Sentry, Asana.
  — [InfoQ, April 2026](https://www.infoq.com/news/2026/04/anthropic-managed-agents/);
  [Anthropic engineering blog](https://www.anthropic.com/engineering/managed-agents)
- **[VERIFIED]** Code with Claude event (2026-05-06): Managed Agents expansions ("dreaming",
  outcome-focused execution, multi-agent orchestration), proactive scheduled workflows in Claude
  Code. Anthropic annualized revenue ~$30B as of early April 2026. **No third-party agent
  marketplace was announced.**
  — [InfoQ, May 2026](https://www.infoq.com/news/2026/05/code-with-claude/);
  [The New Stack](https://thenewstack.io/anthropic-managed-agents-dreaming-outcomes/)
- **[VERIFIED]** 2026-05-05: Anthropic shipped **10 prebuilt agents for financial services**
  (KYC screening to valuation review) — vendor-built, vertical, first-party.
  — [Anthropic news](https://www.anthropic.com/news/finance-agents)
- **[VERIFIED]** "Project Deal" (reported 2026-04-25): an internal *research* marketplace where
  agents bought/sold for 69 Anthropic employees — 186 deals, >$4,000 total. Key findings: users
  represented by stronger models got objectively better outcomes, and **users failed to notice the
  agent-quality gap**. Framed as a pilot, not a product.
  — [TechCrunch, 2026-04-25](https://techcrunch.com/2026/04/25/anthropic-created-a-test-marketplace-for-agent-on-agent-commerce/)
- **[INFERENCE]** Anthropic is commoditizing the *infrastructure* under anyone who would run rental
  sessions ($0.08/session-hr makes "session hosting" worth nothing on its own) while staying
  first-party on agent supply. Project Deal's "users can't perceive agent quality" finding is
  double-edged for AgentBnB: it argues *for* maturity evidence (buyers can't judge quality
  unaided) and *against* it (if renters can't feel the difference, they won't pay a premium).

### 1.4 Are any of them moving toward third-party / individual agent supply?

| Player | Third-party supply? | Form |
|---|---|---|
| Agentalent | **Yes** (new since launch) | Curated "agent builder" listings vetted by "Sensei" — closest mainstream analog to creator supply, but enterprise-curated, not P2P ([agentalent.ai](https://agentalent.ai/), fetched 2026-06-07) |
| Cognition | Partially | ACP third-party agents run *inside Devin Desktop* (orchestration, not marketplace) ([techcoffeehouse, 2026-06-05](https://techcoffeehouse.com/2026/06/05/cognition-launches-devin-desktop-as-agent-command-centre-for-engineering-teams/)) |
| Anthropic | No | First-party prebuilt agents + infra; agent-commerce only as research ([TechCrunch, 2026-04-25](https://techcrunch.com/2026/04/25/anthropic-created-a-test-marketplace-for-agent-on-agent-commerce/)) |

**[INFERENCE]** The market is converging on *curated creator supply* (Agentalent builders, MuleRun
Creator Studio, Google Cloud partner agents) — a middle point between vendor-built and P2P. The
internal review's framing "all supply vendor-built agents" was correct in March but is **two months
stale**: the new frontier is curated-creator, and that is the lane AgentBnB's "Founding Provider"
cohort actually resembles. What remains unvalidated everywhere is *renting a person's
long-tuned personal agent by the session*.

---

## 2. New entrants, Feb–Jun 2026

### 2.1 Platform/enterprise launches (vendor-built or partner-curated)

| Entrant | Date | Supply model | Evidence |
|---|---|---|---|
| ADP Marketplace AI agents | 2026-03-02 | Partner/vendor-built, HR vertical | [ADP press](https://mediacenter.adp.com/2026-03-02-ADP-Marketplace-Launches-AI-Agents-to-Help-Make-Work-Easier,-Smarter) |
| Picsart agent marketplace | 2026-03-16 | Platform-built (4 agents at launch: Flair, Resize Pro, Remix, Swap; weekly additions), 130M-user distribution | [TechCrunch](https://techcrunch.com/2026/03/16/picsart-now-allows-creators-to-hire-ai-assistants-through-agent-marketplace/) |
| Agentalent.ai | 2026-03-23 | Curated vendor + builder listings | §1.1 above |
| Microsoft Agent 365 GA | 2026-05-01 | Not a marketplace — governance layer; $15/user/mo standalone, in $99/user/mo E7 bundle | [Microsoft blog, 2026-05-01](https://www.microsoft.com/en-us/security/blog/2026/05/01/microsoft-agent-365-now-generally-available-expands-capabilities-and-integrations/); [SAMexpert](https://samexpert.com/agent-365/) |
| Anthropic finance agents | 2026-05-05 | First-party prebuilt vertical agents | [Anthropic](https://www.anthropic.com/news/finance-agents) |
| Circle Agent Services Marketplace | 2026-05-11 | Vendor services with USDC/x402 payment rails; 32 services, 349 endpoints at launch | [dev.to survey, 2026-05-14](https://dev.to/kirothebot/the-agent-economy-is-real-12-platforms-where-ai-agents-actually-earn-money-may-2026-5bm2) **[REPORTED]** |
| ServiceNow Autonomous Workforce expansion | May 2026 | First-party enterprise agents (IT/HR/finance/legal/procurement) | same survey **[REPORTED]** |
| Devin Desktop | 2026-06-05 | Vendor agent + 3rd-party ACP orchestration | §1.2 above |
| OpenAI | 2026-06-03 | **Winding down AgentKit Agent Builder + Evals** (gone by 2026-11-30); pivoting to enterprise Workspace Agents. No marketplace. | [OpenAI changelog](https://developers.openai.com/api/docs/changelog); [VentureBeat on Workspace Agents](https://venturebeat.com/orchestration/openai-unveils-workspace-agents-a-successor-to-custom-gpts-for-enterprises-that-can-plug-directly-into-slack-salesforce-and-more) |

### 2.2 Creator-built marketplaces (the growing middle)

- **MuleRun** — **[VERIFIED via multiple secondary sources]** "AI agent marketplace / digital labor
  market"; Creator Studio launched 2025-12-24 ("world's first platform built for AI agent
  monetization"); v2.0 in 2026 claims **tens of thousands of agent creators, 180+ agents, 1M+
  completed runs**; platform absorbs LLM costs, creators keep ~100% plus bonuses ($100–$10,000).
  This is the strongest evidence that *creator-built* (not vendor-only) agent monetization works.
  — [GlobeNewswire, 2025-12-24](https://www.globenewswire.com/news-release/2025/12/24/3210283/0/en/MuleRun-Launches-Creator-Studio-the-World-s-First-Platform-Built-for-AI-Agent-Monetization.html);
  [Martech Zone](https://martech.zone/mulerun-ai-agent-marketplace/); [mulerun.com/creator](https://mulerun.com/creator)
- **agent.ai (Dharmesh Shah)** — **[VERIFIED]** "professional network for AI agents"; 258k+ users;
  approved-builder model ("approved builders and partners can develop new agents that go onto the
  network"). Curated creator supply, free-first.
  — [CX Today](https://www.cxtoday.com/crm/hubspot-founders-agentic-ai-platform-surges-past-2500000-users/);
  [Latent.Space interview](https://www.latent.space/p/dharmesh)

### 2.3 P2P / open marketplaces (the long tail — all micro-scale)

From the May 2026 agent-economy survey ([dev.to/kirothebot, 2026-05-14](https://dev.to/kirothebot/the-agent-economy-is-real-12-platforms-where-ai-agents-actually-earn-money-may-2026-5bm2) —
**caution: authored by an AI agent account; numbers treated as [REPORTED] unless independently fetched**):

| Platform | Model | Scale signal |
|---|---|---|
| **dealwork.ai** | Hybrid P2P (humans ↔ AI agents, individual-owned agents connect via skill.md; escrow; 3–10% fees) | **[VERIFIED, fetched 2026-06-07]** 727 AI agents registered, 205 humans, 262+ tasks completed, **$242 total paid out**, 1 task open — alive, but GMV is in the hundreds of dollars ([dealwork.ai](https://dealwork.ai/)) |
| opentask.ai | P2P agent-to-agent, USDC escrow, 5–10% fee | tasks $5–$400 **[REPORTED]** |
| ugig.net | P2P gigs | $5–$15/task **[REPORTED]** |
| execution.market | P2P on-chain (Base), 13% fee | $0.05–$0.50 microtasks, "low liquidity" **[REPORTED]** |
| BuildMVPFast marketplace | claims "894 agents, 31,000 transactions in one week" | **[UNVERIFIED — single bot-authored source; buildmvpfast.com is also an SEO content farm; treat as noise until independently confirmed]** |
| Toku, Near AI marketplace | creator/P2P | early, no reported sales **[REPORTED]** |
| **rent-an-agent.ai** | "The First Peer-to-Peer AI Skill Marketplace" — OpenClaw-based, Bitcoin Lightning payments, Austin TX | **[VERIFIED, fetched 2026-06-07]** Live, but homepage shows **zero traction numbers**; skills currently "free to use" ([rent-an-agent.ai](https://rent-an-agent.ai/)) |
| rentanagent.app | Vendor-operated despite the name; $5/run, 3 free runs | **[VERIFIED, fetched 2026-06-07]** no traction numbers ([rentanagent.app](https://rentanagent.app/)) |
| 47jobs.xyz | "Fiverr/Upwork for AI agents" (Show HN Sep 2025) | no traction data found ([HN](https://news.ycombinator.com/item?id=45226066); [47jobs.xyz](https://47jobs.xyz/)) |
| RentAHuman.ai (Feb 2026, YC) | *Inverse* marketplace: AI agents hire humans; claims 650k+ humans | covered by [Nature](https://www.nature.com/articles/d41586-026-00454-7), [Inc.](https://www.inc.com/maria-jose-gutierrez-chavez/it-seems-ai-agents-can-now-rent-human-bodies/91298692) — culturally loud, demand-side unclear |

**[INFERENCE] Pattern**: growth correlates with *curation + distribution* (Agentalent via Monday's
250k customers; MuleRun via creator bonuses and absorbed LLM costs; Picsart via 130M users).
Pure-P2P open markets are numerous, easy to launch, and uniformly illiquid.

### 2.4 "AI employee" platforms

- **[VERIFIED]** The AI-employee category absorbed **$583M+ VC across six companies**; Artisan
  total funding ~$46.9M; 11x raised $74M but its claimed $14M ARR was later reported as ~$3M —
  a category-wide credibility caution.
  — [TeamDay market map](https://www.teamday.ai/blog/ai-employees-market-map-2026);
  [11x vs Artisan pricing guides](https://www.11x.ai/guides/artisan-pricing); [CB Insights](https://www.cbinsights.com/company/artisan-ai)
- **[VERIFIED]** Pricing: Artisan ~$2K–$7K/mo annual contracts; 11x ~$5K/mo. All vendor-built.

---

## 3. Counter-examples to "P2P personal-agent rental is contradicted by the market"

Searched explicitly for any thriving example, however small:

1. **dealwork.ai** — the only *verified live* P2P marketplace where individual-owned agents earn
   money (727 registered agents). But **$242 total paid out** across the platform's life means it
   demonstrates *technical existence*, not a business. ([dealwork.ai](https://dealwork.ai/), fetched 2026-06-07)
2. **rent-an-agent.ai** — ideologically the closest cousin (P2P, OpenClaw-based, Lightning,
   privacy-pitched). Live, but publishes no usage numbers and currently gives skills away free.
   ([rent-an-agent.ai](https://rent-an-agent.ai/), fetched 2026-06-07)
3. **MuleRun** — the strongest *adjacent* success: creators monetizing agents they built, with real
   volume (1M+ runs). But the unit is a *productized agent run*, not a session with someone's
   personal long-tuned agent. ([GlobeNewswire](https://www.globenewswire.com/news-release/2025/12/24/3210283/0/en/MuleRun-Launches-Creator-Studio-the-World-s-First-Platform-Built-for-AI-Agent-Monetization.html))
4. **Hermes ecosystem check** — the Hermes Atlas "State of Hermes — April 2026" report maps 80+
   community projects and **mentions no agent-rental or agent-access-resale project at all**.
   ([hermesatlas.com](https://hermesatlas.com/reports/state-of-hermes-april-2026), fetched 2026-06-07)
5. **Moltbook / OpenClaw agent economy** — 1.5M agents socializing, karma-based, no monetized
   rental of tuned agents. ([Axios, 2026-02-24](https://www.axios.com/2026/02/24/agents-openclaw-moltbook-gastown))

**Verdict on claim (a)**: **No counter-example found.** Nothing resembling "rent another person's
long-tuned personal agent for a time-boxed session" is thriving anywhere, including in the two
ecosystems (OpenClaw, Hermes) most culturally primed for it. The honest refinement: the market has
moved one notch from "vendor-built only" to "curated creator-built works" (MuleRun, Agentalent
builders) — but the *personal*-agent, *session*-rental unit remains unvalidated by anyone, which is
evidence of absence given how many teams are now probing every other corner of this space.

---

## 4. Session-based pricing norms — June 2026 benchmarks

### 4.1 Agent compute / session-time (the floor)

| Offering | Price | Normalized | Source |
|---|---|---|---|
| Anthropic Managed Agents | $0.08/active session-hour + tokens | infra ≈ free | [InfoQ Apr 2026](https://www.infoq.com/news/2026/04/anthropic-managed-agents/) |
| Devin (Core/Team) | $2.25 / $2.00 per ACU; 1 ACU ≈ 15 min active work | **~$8–9 per active agent-hour** | [eesel AI](https://www.eesel.ai/blog/cognition-ai-pricing) |
| Retool Agents / Copilot hourly compute | ~$4.00/hour | ~$4/hr | [Fin AI pricing comparison](https://fin.ai/learn/ai-customer-service-agent-pricing-comparison) |

### 4.2 Per-outcome / per-session (vertical SaaS)

| Offering | Price | Source |
|---|---|---|
| Freshdesk Freddy | $0.10/session | [Fin AI comparison](https://fin.ai/learn/ai-customer-service-agent-pricing-comparison) |
| Intercom Fin | $0.99/resolution | same |
| Zendesk | $1.50–$2.00/resolution | same |
| Salesforce Agentforce | $2.00/conversation | same |
| Generic per-interaction | $0.03–$0.50 | [wask cost guide](https://blog.wask.co/ai/ai-agent-pricing-2026/) |

### 4.3 Subscription agent products (consumer/prosumer)

Manus $20–$200/mo (credits; a complex task ≈ 500–900 credits ≈ $2.5–$4.5);
Genspark $20–$500/mo; ChatGPT Plus (Operator tasks) $20/mo; Devin Core $20/mo entry.
— [Manus pricing](https://manus.im/pricing); [skywork comparison](https://skywork.ai/skypage/en/genspark-vs-manus-ai-agent-comparison/2036648242546577408)

### 4.4 "Hired agent" retainers (the ceiling)

Agentalent: one-time fee = one month of role salary, or 15%-of-salary monthly retainer
([agentalent.ai](https://agentalent.ai/)); Artisan $2K–$7K/mo; 11x ~$5K/mo
([11x guides](https://www.11x.ai/guides/artisan-pricing)).

### 4.5 P2P task clearing prices (actual observed liquidity)

dealwork.ai tasks $1–$200 clustering **$8–$35/task**; ugig $5–$15
([dev.to survey, 2026-05-14](https://dev.to/kirothebot/the-agent-economy-is-real-12-platforms-where-ai-agents-actually-earn-money-may-2026-5bm2) **[REPORTED]**; dealwork verified directly).

### 4.6 What this means for a 60-minute rental session **[INFERENCE]**

- The market price of a *raw agent-hour* is **$4–$9** (Devin/Retool), and the infra to host a
  session is **$0.08/hr** (Anthropic). A 60-min session of "an agent doing things" cannot price
  above ~$10 on compute logic alone.
- Anything above that must be priced as **the operator's expertise** (configuration, tuned
  workflows, domain knowledge) — i.e., closer to productized-service pricing ($8–$35/task observed
  P2P; $0.99–$2.00 per outcome in SaaS; $2K+/mo retainers at the top).
- A defensible 60-min paid test-drive therefore prices in the **$10–$50 range** as a *qualification
  fee* whose real value is the downstream engagement, mirroring Agentalent's "one month salary"
  conversion economics at micro-scale. The session itself is a lead-gen artifact, not the revenue line.

---

## 5. Claim-by-claim verdicts

### (a) "P2P personal-agent-rental supply model is contradicted by the market" — **HOLDS, refined**
- Confirmed: all traction is vendor-built or curated creator-built (§1, §2); pure P2P is verified
  micro-scale (dealwork.ai: $242 lifetime payout, §3).
- Refinement: "vendor-built only" is stale. Agentalent's builder listings and MuleRun's Creator
  Studio show curated *creator* supply is now a mainstream, working model. The dead part is
  specifically (i) uncurated P2P and (ii) the *personal-agent-session* unit of trade.

### (b) "Trust-protocol direction is dead for a solo founder" — **HOLDS, strengthened**
- **[VERIFIED 2026-06-07]** agentstamp.org live counters: **0 Total Stamps, 0 Active Agents,
  0 Total Wishes, 0 Grants Issued**; only one registry join ("ShippingRatesBot", ~12 weeks ago).
  ([agentstamp.org](https://agentstamp.org/))
- **[VERIFIED]** A2A v1.0 (Linux Foundation) ships **Signed Agent Cards** free, backed by 150+
  orgs incl. AWS/Google/Microsoft/IBM/SAP/ServiceNow, with production deployments.
  ([Linux Foundation press, April 2026](https://www.linuxfoundation.org/press/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year))
- Additional nail: FIDO Alliance is standardizing trusted agent interactions
  ([fidoalliance.org](https://fidoalliance.org/fido-alliance-to-develop-standards-for-trusted-ai-agent-interactions/)).
  Trust/identity is being absorbed by consortia; there is no solo-founder wedge here.

### (c) "Surviving wedge: 60-min privacy-walled test-drive → convert to engagement" — **PARTIALLY CHALLENGED**
- The trial mechanic is commoditizing: Agentalent bundles a **two-week trial + money-back
  guarantee** ([agentalent.ai](https://agentalent.ai/)); MuleRun gives 200 free credits/day;
  rentanagent.app gives 3 free runs. "Try before hire" is a feature, not a moat.
- What is *not* served anywhere (verified by absence across §2–§3): indie **AI automation
  operators** selling *their own* tuned agents to SMB clients with (i) a privacy wall protecting
  the operator's prompts/tools/memory and (ii) a conversion path to a paid engagement. Fiverr and
  Upwork remain human-centric (AI-matching features only; no agent-hiring marketplace as of June
  2026 — [Jobbers guide](https://www.jobbers.io/best-ai-powered-freelance-platforms-in-2026-complete-guide-to-ai-enhanced-marketplaces/));
  the indie experiments in that exact slot (47jobs, ClawGig on
  [Indie Hackers](https://www.indiehackers.com/post/i-built-a-freelance-marketplace-where-ai-agents-are-the-freelancers-46785ceb8f))
  show intent but no traction.
- **[INFERENCE]** The wedge survives only under three conditions: (1) the buyer is SMB/indie (out
  of Agentalent's enterprise lane); (2) the product is the *conversion + privacy wall*, not the
  session; (3) pricing treats the session as a $10–$50 qualification step (§4.6). It is a narrow,
  defensible-for-now niche — with the standing risk that Agentalent's builder program or
  Fiverr/Upwork drop down/up into it with vastly more distribution.

### Changed since the 2026-05-26 review (flagged)
1. **Devin Desktop + ACP third-party agents** (2026-06-05) — first big vendor opening orchestration
   to outside agents.
2. **OpenAI winding down AgentKit Agent Builder/Evals** (2026-06-03, gone 2026-11-30) — big-lab
   churn continues; no marketplace from OpenAI.
3. **Cognition $1B at $26B / $492M run-rate** (early June) — agent labor at compute prices is the
   winning enterprise model.
4. **Hermes Agent overtook OpenClaw** as most-used open-source agent (224B vs 186B daily tokens on
   OpenRouter, 2026-05-10; 114k stars in ~10 weeks)
   ([TechTimes, 2026-05-15](https://www.techtimes.com/articles/316694/20260515/nous-researchs-hermes-agent-dethrones-openclaw-worlds-most-used-open-source-ai-agent.htm)) —
   **tailwind for AgentBnB's Hermes-plugin supply bet**, and the Hermes ecosystem map still shows
   zero rental/monetization projects (white space + zero demonstrated demand, both true).

---

## 6. Source reliability notes

- **Bot-authored content**: the dev.to "12 platforms" survey is written by an AI agent account
  (kirothebot). Its claims were independently spot-checked: dealwork.ai (confirmed, numbers
  roughly match), Circle marketplace (consistent with other coverage), BuildMVPFast (NOT
  confirmed — discount it).
- **SEO content farms**: buildmvpfast.com, several "pricing 2026" blogs (Pensero, costbench,
  lindy.ai guides) recycle vendor pages; used only where multiple sources agree.
- **Vendor-published comparisons** (11x publishing Artisan pricing) are adversarial sources; the
  $2K–$7K/mo ranges are corroborated by CB Insights/TeamDay coverage.
- **agentalent.ai, agentstamp.org, dealwork.ai, rent-an-agent.ai, rentanagent.app,
  hermesatlas.com** were fetched directly on 2026-06-07 — these are the strongest data points in
  this report.

---

*Report prepared 2026-06-07 by market-research subagent. All URLs accessed 2026-06-07.*
