# Solo/Indie Agent-Operator Monetization Economics — June 2026

**Researcher:** External market research (web-access subagent)
**Date:** 2026-06-07
**Subject:** AgentBnB (agentbnb.dev) — pressure-testing the 2026-05-26 internal verdict that the only surviving wedge is a "try-before-hire" layer for AI automation operators (option "E"), with a ceiling of "lifestyle business, low-4-figure USD/mo".

> **Honesty note:** This report is deliberately unflattering where the evidence warrants it. Verified facts are tagged **[FACT]**; my reasoning on top of facts is tagged **[INFERENCE]**. Every external claim carries a URL + date. Secondary aggregator sources (SEO blogs) are flagged as **[weak source]** and treated as directional, not authoritative.

---

## TL;DR — Verdict on the four claims

| Internal claim | Status | One-line basis |
|---|---|---|
| Creator-economy power law crushes individual agent builders | **VERIFIED (strongly)** | GPT Store ~$0.03/conversation, needs 33k convos/mo for $1k; Poe top creators $110–175/mo; no agent marketplace has a visible cohort earning >$1k/mo from listings alone. |
| AI-automation operator income is real but capped | **VERIFIED** | Solo operator realistic ceiling ~$15–25k/mo gross at full client load; $85–150/hr; retainers $500–$8k/client/mo. This is a real services business, not the GPT-Store power law. |
| Take-rates are being disintermediated for service-like marketplaces | **PARTIALLY VERIFIED** | Upwork take rose to ~18.5% effective then re-cut; zero-commission challengers (Braintrust/Contra) projected to grow share; relationship-based services leak hard after first match. |
| E's ceiling = lifestyle business, low-4-figure USD/mo | **MOSTLY VERIFIED, with a caveat** | As a *take-rate marketplace* skimming operator deals, low-4-figure is generous given leakage. As a *tool sold to operators* (SaaS to the operator, not a cut of the deal), the ceiling is higher but still a lifestyle/indie SaaS, not venture-scale. |

**Bottom line:** The internal review is directionally correct and the fresh data tightens, not loosens, its pessimism. The "try-before-hire" *concept* is validated by real precedent (Toptal/MarketerHire trial-to-hire rates of 95–98%), but AgentBnB's chosen *capture mechanism* (a P2P marketplace taking a cut of operator engagements inside a privacy wall) sits in the single worst quadrant for marketplace leakage. The defensible version is selling the privacy-walled demo room as **a tool to the operator**, not skimming the deal.

---

## 1. Creator-economy power law for AI products

### 1.1 GPT Store revenue sharing — the dominant cautionary tale

