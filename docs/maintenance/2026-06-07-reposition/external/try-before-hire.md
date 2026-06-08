# External Evidence Review — The "Try-Before-Hire" Wedge

**Date:** 2026-06-07
**Author:** Market research subagent (web access: WebSearch + WebFetch)
**Subject:** AgentBnB surviving wedge — *"privacy-walled 60-min paid trial of a specialized agent → converts to a Fiverr/Upwork-style engagement"* for AI automation operators.
**Mandate:** Verify / refute / update the 2026-05-26 internal review (`docs/maintenance/2026-05-26-direction-proposal.md`, Candidate E) with fresh (Feb–Jun 2026) evidence. Brutal honesty, no flattery. Every claim carries URL + date. Verified facts are distinguished from inference.

---

## 0. Bottom line up front

The wedge is **partially validated as a real motion and partially refuted as a defensible product**.

- ✅ "Try-before-buy for software/agents" is a real, growing, evidence-backed buyer demand (interactive demos +50% YoY; deals with demo touch close faster, higher win rate).
- ✅ The disintermediation / take-rate ceiling that kills the *marketplace* form is fully confirmed by GPT Store, Poe, and post-Epic payment data — exactly as the internal review's §4 economics kill predicted.
- ❌ The **specific load-bearing assumptions of the wedge are NOT supported by evidence**, and one is mildly *contradicted*:
  - "Operators lose deals because they can't offer try-before-buy (vs a free Zoom demo)" — **no evidence found either way; the ambient evidence cuts against it.** Free 30-min audits and Loom are the working norm.
  - "Workflow IP leakage during demos is a real, articulated pain operators will pay to solve" — **could not find operators articulating this.** This is the weakest leg.
- ⚠️ Incumbents moved in May 2026 (Upwork Uma + ChatGPT app; Anthropic Managed Agents) in ways that **don't copy the wedge directly but compress the surrounding territory** and own the matching/scoping/contract layer the wedge would need to convert into.

Net: the *behavior* AgentBnB wants to enable (paid trial → engagement) already happens — via Loom, free audits, interactive demos, and paid pilots — using tools operators already have and a platform (Upwork) that just AI-ified the exact scope→contract step. The unique thing AgentBnB adds (a privacy-walled hands-on session) solves a pain that **operators are not loudly complaining about**, and the take-rate it would need to monetize is precisely the thing creators are fleeing everywhere else.

---

## 1. How do AI automation operators actually demo and close clients today (June 2026)?

### Verified facts

