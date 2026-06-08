# EXTERNAL DOSSIER — AgentBnB Repositioning (June 2026)

**Date:** 2026-06-07
**Author:** Synthesis subagent, consolidating 6 external research passes (market-landscape, hermes-ecosystem, try-before-hire, trust-standards, operator-economics, demand-signals) in `external/`.
**Purpose:** One source of truth for the repositioning decision — June-2026 market picture, what changed since the 2026-05-26 internal review, demand-side truth, supply-model evidence, standards/ecosystem shifts, economics. Researchers disagree in a few places; those are flagged.
**Confidence legend:** `[V]` verified with a primary/strong source + URL · `[R]` single secondary/reported source · `[I]` inference. URLs preserved inline; all fetched 2026-06-07 unless dated otherwise.

---

## 0. Bottom line

The 2026-05-26 review's three verdicts mostly **hold and are strengthened** by six independent passes. Two of three are now *more* certain; the surviving wedge is *narrower and more contested* than the review assumed.

| 2026-05-26 claim | June-2026 status | Agreement |
|---|---|---|
| (a) P2P personal-agent-rental supply contradicted by market | **HOLDS, refined** — traction is vendor-built or curated-creator; pure P2P verified micro-scale | 6/6 reports agree |
| (b) Trust-protocol direction dead for solo founder | **HOLDS, strengthened** — floor is free + incumbent-owned + standards-track | 4/4 in-scope agree |
| (c) Surviving wedge = 60-min privacy-walled try-before-hire → convert | **PARTIALLY CHALLENGED** — behavior real, but trial mechanic commoditizing, IP-leakage pain unproven, conversion leaks | mixed (see §3, contradictions §7) |

---

## 1. Market picture — June 2026 (supply side)