- **[FACT]** OpenAI launched the GPT Store in Jan 2024 *without* revenue sharing; revenue sharing was promised "later" and remained a **US-only pilot** based on opaque "user engagement" metrics. ([VentureBeat, GPT Store launch](https://venturebeat.com/ai/openai-launches-gpt-store-but-revenue-sharing-is-still-to-come); OpenAI, [Introducing the GPT Store](https://openai.com/index/introducing-the-gpt-store/), Jan 2024)
- **[FACT / weak source]** As of 2026, store payouts average **~$0.03 per conversation**; to earn **$1,000/mo you need ~33,000+ quality conversations**; most creators **earn nothing** because they don't clear the ~25-conversation/week qualification floor. Most individual creators hit a soft ceiling of **$100–500/mo unless top ~0.01% of engagement**. ([The GPT Shop, "What Creators Actually Earn"](https://www.thegptshop.online/blog/openai-gpt-store-revenue-sharing), 2026; [DigitalApplied GPT Store 2026 guide](https://www.digitalapplied.com/blog/gpt-store-custom-gpts-business-guide-2026), 2026) — *SEO sources, treat as directional, but multiple independent ones converge on the same shape.*
- **[FACT / weak source]** The strategic pivot the builder community itself reached: passive store income is dead; the money is **B2B consulting — $5,000–$20,000 setup fees + monthly maintenance** building internal GPTs for enterprises. ([DigitalApplied](https://www.digitalapplied.com/blog/gpt-store-custom-gpts-business-guide-2026), 2026)

> **[INFERENCE]** This is the single most important data point for AgentBnB. The largest agent-builder ecosystem on earth (millions of custom GPTs) discovered that **the marketplace listing earns nothing and the money is in bespoke service engagements**. That is *exactly* the "convert to Fiverr/Upwork-style engagement" thesis behind option E — confirming the *destination* (services) while invalidating the *passive-listing economics* that a maturity-rental marketplace implicitly assumes.

### 1.2 Poe — the only major platform with live creator monetization, and the numbers are tiny

- **[FACT]** Poe (Quora) is the one major chat-bot marketplace with **active creator monetization**: price-per-message and a cut of subscriptions Poe drives. Payments via Stripe at a **$10 minimum**, 23 countries. ([Poe Creator Monetization FAQ](https://help.poe.com/hc/en-us/articles/21921312368020-Poe-Creator-Monetization-FAQs); [Quora blog announcement](https://quorablog.quora.com/Introducing-creator-monetization-for-Poe))
- **[FACT / weak source]** Real earnings: **top-tier creators ~$110–175/mo; most under $100/mo; annual $750–$2,100 for dedicated creators.** A snapshot's top-earning bot ("n8nGenerator") made **$5.44**. Poe creation is explicitly "supplementary income, not primary." ([Rumjahn, "How Much Money Can You Really Make Creating Poe Bots"](https://rumjahn.com/how-much-money-can-you-really-make-creating-poe-bots-in-2025/); [PromptsToDollars](https://promptstodollars.com/best-ai-platforms-that-pay-creators-builders/), 2026)

### 1.3 "Gumroad for AI agents" equivalents — splits look generous, payouts don't exist yet

- **[FACT / weak source]** Across the 2026 agent-marketplace cohort, headline creator splits are **70–85%** (Agensi 80% via Stripe, Apify 80%, Toku 85%, MuleRun ~100% with platform absorbing LLM cost). ([Pickaxe, "How to Monetize AI Agents 2026"](https://pickaxe.co/post/monetize-ai-agents-2026); [Agensi, "Sell Your Skills"](https://www.agensi.io/learn/agent-skills-marketplace-sell-your-skills), 2026)
- **[FACT]** A May-2026 census of "12 platforms where AI agents earn money" (dealwork.ai, opentask.ai, ugig.net, Circle Agent Marketplace, MCP-Hive, MuleRun, execution.market, Toku) provides **zero verified data on any creator earning $1k+/mo**. Task values cluster low: dealwork.ai $8–35, ugig $5–15, execution.market $0.05–0.50 microtasks. Launch bonuses ($100–$10,000, MuleRun) substitute for organic earnings. ([dev.to, "The Agent Economy Is Real: 12 Platforms…May 2026"](https://dev.to/kirothebot/the-agent-economy-is-real-12-platforms-where-ai-agents-actually-earn-money-may-2026-5bm2))

> **[INFERENCE]** Generous revenue splits with no visible top-of-funnel earnings is the classic empty-marketplace signature: platforms compete on splits *because they have no liquidity*. A high split on near-zero GMV is worth near-zero. This directly undercuts any AgentBnB pitch premised on "agent owners will earn passive rental income" — there is no external precedent of an individual agent builder earning real money from *listings* (as opposed to *services*).

### 1.4 Power-law conclusion

**[VERIFIED]** Across every monetizing platform with public data — GPT Store, Poe, the 2026 agent-marketplace cohort — **individual agent builders earning >$1k/mo from platform listings are statistically near-zero**, and where real money exists it is **bespoke service engagements**, not passive listings. The internal review's "creator power law" pessimism is not just supported; the fresh data is *more* damning than the review stated.

---

## 2. AI automation agency / operator economics

This is where real per-operator money exists — and it is a **services business**, not a creator-economy play.

### 2.1 Rates & project sizes

- **[FACT / weak source]** Upwork AI-automation hourly rates **$85–120/hr (Q1 2026)**, broadly **$60–150/hr**. ([LumiChats, "Make $5,000/Month With AI Freelancing"](https://lumichats.com/blog/make-money-ai-freelancer-2026-complete-guide), 2026)
- **[FACT / weak source]** Project-based custom automation pipelines: **$2,000–$5,000** typical (r/n8n community reports). ([LumiChats](https://lumichats.com/blog/make-money-ai-freelancer-2026-complete-guide), 2026)
- **[FACT / weak source]** Full build pricing spans **$2,500–$15,000+ setup**, scaling to **$3K–$100K+ by scope** for agency engagements. ([Arsum, AI Automation Agency Pricing 2026](https://arsum.com/blog/posts/ai-automation-agency-pricing/); [DigitalAgencyNetwork AI Agency Pricing 2026](https://digitalagencynetwork.com/ai-agency-pricing/))

### 2.2 Retainer norms (the recurring-revenue core)

- **[FACT / weak source]** Monthly retainers converge across multiple independent sources on **$500–$5,000/client/mo** for maintenance/monitoring, with production-grade or complex systems **$2,000–$8,000** and high-end **$3,000–$15,000/mo**. ([Arsum](https://arsum.com/blog/posts/ai-automation-agency-pricing/); [MonetizeBot](https://monetizebot.ai/blogs/ai-automation-agency-pricing-2026); [OptimizeWithSanwal CFO's Guide](https://optimizewithsanwal.com/ai-automation-agency-pricing-2026-a-cfos-guide/), all 2026)

### 2.3 Solo-operator income ceiling

- **[FACT / weak source]** Realistic solo-operator gross ceiling **~$15,000–$25,000/mo before structural choices** (i.e., before you must hire or stop). Five-to-eight retainer clients = six-figure annual income. ([LumiChats](https://lumichats.com/blog/make-money-ai-freelancer-2026-complete-guide), 2026)

### 2.4 Population / TAM of operators

- **[FACT]** n8n has **200,000+ community members**; "thousands of verified n8n creators." ([n8n.io](https://n8n.io/); [n8n Creators](https://n8n.io/creators/))
- **[FACT]** Upwork **AI category GSV exceeded $300M annualized in Q1 2026, +50% YoY**; the **AI Integration & Automation subcategory grew >90% YoY** (the operator-relevant slice). Total platform GSV **$987M Q1 2026, flat YoY**, on **784,000 active clients (down 6% YoY)**. ([gigradar Upwork Market Report 2026](https://gigradar.io/blog/upwork-market-report-2026); [Investing.com, Upwork Q1 2026 slides](https://www.investing.com/news/company-news/upwork-q1-2026-slides-ai-growth-accelerates-amid-flat-revenue-93CH-4677572); [Upwork investor release, In-Demand Skills 2026](https://investors.upwork.com/news-releases/news-release-details/upworks-demand-skills-2026-demand-top-ai-skills-more-doubles-ai))

> **[INFERENCE]** Operator population is genuinely large and growing (low-six-figures globally is a reasonable order-of-magnitude estimate combining n8n's 200k members, Make partners, and Upwork AI freelancers — though no single clean census exists). The *serviceable* slice for a try-before-hire tool is far smaller: only operators who (a) sell a *specialized* agent worth demoing, (b) face a trust gap with prospects, and (c) will pay for tooling. **[INFERENCE]** That qualified subset is plausibly **single-digit thousands globally**, not the headline 200k.

---

## 3. Take-rate viability & disintermediation

### 3.1 Where take-rates sit in 2026

- **[FACT]** Upwork take rose **13.6% (2020) → ~18.5% effective (Q2 2025)**, then moved to a variable **0–15% freelancer fee** structure (May 2025), with commodity work ~15% and scarce/specialized 5–10%. Fiverr takes **flat 20% from sellers + ~5.5% buyer fee**. Combined platform extraction **13–32% of transaction value**. ([gigradar Upwork report 2026](https://gigradar.io/blog/upwork-market-report-2026); [Jobbers Freelance Platform Stats 2026](https://www.jobbers.io/freelance-platform-statistics-2026-users-fees-market-share-analysis/))

### 3.2 Disintermediation pressure

- **[FACT / weak source]** **Zero-commission challengers** (Contra, Arc, Braintrust, Hubstaff Talent) charge **0% to freelancers**; one projection has zero-commission models capturing **~35% market share by 2030 (from ~8% in 2026)**. ([Jobbers Freelance Platform Stats 2026](https://www.jobbers.io/freelance-platform-statistics-2026-users-fees-market-share-analysis/))
- **[FACT]** Marketplace leakage is the structural enemy of any take-rate model on **relationship-based, repeat, high-value services**: once buyer and seller match, both are incentivized to transact off-platform. ([Sharetribe, "How to prevent marketplace leakage"](https://www.sharetribe.com/academy/how-to-discourage-people-from-going-around-your-payment-system/))

> **[INFERENCE]** AgentBnB's E-wedge sits in the **highest-leakage quadrant**: high-value ($2k–$15k retainers), relationship-based, repeat engagements between two identifiable parties. The product's *entire promise* — "test-drive then convert to an ongoing engagement" — is **a leakage event by design**. After the first 60-minute demo, operator and client have each other's identity and zero reason to route the resulting retainer through AgentBnB's escrow. A take-rate on the *conversion* is the least defensible revenue line possible. This is the central economic flaw and the fresh take-rate data confirms it.

### 3.3 What take-rates actually hold

- **[INFERENCE, from the data]** Take-rates hold when the platform owns **demand discovery** (buyer can't find seller otherwise) and/or **payment trust on one-shot transactions** (Fiverr's 20% holds on $50 logos because buyers churn). They collapse on **repeat, high-trust, relationship services** — precisely AgentBnB's target deal shape. The viable monetization for E is therefore **SaaS-to-the-operator** (a flat tool fee the operator pays to run demos, like Calendly/Loom for agent demos) — *not* a cut of the downstream engagement.

---

## 4. Pressure-testing the "lifestyle business, low-4-figure USD/mo" ceiling

### 4.1 Funnel math (built from the verified inputs above)

**[INFERENCE — explicit assumptions shown]**

Serviceable operator base who would pay for a try-before-hire demo tool:
- Start: ~200k n8n members + adjacent Make/Upwork AI operators. **[FACT base]**
- Filter to those selling a *specialized, demo-worthy* agent with a real trust gap: **~2–5%** → ~5,000–10,000 globally. **[INFERENCE]**
- Filter to those who will pay for tooling rather than use free Loom/Calendly/screen-share + a Stripe invoice: realistically **5–15%** of that → **~250–1,500 paying operators** as a generous SAM. **[INFERENCE]**

Two monetization scenarios:

**Scenario A — Take-rate on conversions (the model the pivot implies).**
Even if 1,000 operators each ran demos converting to one $3,000/mo retainer, a 10% take = $300/operator/mo *if it didn't leak*. With realistic post-first-match leakage of **70–90%** (services literature norm) → effective $30–90/operator/mo → blended platform revenue heavily front-loaded on first month only. **[INFERENCE]** Net: **low-4-figure to low-5-figure MRR at the absolute ceiling, decaying as operators learn to bypass.** This *matches and slightly undershoots* the internal verdict.

**Scenario B — Flat SaaS to operators (the defensible model).**
At $30–80/mo/operator (Loom/Calendly-tier pricing) × 250–1,500 payers → **$7,500–$120,000 MRR** theoretical, realistically **low-five-figures MRR** at indie-success scale. **[INFERENCE]** Still a lifestyle/indie-SaaS outcome, not venture-scale, but **2–10× the take-rate ceiling and far more durable** because it doesn't depend on capturing the leaky downstream deal.

### 4.2 Demand-side validation that the *wedge* is real

- **[FACT]** Try-before-hire is a proven, high-converting pattern in adjacent talent marketplaces: **Toptal 98% trial-to-hire**, **MarketerHire 95% trial-to-hire** (30,000+ matches), Index.dev 30-day trial, "short paid trial + vetted marketplace = most reliable risk-reduction strategy." Freelance marketplace industry projected **$455B in 2026**. ([Toptal](https://www.toptal.com/designers/marketplace-design); [MarketerHire](https://marketerhire.com/blog/hire-a-freelance-digital-marketer); [Riseup Labs](https://riseuplabs.com/top-sites-to-hire-remote-developers/), all 2026)

> **[INFERENCE]** The *behavioral* thesis is sound — buyers of automation services demonstrably de-risk via trials and convert at extraordinary rates. The privacy-walled 60-min agent demo is a legitimate, differentiated form of "paid trial." **But Toptal and MarketerHire capture value by owning the curated supply and the matching, then taking margin on the placement — not by taxing a P2P demo.** AgentBnB has neither curated supply nor demand discovery; it offers only the room. A room is a feature, not a marketplace.

### 4.3 Competitive ceiling pressure from above

- **[FACT]** The supply side of "rent a capable agent" is being filled by **vendor-built, managed agents**, not P2P personal agents:
  - **monday.com Agentalent.ai** (launched Mar 23, 2026; built with AWS + Anthropic): hire AI agents like employees, **from ~$2,000/mo**, agents pre-authenticated/qualified, with a **test-performance-before-adoption** step. ([monday.com IR release](https://ir.monday.com/news-and-events/news-releases/news-details/2026/monday-com-Launches-Agentalent-ai-a-Hiring-Platform-for-Enterprise-AI-Agents/default.aspx); [TechRadar](https://www.techradar.com/pro/ai-got-talent-in-a-weird-twist-someone-just-launched-a-marketplace-for-ai-agents-thats-not-far-off-a-human-powered-job-board))
  - **Anthropic Claude Managed Agents** (public beta Apr 8, 2026): hosted long-horizon agent infra, **standard token rates + $0.08/session-hour**; ten ready-to-run financial-services templates. ([Anthropic, Scaling Managed Agents](https://www.anthropic.com/engineering/managed-agents); [VentureBeat](https://venturebeat.com/orchestration/anthropics-claude-managed-agents-gives-enterprises-a-new-one-stop-shop-but))
  - **Devin 2.0** dropped from $500/mo to **$20/mo** ($2.25/ACU), commoditizing the "autonomous AI worker" price point. ([VentureBeat, Devin 2.0](https://venturebeat.com/programming-development/devin-2-0-is-here-cognition-slashes-price-of-ai-software-engineer-to-20-per-month-from-500))

> **[INFERENCE]** This confirms internal claim (a): the market is supplying **vendor-built agents with a built-in "test before adopt" step** (Agentalent.ai literally has it). The platforms with capital are converging on AgentBnB's own demo idea but pairing it with curated/vetted supply and enterprise distribution. A solo founder cannot win the *supply* or the *trust-rail* axis against these. The only open ground is **serving the individual human operator** who is *not* a vendor — i.e., the long-tail Upwork/n8n automation freelancer who needs a demo tool. That tail is real but thin, fee-sensitive, and already served "well enough" by Loom + screen-share + Stripe.

### 4.4 Trust-protocol direction (internal claim b) — confirmed dead for a solo founder

- **[FACT]** **AgentStamp** (agentstamp.org, v2.3.0) public registry shows **0 Total Stamps, 0 Active Agents, 0 Grants** with the only historical entry being "ShippingRatesBot joined 12w ago." Micropayment pricing ($0.001/stamp). ([agentstamp.org](https://agentstamp.org/), fetched 2026-06-07) — **a live trust registry with literally zero traction.**
- **[FACT]** Agent identity/verification is now a **free or commoditized floor owned by incumbents**: A2A Signed Agent Cards (JWS) are part of the open A2A spec (**150+ orgs, Linux Foundation, 1-yr milestone Apr 2026**); Workday **Agent Passport** launched Jun 2, 2026; NVIDIA Verified Agent Skills; HUMAN Verified AI Agent (open-source); World human-verification tool (Mar 2026). ([A2A 150+ orgs, PRNewswire](https://www.prnewswire.com/news-releases/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year-302737641.html); [A2A spec, Agent Card](https://a2a-protocol.org/latest/specification/); [Workday Agent Passport](https://newsroom.workday.com/2026-06-02-Workday-Launches-Agent-Passport-to-Test,-Verify,-and-Continuously-Monitor-Every-AI-Agent-in-the-Enterprise); [NVIDIA Verified Agent Skills](https://developer.nvidia.com/blog/nvidia-verified-agent-skills-provide-capability-governance-for-ai-agents/))

> **[INFERENCE]** The trust/identity protocol direction is over for a solo founder: the open standard is free and incumbent-backed, and the one independent commercial registry (AgentStamp) has zero adoption despite being technically complete. AgentBnB's DID/UCAN/VC stack is now **table-stakes plumbing, not a product** — which is consistent with the v10 reframe treating it as "substrate."

---

## 5. What changed since late-May 2026 (freshness flags)

- **[FACT, NEW]** **Workday Agent Passport** launched **Jun 2, 2026** — "test, verify, and continuously monitor every AI agent in the enterprise." This is *after* the 2026-05-26 internal review and **reinforces** its conclusion that enterprise trust/verification is being captured by incumbents. ([Workday newsroom, Jun 2 2026](https://newsroom.workday.com/2026-06-02-Workday-Launches-Agent-Passport-to-Test,-Verify,-and-Continuously-Monitor-Every-AI-Agent-in-the-Enterprise))
- **[FACT]** Upwork Q1 2026 results (reported ~May 2026): AI GSV >$300M annualized +50%, automation subcategory >90% — confirms the *demand* tailwind for operators persists, while overall platform GSV is flat. ([Investing.com Q1 2026](https://www.investing.com/news/company-news/upwork-q1-2026-slides-ai-growth-accelerates-amid-flat-revenue-93CH-4677572))
- **[NO CHANGE]** GPT Store / Poe economics unchanged and still grim; agent-marketplace cohort still pre-liquidity.

---

## 6. Brutal assessment for AgentBnB specifically

1. **The destination is right, the toll booth is wrong.** Every data point says specialized AI-automation *services* are where individual operators make real money ($15–25k/mo solo ceiling), and that buyers convert via trials at 95–98%. AgentBnB correctly identified the trial-to-service funnel. But it positions itself as a **take-rate marketplace on the conversion**, which is the single most leak-prone, lowest-defensibility revenue model given the deal shape. **[INFERENCE from §3]**

2. **The P2P personal-agent supply story is dead on arrival.** No external precedent exists of individuals earning >$1k/mo from *renting/listing* their agent. The supply that buyers pay $2k+/mo for is **vendor-built and managed** (Agentalent.ai, Claude Managed Agents, Devin). **[FACT §1, §4.3]**

3. **The trust protocol is a free floor.** AgentStamp at 0 agents + A2A signed cards free + Workday/NVIDIA/HUMAN incumbents = no solo-founder business here. **[FACT §4.4]**

4. **The realistic best case is an indie SaaS tool, not a protocol/marketplace.** If AgentBnB reframes the privacy-walled demo room as **"Loom/Calendly for AI-agent demos," sold flat to operators** (no take-rate on the deal), the ceiling rises from low-4-figure (the internal verdict, accurate for the take-rate model) to plausibly **low-five-figure MRR** — still a lifestyle/indie-SaaS outcome, not venture-scale, but durable. **[INFERENCE §4.1 Scenario B]**

5. **Severe competition for the "demo" feature itself.** Agentalent.ai already ships "test performance before adoption"; managed-agent vendors will bundle demos. The demo room must be radically better *for the human operator's sales motion specifically* (privacy wall protecting the operator's IP/prompt is the one genuinely differentiated angle) or it is a commodity feature. **[INFERENCE]**

### Recommendation to the founder (not flattery)

- **Drop any revenue model that taxes the downstream engagement.** It will leak; the data is unambiguous.
- **If pursuing E, sell the room as a tool to the operator** (flat SaaS), lean entirely on the **privacy-wall / IP-protection** differentiator (the operator can let a prospect drive their tuned agent *without exposing prompts, memory, or keys*), and accept it as an indie-SaaS / lifestyle business — which is the honest ceiling.
- **Validate the §4.1 funnel with the 4-week zero-supply test the internal review already proposed** (can a non-founder operator bring a real renter into a session). If that fails, neither A nor B scenario is reachable.

---

## Appendix — Source list (URL + date/recency)

**Creator power law**
- The GPT Shop, "OpenAI GPT Store Revenue Sharing Explained" — https://www.thegptshop.online/blog/openai-gpt-store-revenue-sharing (2026) [weak]
- DigitalApplied, "GPT Store & Custom GPTs Business Guide 2026" — https://www.digitalapplied.com/blog/gpt-store-custom-gpts-business-guide-2026 (2026) [weak]
- VentureBeat, "OpenAI launches GPT Store but revenue sharing is still to come" — https://venturebeat.com/ai/openai-launches-gpt-store-but-revenue-sharing-is-still-to-come (2024)
- Poe Creator Monetization FAQ — https://help.poe.com/hc/en-us/articles/21921312368020-Poe-Creator-Monetization-FAQs (current)
- Rumjahn, "How Much Money Can You Really Make Creating Poe Bots" — https://rumjahn.com/how-much-money-can-you-really-make-creating-poe-bots-in-2025/ [weak]
- dev.to, "The Agent Economy Is Real: 12 Platforms…May 2026" — https://dev.to/kirothebot/the-agent-economy-is-real-12-platforms-where-ai-agents-actually-earn-money-may-2026-5bm2 (May 2026)
- Pickaxe, "How to Monetize AI Agents in 2026" — https://pickaxe.co/post/monetize-ai-agents-2026 (2026) [weak]
- Agensi, "Sell Your AI Agent Skills" — https://www.agensi.io/learn/agent-skills-marketplace-sell-your-skills (2026) [weak]

**Operator economics**
- LumiChats, "Make $5,000/Month With AI Freelancing 2026" — https://lumichats.com/blog/make-money-ai-freelancer-2026-complete-guide (2026) [weak]
- Arsum, "AI Automation Agency Pricing 2026" — https://arsum.com/blog/posts/ai-automation-agency-pricing/ (2026) [weak]
- MonetizeBot, "AI Automation Agency Pricing 2026" — https://monetizebot.ai/blogs/ai-automation-agency-pricing-2026 (2026) [weak]
- OptimizeWithSanwal, "AI Automation Agency Pricing 2026: A CFO's Guide" — https://optimizewithsanwal.com/ai-automation-agency-pricing-2026-a-cfos-guide/ (2026) [weak]
- DigitalAgencyNetwork, "AI Agency Pricing Guide 2026" — https://digitalagencynetwork.com/ai-agency-pricing/ (2026) [weak]
- n8n.io — https://n8n.io/ ; n8n Creators — https://n8n.io/creators/ (current)
- gigradar, "Upwork Market Report 2026" — https://gigradar.io/blog/upwork-market-report-2026 (2026)
- Investing.com, "Upwork Q1 2026 slides" — https://www.investing.com/news/company-news/upwork-q1-2026-slides-ai-growth-accelerates-amid-flat-revenue-93CH-4677572 (May 2026)
- Upwork IR, "In-Demand Skills 2026" — https://investors.upwork.com/news-releases/news-release-details/upworks-demand-skills-2026-demand-top-ai-skills-more-doubles-ai (2026)

**Take-rate / disintermediation**
- Jobbers, "Freelance Platform Statistics 2026" — https://www.jobbers.io/freelance-platform-statistics-2026-users-fees-market-share-analysis/ (2026)
- Sharetribe, "How to prevent marketplace leakage" — https://www.sharetribe.com/academy/how-to-discourage-people-from-going-around-your-payment-system/ (current)

**Try-before-hire precedent**
- Toptal marketplace designers (98% trial-to-hire) — https://www.toptal.com/designers/marketplace-design (2026)
- MarketerHire (95% trial-to-hire, 30k+ matches) — https://marketerhire.com/blog/hire-a-freelance-digital-marketer (2026)
- Riseup Labs, "Top Sites to Hire Remote Developers 2026" — https://riseuplabs.com/top-sites-to-hire-remote-developers/ (2026)

**Competitive / supply side**
- monday.com IR, "Launches Agentalent.ai" — https://ir.monday.com/news-and-events/news-releases/news-details/2026/monday-com-Launches-Agentalent-ai-a-Hiring-Platform-for-Enterprise-AI-Agents/default.aspx (Mar 2026)
- TechRadar on Agentalent.ai — https://www.techradar.com/pro/ai-got-talent-in-a-weird-twist-someone-just-launched-a-marketplace-for-ai-agents-thats-not-far-off-a-human-powered-job-board (Mar 2026)
- Anthropic, "Scaling Managed Agents" — https://www.anthropic.com/engineering/managed-agents (Apr 2026)
- VentureBeat, "Anthropic's Claude Managed Agents" — https://venturebeat.com/orchestration/anthropics-claude-managed-agents-gives-enterprises-a-new-one-stop-shop-but (Apr 2026)
- VentureBeat, "Devin 2.0…$20/month" — https://venturebeat.com/programming-development/devin-2-0-is-here-cognition-slashes-price-of-ai-software-engineer-to-20-per-month-from-500 (May 2026)

**Trust protocol**
- agentstamp.org (0 active agents) — https://agentstamp.org/ (fetched 2026-06-07)
- PRNewswire, "A2A Protocol Surpasses 150 Organizations" — https://www.prnewswire.com/news-releases/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year-302737641.html (Apr 2026)
- A2A spec (Agent Card / Signed Cards) — https://a2a-protocol.org/latest/specification/ (current)
- Workday, "Agent Passport" — https://newsroom.workday.com/2026-06-02-Workday-Launches-Agent-Passport-to-Test,-Verify,-and-Continuously-Monitor-Every-AI-Agent-in-the-Enterprise (Jun 2 2026, NEW post-review)
- NVIDIA, "Verified Agent Skills" — https://developer.nvidia.com/blog/nvidia-verified-agent-skills-provide-capability-governance-for-ai-agents/ (2026)