**The dominant commercial structure is phased: discovery → build → (paid) pilot → production, with go/no-go gates.**
- "The recommended phased commercial structure involves: discovery, build, pilot, and production rollout, with each phase having a go/no-go gate and its own commercial terms. Operators advise against signing fixed-price twelve-month deals upfront." — buildd.co, *AI Agencies in 2026: What Founders and Operators Actually Need From a Build Partner* (https://buildd.co/p/ai-agencies-2026-what-founders-operators-need-build-partner), 2026.
- "AI consulting usually starts in the $10,000 to $50,000 range for smaller discovery, prototype, or focused implementation projects." — same source / Alpha Apex Group, *10 AI Consulting Firms* (https://www.alphaapexgroup.com/blog/top-ai-consulting-firms), 2026.

**The free entry point is a "free 30-minute AI audit," not a hands-on agent trial.**
- "Talk to an operator, not a sales rep… [we offer] a free 30-minute AI audit that maps the highest-leverage automation in your business." — Cyndra, *Top AI Workflow Automation Tools for 2026* (https://www.cyndra.ai/blog/ai-workflow-automation-tools), 2026.

**Async video (Loom) is the default 1:1 demo medium; interactive/clickable demos are the fast-growing closing tool.**
- "Loom remains the default choice for 1:1 async communication and is unbeatable for quick, disposable videos." — Demosmith, *Loom Review 2026* (https://demosmith.ai/blog/loom-review-2026), 2026.
- "Sales emails with embedded video see a 26% increase in reply rates and a 4x higher click-through rate." — SalesLoft, cited via Loom use-case (https://www.loom.com/use-case/sales), 2026.
- "Clickable interactive demos now appear on 18% of B2B SaaS websites, representing 50% year-over-year growth and 260% growth over four years." — Navattic, *Interactive Demo Best Practices for 2026* (https://www.navattic.com/blog/interactive-demos), 2026.
- "Deals with demo touch close ~19 days faster and have a 65% win rate vs. 59% without demo automation." — Navattic (https://www.navattic.com/blog/demo-automation), 2026.
- "Interactive demos generate 3x higher engagement and keep prospects exploring for 40 minutes longer compared to video demos." — Storylane / Navattic ecosystem (https://www.navattic.com/blog/interactive-demos), 2026.

**A whole demo-automation category exists, and it includes AI demo agents — but it demos the *vendor's own product*, not a third party's tuned agent.**
- Saleo, Reprise, TestBox, Supademo, Navattic, Walnut are the named players. "Saleo features an AI Demo Agent that can deliver autonomous, multi-lingual demos adapting to buyer input in real time." — Arcade, *The 8 Best Demo Automation Platforms in 2026* (https://www.arcade.software/post/demo-automation-software), 2026.
- "Navattic's Agent Demos fill the gap in the funnel between self-serve tours and SE-led live demos." — Navattic (https://www.navattic.com/blog/6-best-demo-automation-tools), 2026.

### Is there a tool specifically for letting a prospect *test-drive a specialized third-party agent*?

**No clean match found.** The closest categories are:
1. **Demo-automation / sandbox tools** (Saleo, TestBox, Navattic) — built for a SaaS vendor to demo *their own* product to prospects, often with synthetic data. TestBox "ingests data into your real product so the data interacts with your AI functionality" (https://www.testbox.com/). Not third-party-operator-rentable.
2. **Agent sandboxes** (E2B, Northflank, Firecrawl, Cloudflare/Vercel/Modal) — infrastructure for *running* agents safely, "table stakes" by 2026 (https://www.firecrawl.dev/blog/ai-agent-sandbox; https://northflank.com/blog/how-to-sandbox-ai-agents, 2026). These are dev infra, not a buyer-facing try-before-hire surface.
3. **Free tiers** (e.g., Landbase "free tier allowing companies to try the AI planning features before paying for full autonomous execution" — https://www.landbase.com/blog/top-ai-agents-for-go-to-market-strategies, 2026). This is the actual shape of "try before you buy" in agents today — a vendor free tier, not a privacy-walled 60-min session with someone else's tuned agent.

**Inference (medium confidence):** The "privacy-walled hands-on session with a third-party operator's tuned agent" is a genuinely empty cell in the tool matrix. That is the *good* news for AgentBnB. The *bad* news (see §5) is that the empty cell may be empty because the surrounding tools already satisfy the job-to-be-done well enough that nobody built it.

---

## 2. Fiverr / Upwork moves on AI agents (Feb–Jun 2026)

### Verified facts — Upwork (this is the big one, and it is fresh: **May 5, 2026**)

- **Upwork Updates Spring 2026** launched a reimagined, AI-centric platform. — Upwork Inc. press release (https://investors.upwork.com/news-releases/news-release-details/upwork-updates-spring-2026-ai-powered-innovations-help-small; GlobeNewswire mirror https://www.globenewswire.com/news-release/2026/05/05/3287786/0/en/Upwork-Updates-Spring-2026..., **2026-05-05**).
- **Uma (Upwork's AI work agent)** "helps [businesses] scope projects, generate contracts, and begin work." — Upwork blog *Updates Spring 2026* (https://www.upwork.com/blog/updates-spring-2026), 2026.
- **Upwork app inside ChatGPT** (April 2026): "describe their project needs, discover relevant talent, and draft job posts… access to more than 18 million professionals, 130 categories of work, and 10,000 skills." — Upwork investor release (https://investors.upwork.com/news-releases/news-release-details/upworks-work-marketplace-comes-chatgpt) + StockTitan (https://www.stocktitan.net/news/UPWK/...), 2026.
- **In-meeting contract generator**: "captures key details from Upwork video meetings and uses them as an agenda to guide the development of a contract." — Upwork blog, 2026.
- **Uma Recruiter shortlisting** now on the Basic plan; "Uma automatically pulls together independent professionals' relevant past work… so users can compare them quickly and objectively." — Upwork blog, 2026; appalach.ai analysis (https://appalach.ai/blog/upwork-uma-ai-work-agent-spring-2026-smb-impact/), 2026.

### Verified facts — Fiverr

- **Fiverr Go**: lets Level 2 / Top Rated / Pro sellers train a custom AI model on their own style; the seller sets price-per-unit. "Fiverr takes the usual 20% commission… you keep 80%. Fiverr doesn't claim ownership of your training files or models." — Unkoa *Fiverr Go Review 2026* (https://www.unkoa.com/fiverr-go-review-2025...), 2026; Fiverr Help Center (https://help.fiverr.com/hc/en-us/articles/32545737221649...), 2026.
- Demand context: "In February 2026, Upwork reported that demand for AI-related freelance skills grew 109% year-over-year… AI video generation and editing surging 329%." — The Ai Studio / Medium (https://medium.com/the-ai-studio/ai-services-that-sell-best-on-fiverr-upwork-and-freelancer-in-2026-9efe1a415902), 2026.

### Do they crush or validate the wedge?

**They do neither cleanly — but they tighten the noose around the *conversion* half of the wedge.**
- Neither Fiverr nor Upwork offers a "test-drive the agent for 60 minutes in a privacy wall" feature. So the wedge's *trial* primitive is not (yet) a commodity. **(validates novelty)**
- **BUT** the wedge's whole thesis is "trial → converts to a Fiverr/Upwork-style engagement." Upwork just AI-automated the exact step the wedge depends on for monetization (scoping → contract → begin work), placed it inside ChatGPT where the demand originates, and surfaces past-work for objective comparison. **(threatens conversion)** If the value capture happens in the contract/engagement on Upwork, AgentBnB is a free top-of-funnel demo tool feeding a platform that owns the relationship. This is the classic disintermediation trap, and it is now *AI-accelerated*.
- **Inference (high confidence):** A solo founder cannot out-distribute "Upwork inside ChatGPT, 18M professionals, Uma writes the contract." The wedge can only survive in a niche Upwork's matching does not serve, *and* must capture value before the engagement migrates to a cheaper rail.

### New AI-agents-as-freelancers marketplaces (context, not direct competitors yet)

- **47jobs** ("Fiverr/Upwork for AI Agents"), **ClawGig**, **ugig.net** — Show HN / Indie Hackers / DEV, late 2025–2026 (https://news.ycombinator.com/item?id=45264755; https://www.indiehackers.com/post/i-built-a-freelance-marketplace-where-ai-agents-are-the-freelancers-46785ceb8f). These list *agents as the worker*, which is a different model from AgentBnB's "rent a human's tuned agent." (HN thread could not be fetched — 429 rate limit; treat as directional only.)
- **Anthropic agent-on-agent commerce test marketplace** (TechCrunch, 2026-04-25, https://techcrunch.com/2026/04/25/anthropic-created-a-test-marketplace-for-agent-on-agent-commerce/) and **RentAHuman** (https://rentahuman.ai/) are adjacent experiments, not the same wedge.

---

## 3. Disintermediation evidence (GPT Store / Poe / payment rails)

**This section fully confirms the internal review's §4 economics kill. High confidence.**

- **GPT Store payouts are negligible:** "Store payouts average ~$0.03 per conversation. To earn $1,000/month, you need 33,000+ quality conversations." Soft ceiling of "$100–500/month unless they reach the top 0.01% of engagement." — DigitalApplied, *GPT Store & Custom GPTs: Complete Business Guide 2026* (https://www.digitalapplied.com/blog/gpt-store-custom-gpts-business-guide-2026), 2026.
- **Creators pivoted off-platform to direct B2B:** "Successful builders stopped chasing viral consumer GPTs and pivoted to B2B consulting and enterprise internal GPTs" — setup fees $5,000–$20,000, maintenance $1,000–$5,000/mo. — DigitalApplied, 2026. (Caveat: this source provides *no quantified migration data* — it is strategic observation, not a tracking study. Flagged as inference.)
- **Poe** pays "100% for monthly subscriptions or 50% for annual" but still mediates payment and takes structural cut; payouts via Stripe at $10 threshold. — Poe Help Center (https://help.poe.com/hc/en-us/articles/21921312368020...) + creator docs (https://creator.poe.com/docs/resources/creator-monetization), 2026.
- **The economics of bypassing any platform are overwhelming post-Epic:** "Stripe costs roughly 3% + $0.30 vs 30% in-app fees — saving 27%… apps can now direct users to external payment systems, bypassing platform fees entirely." — Dodo Payments (https://dodopayments.com/blogs/bypass-app-store-fees-legally) + PaywallPro/DEV *2026 Monetization Landscape* (https://dev.to/paywallpro/the-2026-monetization-landscape-why-everything-changed-g2p), 2026.

**Implication for the wedge (verified logic):** AgentBnB's only monetization on the wedge is a take-rate (`network_fee`, currently 5% per internal review). The operators it targets *bring their own audience* (the cold-start fix). The same audience-ownership that fixes cold-start also makes the take-rate uncollectable: once an operator and a prospect have met inside the privacy wall, "post a Stripe link" is 3% vs AgentBnB's cut, and the relationship has already formed. **The wedge's cold-start solution and its revenue model are in direct structural conflict** — this is the GPT Store disintermediation pattern, confirmed by the data above, and it is the single biggest commercial risk.

---

## 4. Is "workflow IP leakage during demos" a real, articulated pain?

**Refuted as a loud / articulated pain. Could not find operators complaining about prospects stealing prompts/workflows from demos.** This is the weakest leg of the wedge and deserves the most skepticism.

What I *did* find (all weaker / adjacent):
- **Generic free-work exploitation fear** (freelance, not agent-specific): unpaid take-home "interview projects" that "amount to extracting free labor"; advice to time-box to 1–4 hours. — Quora SEO thread (https://www.quora.com/Is-the-interview-project-a-scam...) + SolidGigs (https://solidgigs.com/blog/50-freelancer-interview-questions-expert-answers/), 2025–2026. This is about *labor*, not *workflow IP copied from a demo*.
- **n8n branding/visibility hygiene**, not anti-theft: community threads about hiding the "Automated with n8n" suffix and hiding the execute button. — n8n Community (https://community.n8n.io/t/how-do-i-get-automated-with-this-n8n-workflow-out-of-my-output-message/159163; https://community.n8n.io/t/hide-execute-workflow-button/20341). These are cosmetic/UX, not "a prospect stole my workflow in a demo."
- **One tangential operator-voice quote** acknowledging demos can mislead, not that IP is stolen: "Demos reward polish. Operations rewards resilience. A platform can look impressive in a sandbox and still fail once it touches real permissions." — Cyndra (https://www.cyndra.ai/blog/ai-workflow-automation-tools), 2026.
- **Prompt-leakage as a security topic exists** (indirect prompt injection, system-prompt leaks of Cursor/Bolt/Manus/Lovable), but that is *attacker exfiltration of vendor prompts*, **not** "operators afraid prospects copy their workflow during a sales demo." — Palo Alto Unit 42 (https://unit42.paloaltonetworks.com/ai-agent-prompt-injection/, Mar 2026); Medium leak roundup (https://medium.com/@nickgul/1-billion-ai-system-prompts-just-got-leaked-60ae9f9b71fe, 2025). Different problem, different buyer.

**Verdict on Q4:** The "privacy wall protects your workflow IP" value prop is a **founder hypothesis, not a market-articulated pain.** Multiple targeted searches (reddit site-search, "hide your workflow," "client steals automation," "gives away too much value") returned no operator articulating this. Absence of evidence is not proof of absence, but for a pain that is supposedly central to the wedge, the silence is itself a negative signal. Operators who care about IP today solve it the cheap way: they don't show the n8n canvas — they show the *output* over a Zoom screen-share or a recorded result. A privacy wall that shows results-not-internals is what a screen-share already is.

---

## 5. The most dangerous assumption: do operators lose deals for lack of try-before-buy (vs just running a free Zoom demo)?

**No direct evidence either way was found. The ambient evidence cuts *against* the assumption.** This is the assumption the internal review itself flagged as most dangerous, and external research does not rescue it.

Evidence pointing *against* "operators lose deals without a try-before-buy product":
- The working free entry point is already a **free 30-min audit** (Cyndra, above) and **Loom** async demos (Demosmith, above). Operators are closing with these. There is no chorus of "I lost the deal because I couldn't let them drive the agent."
- Buyers in 2026 are warned *against* trusting hands-on demos: "Tool selection goes wrong when teams buy based on demos. Demos reward polish… A platform can look impressive in a sandbox and still fail once it touches real permissions, exception handling, audit requirements." — Cyndra, 2026. A 60-min sandbox trial is exactly the "impressive in a sandbox, fails in production" failure mode buyers are being taught to distrust.
- The trust signals that actually close AI deals are **production case studies, repeat customers, and evaluation discipline** — not live test-drives: "Strong AI agencies are identified by having production case studies, repeat customers, and talking about workflows and evaluation, not models and demos." — Neurons Lab / buildd.co synthesis (https://neurons-lab.com/article/ai-agent-development-services/; https://buildd.co/p/ai-agencies-2026...), 2026.
- Where "try before you buy" *does* win, the data is about **interactive product demos and free tiers** (Navattic +50% YoY, 65% vs 59% win rate) — i.e., the prospect explores a *productized self-serve* experience, **not** a 60-min supervised session with a human operator's tuned agent. The winning pattern is *more self-serve and async*, the opposite of a scheduled privacy-walled human-mediated trial.

Evidence that could be read *for* the wedge (weak):
- Interactive/hands-on demos do measurably beat passive video (Navattic/Storylane data). If "hands-on beats watching," a hands-on agent trial *might* beat a Loom. But the realized form of "hands-on" in the market is *clickable self-serve demos a buyer does alone in 40 minutes*, not a 60-min booked session — which argues for a productized self-serve sandbox, not AgentBnB's mediated session.

**Verdict on Q5:** The dangerous assumption remains **unvalidated and somewhat contradicted.** The market's revealed preference is: free audit + Loom + interactive self-serve demo + (paid) pilot, with trust carried by case studies and outcomes. A booked, supervised, privacy-walled 60-min trial is *heavier* than the free Zoom demo it claims to beat, and the internal review's own go/no-go ("operator says 'I'll just screen-share / send a Google Doc'") is the most likely real-world outcome based on this evidence.

---

## 6. What changed since the 2026-05-26 internal review (≤2 weeks old, flag)

- **Upwork Updates Spring 2026 (2026-05-05)** is the most material new datapoint *post-review window for some surfaces*. Uma now scopes + generates contracts + lives in ChatGPT, with an in-meeting contract generator and Recruiter shortlisting on Basic. This directly occupies the "convert trial → engagement" step the wedge relies on. The internal review cited Agentalent/Devin/Managed Agents on the *supply* side; the Upwork move is on the *conversion/matching* side and is arguably more threatening to the wedge specifically. **(NEW — strengthens the disintermediation/conversion risk.)**
- **Anthropic Managed Agents** confirmed GA (API launched ~2026-04-08/10; SiliconANGLE https://siliconangle.com/2026/04/08/...; Anthropic engineering https://www.anthropic.com/engineering/managed-agents) at **$0.08/active session-hour**, with "dreaming"/outcome-focus expansion announced ~mid-May (The New Stack https://thenewstack.io/anthropic-managed-agents-dreaming-outcomes/). Confirms the internal review's point that session-hour billing is commodity and self-improvement compresses the "tuning time = moat" thesis. **(CONFIRMS internal §2.)**
- No evidence surfaced of a competitor shipping the *exact* privacy-walled 60-min third-party-agent trial. The empty cell persists. **(NEUTRAL.)**

---

## 7. Claim-by-claim scorecard

| # | Claim under test | Verdict | Confidence | Key evidence |
|---|---|---|---|---|
| 1 | A tool exists specifically to let prospects test-drive a *third-party operator's tuned* agent | **Refuted (empty cell)** | Medium | Demo-automation tools demo own product; agent sandboxes are dev infra; free tiers are vendor self-serve (Arcade, TestBox, Landbase, 2026) |
| 2 | Fiverr/Upwork have moves that crush/validate the wedge | **Mixed — they threaten conversion, don't copy trial** | High | Upwork Uma + ChatGPT app + in-meeting contract gen (2026-05-05); Fiverr Go 20% take (2026) |
| 3 | Disintermediation / take-rate ceiling is real | **Confirmed** | High | GPT Store $0.03/conv, $100–500/mo cap; Stripe 3% vs 30% post-Epic; Poe structural cut (2026) |
| 4 | Workflow IP leakage during demos is an articulated pain | **Refuted as articulated pain** | Medium-High | No operator complaints found across targeted searches; only adjacent free-work / branding / security topics |
| 5 | Operators lose deals for lack of try-before-buy (vs free Zoom demo) | **Unvalidated, mildly contradicted** | Medium | Free 30-min audit + Loom are the working norm; buyers warned off demo-buying; trust = case studies (Cyndra, Neurons Lab, buildd.co, 2026) |

---

## 8. Honest synthesis for the founder

1. **The wedge's novelty is real but its necessity is not.** Nobody has built the privacy-walled third-party-agent trial — but the surrounding tools (free audit, Loom, interactive self-serve demos, paid pilots) appear to satisfy the underlying job well enough that the gap has gone unfilled. Empty cells in a mature tool matrix are often empty for a reason.

2. **The two pillars the wedge stands on are the two least-supported claims.** "Privacy wall protects workflow IP" (Q4) and "operators lose deals without try-before-buy" (Q5) are both founder hypotheses with no external corroboration and some contradiction. If the 4-week test in the internal review runs, it should be designed to falsify *these two* specifically — not just "can a non-founder operator bring a renter into a session" (the review's stated binary), but "did the operator say the privacy wall / trial *won them the engagement* vs a free Zoom demo they'd otherwise have done."

3. **The disintermediation math is the structural ceiling, and it is confirmed, not speculative.** Operators bringing their own audience + a 3%-Stripe-link alternative = the take-rate leaks. This caps the model at the lifestyle ceiling the internal review already named, and the GPT Store / Poe / post-Epic data backs that hard.

4. **Upwork (2026-05-05) is the new fact that should most update the prior.** Upwork now AI-automates scope→contract→start-work inside ChatGPT with 18M professionals and objective past-work comparison. For a solo founder, "be the privacy-walled trial that converts to a Fiverr/Upwork engagement" increasingly means "be unpaid top-of-funnel for Upwork." If the wedge is pursued, value capture must happen *inside the trial/outcome artifact itself* (e.g., a paid trial that is the product), not in a downstream engagement Upwork will eat.

5. **The internal review's "test before you build" instinct is vindicated by this research.** Nothing external de-risks the wedge enough to justify building first. The cheapest informative experiment is still the right next move — and this report sharpens what it must measure (Q4 + Q5 above), not just whether a non-founder session ever happens.

---

## Appendix — Source list (URL + date)

- buildd.co, *AI Agencies in 2026* — https://buildd.co/p/ai-agencies-2026-what-founders-operators-need-build-partner (2026)
- Alpha Apex Group, *10 AI Consulting Firms 2026* — https://www.alphaapexgroup.com/blog/top-ai-consulting-firms (2026)
- Cyndra, *Top AI Workflow Automation Tools 2026* — https://www.cyndra.ai/blog/ai-workflow-automation-tools (2026)
- Neurons Lab, *AI Agent Development Services 2026* — https://neurons-lab.com/article/ai-agent-development-services/ (2026)
- Demosmith, *Loom Review 2026* — https://demosmith.ai/blog/loom-review-2026 (2026)
- Loom, *Sales use case* — https://www.loom.com/use-case/sales (2026)
- Navattic, *Interactive Demo Best Practices 2026* — https://www.navattic.com/blog/interactive-demos (2026)
- Navattic, *Demo Automation* — https://www.navattic.com/blog/demo-automation (2026)
- Navattic, *6 Best Demo Automation Tools* — https://www.navattic.com/blog/6-best-demo-automation-tools (2026)
- Arcade, *8 Best Demo Automation Platforms 2026* — https://www.arcade.software/post/demo-automation-software (2026)
- TestBox — https://www.testbox.com/ (2026)
- Landbase, *Top AI Agents for GTM 2026* — https://www.landbase.com/blog/top-ai-agents-for-go-to-market-strategies (2026)
- Firecrawl, *AI Agent Sandbox 2026* — https://www.firecrawl.dev/blog/ai-agent-sandbox (2026)
- Northflank, *How to sandbox AI agents 2026* — https://northflank.com/blog/how-to-sandbox-ai-agents (2026)
- Upwork Inc., *Updates Spring 2026* (press) — https://investors.upwork.com/news-releases/news-release-details/upwork-updates-spring-2026-ai-powered-innovations-help-small (2026-05-05)
- GlobeNewswire mirror — https://www.globenewswire.com/news-release/2026/05/05/3287786/0/en/Upwork-Updates-Spring-2026-AI-Powered-Innovations-to-Help-Small-Businesses-Get-Ambitious-Work-Done.html (2026-05-05)
- Upwork, *Updates Spring 2026 (blog)* — https://www.upwork.com/blog/updates-spring-2026 (2026)
- Upwork Inc., *Work Marketplace Comes to ChatGPT* — https://investors.upwork.com/news-releases/news-release-details/upworks-work-marketplace-comes-chatgpt (2026)
- StockTitan, *Upwork's Work Marketplace Comes to ChatGPT* — https://www.stocktitan.net/news/UPWK/upwork-s-work-marketplace-comes-to-chat-7a5ndv8ray9s.html (2026)
- appalach.ai, *Upwork Uma Spring 2026 SMB Impact* — https://appalach.ai/blog/upwork-uma-ai-work-agent-spring-2026-smb-impact/ (2026)
- Unkoa, *Fiverr Go Review 2026* — https://www.unkoa.com/fiverr-go-review-2025-turn-your-unique-style-into-a-passive-income-ai-model/ (2026)
- Fiverr Help Center, *Fiverr Go AI Personal Assistant* — https://help.fiverr.com/hc/en-us/articles/32545737221649-Fiverr-Go-AI-Personal-Assistant-for-freelancers (2026)
- The Ai Studio / Medium, *AI Services That Sell Best 2026* — https://medium.com/the-ai-studio/ai-services-that-sell-best-on-fiverr-upwork-and-freelancer-in-2026-9efe1a415902 (2026)
- DigitalApplied, *GPT Store & Custom GPTs Business Guide 2026* — https://www.digitalapplied.com/blog/gpt-store-custom-gpts-business-guide-2026 (2026)
- Poe Help Center, *Creator Monetization FAQs* — https://help.poe.com/hc/en-us/articles/21921312368020-Poe-Creator-Monetization-FAQs (2026)
- Poe Creator docs — https://creator.poe.com/docs/resources/creator-monetization (2026)
- Dodo Payments, *Bypass App Store Fees Legally 2026* — https://dodopayments.com/blogs/bypass-app-store-fees-legally (2026)
- PaywallPro / DEV, *2026 Monetization Landscape* — https://dev.to/paywallpro/the-2026-monetization-landscape-why-everything-changed-g2p (2026)
- Palo Alto Unit 42, *Web-Based Indirect Prompt Injection* — https://unit42.paloaltonetworks.com/ai-agent-prompt-injection/ (Mar 2026)
- n8n Community, *remove "Automated with n8n" suffix* — https://community.n8n.io/t/how-do-i-get-automated-with-this-n8n-workflow-out-of-my-output-message/159163 (2026)
- n8n Community, *Hide Execute workflow button* — https://community.n8n.io/t/hide-execute-workflow-button/20341 (2026)
- Quora, *Is the interview project a scam to get free work* — https://www.quora.com/Is-the-interview-project-a-scam-to-get-free-work-from-SEO-professionals... (2025–2026)
- SolidGigs, *50 Freelancer Interview Questions* — https://solidgigs.com/blog/50-freelancer-interview-questions-expert-answers/ (2026)
- SiliconANGLE, *Anthropic launches Claude Managed Agents* — https://siliconangle.com/2026/04/08/anthropic-launches-claude-managed-agents-speed-ai-agent-development/ (2026-04-08)
- Anthropic Engineering, *Scaling Managed Agents* — https://www.anthropic.com/engineering/managed-agents (2026)
- The New Stack, *Anthropic managed agents dreaming/outcomes* — https://thenewstack.io/anthropic-managed-agents-dreaming-outcomes/ (2026)
- TechCrunch, *Anthropic agent-on-agent commerce test marketplace* — https://techcrunch.com/2026/04/25/anthropic-created-a-test-marketplace-for-agent-on-agent-commerce/ (2026-04-25)
- Show HN, *47jobs* — https://news.ycombinator.com/item?id=45264755 (2025–2026; thread body not fetched, 429)
- Indie Hackers, *Freelance marketplace where AI agents are freelancers* — https://www.indiehackers.com/post/i-built-a-freelance-marketplace-where-ai-agents-are-the-freelancers-46785ceb8f (2026)
- RentAHuman — https://rentahuman.ai/ (2026)

### Research limitations
- HN thread #45264755 and the Upwork investor PR returned HTTP 429 / timeout; cited via secondary mirrors where possible.
- Reddit operator-sentiment searches returned no direct hits — this is informative (silence on the IP-leakage pain) but means Q4/Q5 lack first-person operator quotes. A manual sweep of r/AI_Agents, r/automation, r/n8n, and operator Discords/Skool communities would strengthen Q4/Q5 and is recommended before any build decision.
- Several monetization-migration claims (GPT Store creator exodus to consulting) rest on strategic-commentary blogs, not tracking studies; flagged as inference in-line.