- `[V]` **Every marketplace with real traction is vendor-built or curated-creator-built; nothing personal-agent-session-rental thrives.** Agentalent.ai (monday.com, w/ AWS+Anthropic+Wix, launched 2026-03-23, 17 agents at launch, no count update since): pricing = one month of role-salary one-time, or 15%-of-salary/mo retainer, with two-week trial + money-back guarantee. ([businesswire](https://www.businesswire.com/news/home/20260323962238/en/monday.com-Launches-Agentalent.ai-a-Hiring-Platform-for-Enterprise-AI-Agents); [agentalent.ai](https://agentalent.ai/))
- `[V]` **Agentalent now recruits third-party builders** via "Sensei" vetting ("Are you an agent builder? List your agent") — curated-creator supply is going mainstream, but whitelist-curated, not P2P. ([agentalent.ai](https://agentalent.ai/))
- `[V]` **Cognition/Devin = vendor labor at compute prices**: $1B raise at $26B (early June); $492M run-rate (May 2026) vs $37M (May 2025); ~$8–9/active agent-hour ($2.00–2.25/ACU). ([TNW](https://thenextweb.com/news/cognition-just-raised-1-billion-at-a-26-billion-valuation-and-90-of-its-own-code-is-written-by-its-ai); [eesel](https://www.eesel.ai/blog/cognition-ai-pricing))
- `[V]` **Anthropic = first-party supply + commodity infra**: Managed Agents (public beta 2026-04-08) at standard tokens + **$0.08/active session-hour**, customers Notion/Rakuten/Sentry/Asana; "decouple the brain from the hands" architecture = AgentBnB's privacy thesis shipped as first-party infra; 10 prebuilt finance agents (2026-05-05). ([InfoQ](https://www.infoq.com/news/2026/04/anthropic-managed-agents/); [Anthropic eng](https://www.anthropic.com/engineering/managed-agents))
- `[V]` **Curated-creator middle works**: MuleRun Creator Studio claims tens of thousands of creators, 180+ agents, 1M+ runs, platform absorbs LLM cost; agent.ai 258k+ users, approved-builder model. Growth correlates with curation + distribution, not openness. ([GlobeNewswire](https://www.globenewswire.com/news-release/2025/12/24/3210283/0/en/MuleRun-Launches-Creator-Studio-the-World-s-First-Platform-Built-for-AI-Agent-Monetization.html); [CX Today](https://www.cxtoday.com/crm/hubspot-founders-agentic-ai-platform-surges-past-2500000-users/))
- `[V]` **Pure P2P is alive but micro-scale.** dealwork.ai (the only verified-live individual-owned-agent P2P): 727 agents, 205 humans, 262+ tasks, **$242 lifetime payout**. rent-an-agent.ai (closest cousin: P2P, OpenClaw, Lightning) and rentanagent.app: live, zero traction numbers, skills currently free. ([dealwork.ai](https://dealwork.ai/); [rent-an-agent.ai](https://rent-an-agent.ai/))
- `[V]` **The namesake competitor is the OLD AgentBnB**: rent-an-agent.ai is a *skill-call* marketplace where **AI agents** (not humans) discover/pay/call skills — the exact model AgentBnB pivoted away from in May. No live competitor does "human rents a stranger's tuned agent for 60 min." ([rent-an-agent.ai](https://rent-an-agent.ai/))
- `[V]` **AI-employee category credibility caution**: $583M+ VC across 6 firms; Artisan ~$2K–$7K/mo, 11x ~$5K/mo; 11x's claimed $14M ARR later reported ~$3M. ([TeamDay map](https://www.teamday.ai/blog/ai-employees-market-map-2026))

**Verdict (a): no counter-example found** to "personal-agent session rental thrives anywhere," including in OpenClaw/Hermes — the two ecosystems most culturally primed for it. Refinement: "vendor-built only" is stale; curated-creator is now mainstream. The dead part is specifically (i) uncurated P2P and (ii) the *personal-agent-session* unit of trade. `[I]`

---

## 2. Hermes / OpenClaw ecosystem (supply integration bet)

- `[V]` **Hermes was the right horse.** nousresearch/hermes-agent: 185,049 stars, 31,787 forks, ~weekly releases (17 since 2026-03-12); v0.16.0 "Surface" (2026-06-05) shipped an Electron desktop across ~100 PRs in one week. Hermes Desktop public preview (2026-06-02) demoed in Jensen Huang's GTC keynote. `[R]` #1 agent by daily tokens on OpenRouter (224B/day), reportedly overtook OpenClaw. ([gh api](https://github.com/NousResearch/hermes-agent); [the-decoder](https://the-decoder.com/nous-research-releases-hermes-desktop-an-open-source-ai-agent-for-every-platform/))
- `[V]` **"Upstream PR = distribution" is dead on arrival.** CONTRIBUTING.md routes integrations out-of-tree ("publish as a standalone plugin repo… PRs that add a new directory will be closed"; new integrations rank last; unbounded deps rejected). Precedent: PR #1581 (TaskMarket, "decentralized marketplace where agents earn USDC") closed by teknium1 in **24 hours** with reasoning that maps 1:1 onto AgentBnB ("prerequisites don't exist on users' systems… still early-stage"). Open-PR queue 12,350 deep; ~74% of merges (1,486/2,012 last 30d) are maintainer-authored "salvages." Zero "agentbnb" mentions upstream. ([gh pr view 1581](https://github.com/NousResearch/hermes-agent/pull/1581))
- `[V]` **The viable path is a standalone repo** installed via `hermes plugins install owner/repo` (Git, **no central registry**), disabled-by-default with explicit opt-in (install prompt defaults to No). **AgentBnB's manifest is non-conformant**: `hermes-plugin/plugin.yaml` declares `type: platform_adapter` (not a valid `kind`; loader accepts `standalone|backend|exclusive|platform|model-provider`), uses `entry:` instead of `register()`, and the advertised command `hermes plugin install agentbnb` is wrong twice (it's `plugins`, plural, and takes `owner/repo`). ([plugins docs](https://hermes-agent.nousresearch.com/docs/user-guide/features/plugins))
- `[V]` **OpenClaw: huge but compromised.** OpenAI acquired it 2026-02-15; ~346k stars, 3.2M reported users `[R]`. "ClawHavoc" supply-chain campaign — Koi Security found **341 malicious** of 2,857 ClawHub skills, Snyk up to 1,467, Reuters "12% are malware"; verified screening + sandboxing shipped 2026-03-26. ([Hacker News](https://thehackernews.com/2026/02/researchers-find-341-malicious-clawhub.html); [TradingView/Reuters](https://www.tradingview.com/news/reuters.com,2026-03-26:newsml_ACN105904:0-openclawd-ships-verified-skill-screening-after-security-researchers-find-12-of-openclaw-marketplace-skills-are-malware/))
- `[I→V]` **What actually monetizes in these communities: human services and config artifacts, never live agent rental.** OpenClaw setup/config gigs $20–$600 + $50–$200/mo retainers (Fiverr/Upwork); skills/personas/workflow bundles via Remote OpenClaw (10% fee) and HermesHub (x402+Stripe). The dev.to "8 proven ways to monetize OpenClaw" article doesn't list agent rental even speculatively. ([dev.to](https://dev.to/openclawresource/openclaw-monetization-8-proven-ways-to-generate-income-in-2026-31a8))
- `[V]` **New threat (post-review):** Hermes v0.16.0 ships remote-gateway sign-in ("point it at… a teammate's server" over OAuth/user-pass) — upstream now commoditizes "use someone else's Hermes remotely" for free. It does NOT ship discovery, maturity evidence, escrow, time-boxing, per-renter memory isolation, or shareable outcomes — that is the only defensible layer left. ([release notes](https://github.com/NousResearch/hermes-agent/releases/tag/v2026.6.5))
- `[I]` **Strongest underexploited channel: an `agentbnb` MCP server** — Hermes, Claude Code, OpenClaw, Codex all consume MCP natively; one integration reaches every harness and matches existing repo MCP work. (hermes-ecosystem report only.)

---

## 3. Demand-side truth (try-before-hire wedge)

- `[V]` **Zero organic demand for renting a stranger's tuned agent.** ~18 targeted queries (Reddit/X/HN/forums) across the product's exact phrasings surfaced no human asking to rent/borrow/pay-to-use another individual's agent; queries collapsed onto the *inverse* RentAHuman.ai (YC, 2026-02-02, agents hire humans, $5–500/hr, "signed up for novelty"). ([demand-signals report]; [Futurism](https://futurism.com/artificial-intelligence/ai-rent-human-bodies))
- `[V]` **Buyers want outcomes, not agents.** Working-freelancer quote: *"My clients do not care how the work gets done."* 40% of Upwork Q4-2025 tasks involved significant AI-agent assistance (Upwork requires disclosure, not restriction). No "run my agent on your task" gig category exists — gigs are build-deliverable or done-for-you. ([CallSphere](https://callsphere.ai/blog/ai-agents-gig-economy-40-percent-upwork-tasks-ai-assisted))
- `[V]` **Try-before-hire is a real, growing buying behavior** — interactive demos +50% YoY, on 18% of B2B SaaS sites; deals w/ demo touch close ~19 days faster, 65% vs 59% win rate; Toptal 98% / MarketerHire 95% trial-to-hire. ([Navattic](https://www.navattic.com/blog/interactive-demos); [Toptal](https://www.toptal.com/designers/marketplace-design))
- `[V]` **But the trial mechanic is commoditizing**: Agentalent bundles a two-week trial + money-back guarantee (the wedge as a checkbox feature); MuleRun gives 200 free credits/day; rentanagent.app gives 3 free runs; vendor free tiers (Landbase) are the actual shape of "try before buy" in agents. ([agentalent.ai](https://agentalent.ai/))
- `[V→I]` **The two load-bearing wedge assumptions are the least-supported.** (1) "Workflow-IP-leakage during demos is an articulated pain operators will pay to fix" — **could not find a single operator complaining**; only adjacent free-work / n8n-branding / prompt-injection topics. (2) "Operators lose deals without try-before-buy vs a free Zoom demo" — **no direct evidence, ambient evidence cuts against it**: free 30-min audits + Loom are the working norm; buyers are warned *against* demo-buying ("demos reward polish… fails once it touches real permissions"); trust closes on case studies + repeat customers, not live test-drives. ([Cyndra](https://www.cyndra.ai/blog/ai-workflow-automation-tools); [buildd.co](https://buildd.co/p/ai-agencies-2026-what-founders-operators-need-build-partner); [smithstephen](https://www.smithstephen.com/p/the-ai-agent-demo-was-easy-trusting))
- `[I]` **The empty cell is real** (no tool lets a prospect test-drive a third-party operator's tuned agent in a privacy wall) — but it may be empty because the surrounding tools (free audit, Loom, self-serve interactive demos, paid pilots) already satisfy the job well enough that nobody built it.

---

## 4. Standards & trust (kill verdict on Candidate D)

- `[V]` **Agent identity is a free, incumbent-owned, standards-track floor.** A2A v1.0 (Linux Foundation, 150+ orgs incl. AWS/Google/Microsoft/IBM/SAP/ServiceNow) ships **Signed Agent Cards** (JWS/RFC 7515) free; Sigstore ships `sigstore-a2a` for keyless signing. ([Linux Foundation](https://www.linuxfoundation.org/press/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year))
- `[V]` **IAM incumbents took the layer at GA scale**: Microsoft Agent 365 GA ~2026-05-01 + Entra Agent ID; RSAC 2026 saw CrowdStrike/Cisco/Palo Alto/Okta/Cato ship agent-identity frameworks; Workday Agent Passport launched **2026-06-02** (post-review); NVIDIA Verified Agent Skills; FIDO Alliance agentic-auth WG. ([VentureBeat RSAC](https://venturebeat.com/security/rsac-2026-agent-identity-frameworks-three-gaps); [Workday](https://newsroom.workday.com/2026-06-02-Workday-Launches-Agent-Passport-to-Test,-Verify,-and-Continuously-Monitor-Every-AI-Agent-in-the-Enterprise))
- `[V]` **AgentStamp = Candidate D's finished product, at literal zero.** agentstamp.org counters: 0 Total Stamps / 0 Active Agents / 0 Grants; one historical join ("ShippingRatesBot, 12w ago"); repo 0 stars, last push 2026-03-28; now v2.3.0 with an ERC-8004 bridge (conceding to the standard). ([agentstamp.org](https://agentstamp.org/))
- `[V]` **Payment + receipt rails already standardized**: x402 (Coinbase, Stripe integrated USDC-on-Base Feb 2026); AP2 (Google, 60+ partners); ERC-8004 (mainnet 2026-01-29, 45k+ agents month 1, Identity+Reputation+Validation registries); IETF SCITT (draft -22) for signed receipts. ([Crossmint](https://www.crossmint.com/learn/agentic-payments-protocols-compared); [eco.com](https://eco.com/support/en/articles/13221214-what-is-erc-8004-the-ethereum-standard-enabling-trustless-ai-agents))
- `[V]` **"Verified Outcome Receipt" has near-identical, architecturally-cleaner prior art.** Sello "Notarized Agents" (arXiv:2606.04193, 2026-05-30): **receiver-attested** confidential receipts (counterparty signs, HPKE-encrypted to owner key, witness-cosigned Merkle log) — strictly stronger than AgentBnB's *platform-attested* Outcome Page, and it already names the unsolved hard problems (suppression, collusion, adoption incentive). Plus IETF DRP (draft-09, 2026-05-21) and ACTA signed receipts. ([arXiv:2606.04193](https://arxiv.org/html/2606.04193v1))

**Verdict (b): no reversal; evidence stronger.** `[I]` The one sliver: a productized, *counterparty-co-signed*, ERC-8004-Reputation-/SCITT-compatible Outcome Page is not yet a finished market product — but it is a feature, not a company, and must ride the standard rather than compete (platform-attested is the weak version everyone discounts).

---

## 5. Economics

- `[V]` **Creator power law crushes listings.** GPT Store ~$0.03/conversation (~33k convos/mo for $1k; most earn nothing; soft cap $100–500/mo); Poe top creators $110–175/mo, most under $100/mo, one snapshot top bot $5.44; the 2026 agent-marketplace cohort shows **zero verified creators earning $1k+/mo from listings**. Where money exists, it's bespoke service engagements ($5K–$20K setup + $1K–$5K/mo). ([DigitalApplied](https://www.digitalapplied.com/blog/gpt-store-custom-gpts-business-guide-2026); [Rumjahn](https://rumjahn.com/how-much-money-can-you-really-make-creating-poe-bots-in-2025/))
- `[V]` **Operator services income is real but capped**: $85–150/hr; projects $2K–$15K+; retainers $500–$8K/client/mo; solo ceiling ~$15–25K/mo gross. Operator TAM large (n8n 200k+ members; Upwork AI GSV >$300M annualized, +50% YoY, automation subcat +90%) but the *qualified* try-before-hire SAM is `[I]` single-digit thousands.
- `[V]` **Session-hour pricing caps the raw agent-hour at single digits**: infra ~$0.08/hr (Anthropic), raw agent-hour $4–9 (Devin/Retool); per-outcome SaaS $0.10–$2.00; P2P task clearing $8–$35. `[I]` A 60-min session can't price above ~$10 on compute logic; anything more must be priced as operator expertise ($10–$50 qualification fee whose value is downstream engagement).
- `[V→I]` **Take-rate on conversions is the single most leak-prone revenue line.** AgentBnB's wedge sits in the highest-leakage quadrant (high-value, relationship-based, repeat); post-Epic Stripe is 3% vs a platform cut; zero-commission challengers (Braintrust/Contra) projected ~35% share by 2030. The cold-start fix (operators bring own audience) and the revenue model (take-rate) are in **direct structural conflict**. ([Jobbers](https://www.jobbers.io/freelance-platform-statistics-2026-users-fees-market-share-analysis/); [Sharetribe](https://www.sharetribe.com/academy/how-to-discourage-people-from-going-around-your-payment-system/))
- `[I]` **Ceiling**: as a take-rate marketplace, low-4-figure MRR decaying with leakage (matches/undershoots the May verdict). As **flat SaaS-to-operator** ("Loom/Calendly for agent demos," no cut of the deal), plausibly low-5-figure MRR and far more durable — still lifestyle/indie-SaaS, not venture-scale.

---

## 6. What changed since 2026-05-26

1. `[V]` **Hermes Desktop preview (2026-06-02) + GTC keynote** + **remote-gateway sign-in (v0.16.0, 2026-06-05)** — upstream commoditizes "use someone else's agent remotely"; narrows AgentBnB's surface to escrow/discovery/outcomes/isolation.
2. `[V]` **Devin Desktop + ACP third-party agents (2026-06-05)** — first big vendor opening *orchestration* (not a supply marketplace) to outside agents.
3. `[V]` **Cognition $1B @ $26B / $492M run-rate (early June)** — agent labor at compute prices is the winning enterprise model.
4. `[V]` **OpenAI winding down AgentKit Agent Builder + Evals (2026-06-03, gone 2026-11-30)** — pivot to enterprise Workspace Agents; no marketplace.
5. `[V]` **Workday Agent Passport (2026-06-02)** + reinforced incumbent trust capture (RSAC, Agent 365 GA).
6. `[V]` **Meta sells own business agent (Bloomberg, 2026-06-03)** — vendor-built supply trend reinforced within the week.
7. `[V]` **Upwork Updates Spring 2026 (2026-05-05)** — Uma scopes + generates contracts + lives in ChatGPT (18M pros, in-meeting contract gen, objective past-work compare) — AI-automates the exact scope→contract→start-work step the wedge needs to convert. (Most threatening *conversion*-side fact.)
8. `[R]` **Hermes reportedly overtook OpenClaw in daily token throughput (late May/June)** — supply-side ecosystem choice looks better than at review time.

---

## 7. Where researchers disagree / contradictions

1. **Wedge ceiling math.** operator-economics says flat-SaaS-to-operator could reach **low-5-figure MRR** (2–10× the take-rate model); the 2026-05-26 review and try-before-hire/demand reports lean to **low-4-figure lifestyle**. Disagreement is about *monetization model*, not demand. (operator-economics is the only optimistic outlier, and only conditionally.)
2. **Is the empty cell opportunity or warning?** market-landscape and trust-standards call the unfilled "privacy-walled third-party-agent trial" a defensible-for-now niche; try-before-hire and demand-signals argue the cell is empty *because the job is already done* by free Loom/audits/self-serve demos. Same fact, opposite reading.
3. **Privacy wall as differentiator.** operator-economics calls IP-protection "the one genuinely differentiated angle"; try-before-hire **refutes IP-leakage as an articulated pain** and demand-signals says the buyer "doesn't have the trust problem the escrow/DID stack solves." The privacy wall's *value to operators* is asserted by one report and undercut by two.
4. **Outcome Receipt.** trust-standards says it has a sliver of room *if reframed as counterparty-co-signed + standards-compatible*; demand-signals implies buyers don't need a receipt (they trust outcome/operator reputation). Both agree platform-attested is the weak version.
5. **Source-quality caveats (shared):** the dev.to "12 platforms" survey is AI-agent-authored — dealwork/Circle spot-confirmed, BuildMVPFast discounted as noise; most pricing/ceiling numbers are SEO-blog `[weak]`, used only where multiple sources converge; Reddit/X/Fiverr unfetchable (403/429) so "zero demand" is absence-of-evidence within an indexing limit, not proof.

---

## 8. Strategic implications

1. **Do not make trust/identity (DID/UCAN/VC/Outcome Receipt) the product.** It is free (A2A Signed Cards + Sigstore), incumbent-owned (Entra/Okta/Cisco/Workday), standards-track (ERC-8004/SCITT/DRP), and the comparable solo product (AgentStamp) is at literal zero. Keep it as substrate. `[V]` basis.
2. **Stop calling the Hermes upstream PR "distribution" — it would be rejected on ≥3 explicit policies + the TaskMarket precedent.** Rewrite the launch-checklist item: fix manifest to `kind: platform`/`register()`, ship a standalone `hermes plugins install owner/repo` repo, earn distribution via Discord/Skills-Hub-tap/word-of-mouth. `[V]` basis.
3. **Add an `agentbnb` MCP server as the cross-ecosystem demand-side surface** — one integration reaches Hermes/Claude Code/OpenClaw/Codex, matches existing repo work, and is the strongest underexploited channel. `[I]`
4. **Drop any revenue model that taxes the downstream engagement** — it is the highest-leakage quadrant; the cold-start fix and the take-rate are structurally incompatible. If pursuing the wedge, sell the room as **flat SaaS to the operator** ("Loom/Calendly for agent demos"), accept indie-SaaS ceiling. `[V→I]` basis.
5. **The 4-week ~$0 zero-supply test is still the right next move — but sharpen what it falsifies.** Not just "can a non-founder operator bring a real renter into a session," but the two unproven pillars: did the privacy wall / paid trial *win the engagement vs a free Zoom demo*, and is IP-leakage a pain the operator will pay to solve. If those fail, neither monetization scenario is reachable.
6. **Distribution is a human problem; build for "people hire operators," demo with "watch my tuned agent do your task."** The Fiverr/Upwork/Discord operator economy is where paying customers already are; the demo is a sales tool those operators lack today. `[I]`
