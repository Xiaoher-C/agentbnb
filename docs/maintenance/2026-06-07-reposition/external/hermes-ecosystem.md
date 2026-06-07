# Hermes + OpenClaw Ecosystem Status — June 2026

**Date**: 2026-06-07
**Author**: External market research subagent (web + GitHub API evidence)
**Purpose**: Verify/refute/update the 2026-05-26 internal review claims as they relate to the Hermes-plugin supply bet, and assess whether "Hermes plugin = canonical supply path, upstream PR = distribution" is still the right bet.
**Method note**: All GitHub numbers below were pulled live via `gh api` on 2026-06-07 and are exact. Web-sourced figures (token volumes, user counts) are third-party reported and marked as such.

---

## TL;DR

- **Hermes-agent is a runaway success** (185k stars, weekly releases, #1 agent by daily tokens on OpenRouter per third-party reporting) — picking the Hermes ecosystem was directionally right.
- **"Upstream PR = distribution" is dead on arrival.** The repo's own CONTRIBUTING.md routes third-party integrations *out of tree*; a near-identical marketplace integration (TaskMarket) was closed by the maintainer in one day in March 2026; the open-PR queue is 12,350 deep; ~74% of merges are maintainer-authored "salvages." No AgentBnB PR has been submitted, and none should be — in its current form it would be rejected on at least three explicit policies.
- **The viable Hermes path exists but is different**: standalone plugin repo installed via `hermes plugins install owner/repo` (Git-based, no central registry), disabled-by-default with explicit user opt-in. AgentBnB's plugin manifest does not currently conform to the documented schema (`type: platform_adapter` is not a valid `kind`).
- **No observable demand anywhere for renting a stranger's tuned agent by the hour.** What demonstrably monetizes in these communities: selling skills/personas/workflow bundles (Remote OpenClaw marketplace, HermesHub with x402/Stripe), and selling *setup + retainer services* on Fiverr/Upwork ($20–$600 setups, $50–$200/mo). The "operator economy" is real; the rental primitive is not.
- **New since the 2026-05-26 review**: Hermes Desktop (June 2) ships native sign-in to a *remote* Hermes gateway ("your homelab… a teammate's server") over OAuth/username-password — upstream is commoditizing the technical substrate of "use someone else's agent remotely," narrowing AgentBnB's defensible surface to escrow/discovery/outcomes, not the session room itself.

---

## 1. nousresearch/hermes-agent — repo status (verified via GitHub API, 2026-06-07)

### Scale and cadence

| Metric | Value | Source |
|---|---|---|
| Stars | **185,049** | `gh repo view`, 2026-06-07 |
| Forks | 31,787 | same |
| Created | 2025-07-22; public releases began 2026-03-12 (v0.2.0) | same; releases list |
| Releases | 17 tagged releases between 2026-03-12 and 2026-06-05 — **roughly weekly** | `gh release list`, 2026-06-07 |
| Latest | v0.16.0 "The Surface Release" (2026-06-05): 874 commits, 542 merged PRs, 170 community contributors in ~1 week | [release notes](https://github.com/NousResearch/hermes-agent/releases/tag/v2026.6.5) |
| Open PRs | **12,350** | GitHub search API, 2026-06-07 |
| PRs merged last 30 days | 2,012 | same |
| PRs closed *unmerged* last 30 days | 6,177 | same |
| Merged PRs authored by maintainer `teknium1` (last 30 days) | **1,486 of 2,012 (~74%)** | same |

### Do they merge community plugins? The honest answer: rarely directly

- Of 30 most-recent merged plugin-labelled PRs, **virtually all were authored by `teknium1`**, many explicitly titled "salvage of #NNNNN" — the maintainer re-lands community work himself rather than merging third-party branches (verified via `gh pr list --search "plugin"`, 2026-06-07).
- Direct third-party merges do happen (526 in 30 days) but are concentrated in a small set of trusted regulars (`OutThisLife`, `helix4u`, `kshitijk4poor`, `alt-glitch`, `benbarclay`) doing bug fixes and desktop/UX work — not new external-service integrations.
- **Precedent directly on point**: PR [#1581](https://github.com/NousResearch/hermes-agent/pull/1581) (TaskMarket — "decentralized marketplace where AI agents earn USDC") was **closed by teknium1 on 2026-03-17, one day after filing**, with reasoning that maps 1:1 onto AgentBnB: external CLI/keystore prerequisites "don't exist on users' systems, and TaskMarket itself … is still early-stage." Sibling PRs #1584 and #1607 (x402 bundle) were also closed. (Verified via `gh pr view 1581`, 2026-06-07.)
- Marketplace-flavored third-party PRs (#7522 claude-marketplace, #15261 SkillHub, #24588 APM, #17546 skills-marketplace publishing) are all sitting **open and unmerged** since April–May 2026 (GitHub search, 2026-06-07).
- **Zero mentions of "agentbnb"** anywhere in hermes-agent PRs/issues (GitHub search, 2026-06-07). The launch-checklist item "Hermes upstream PR submission" has not happened.

### Explicit upstream policies that would block an AgentBnB in-tree PR (CONTRIBUTING.md, read 2026-06-07)

1. **Contribution priorities** rank new integrations last; "New tools — rarely needed."
2. **Out-of-tree precedent codified**: "We are no longer accepting new memory providers into this repo … publish it as a standalone plugin repo that users install into `~/.hermes/plugins/` (or via a pip entry point). PRs that add a new directory … will be closed." This is the maintainers' stated direction for *every* high-volume plugin category — "a coupling-and-maintenance decision."
3. **Dependency policy**: "Every new PyPI dependency in a PR must have a `<next_major` upper bound. PRs adding unbounded `>=X.Y.Z` specs will be rejected." AgentBnB's `hermes-plugin/pyproject.toml` deliberately uses "pinned floor, not ceiling" (`httpx >= 0.27`, etc.) — non-compliant as written.
4. Platform adapter guide ([adding-platform-adapters](https://hermes-agent.nousresearch.com/docs/developer-guide/adding-platform-adapters)): "**Plugin (recommended for community/third-party)**: Drop a plugin directory into `~/.hermes/plugins/` — zero core code changes needed." Built-in path = "modify 20+ files," reserved in practice for maintainer-driven migrations.

### Plugin ecosystem and conventions (verified)

- **Bundled plugins** (`plugins/`): 18 categories; `plugins/platforms/` holds 9 channel adapters (discord, google_chat, homeassistant, irc, line, mattermost, ntfy, simplex, teams) — all landed via maintainer migrations.
- **Third-party install**: `hermes plugins install owner/repo` (installs from **Git** — there is *no central plugin registry*), or pip entry-points (`hermes_agent.plugins`), or `~/.hermes/plugins/` drop-in, or Nix. ([plugins docs](https://hermes-agent.nousresearch.com/docs/user-guide/features/plugins), repo file read 2026-06-07)
- **Trust gate**: third-party plugins are **disabled by default** — "discovery finds them … but nothing with hooks or tools loads until you add the plugin's name to `plugins.enabled`… This stops third-party code from running without your explicit consent." Install prompt defaults to **No**. User-installed *platform adapters* specifically require explicit opt-in.
- **Manifest schema**: loader accepts `kind` ∈ {`standalone`, `backend`, `exclusive`, `platform`, `model-provider`} (`hermes_cli/plugins.py`, read 2026-06-07). Platform adapter docs specify `kind: platform`, `requires_env`/`optional_env` blocks, and a `register()` entry point in `adapter.py` extending `gateway/platforms/base.py:BasePlatformAdapter`.
  - **AgentBnB drift (verified locally)**: `hermes-plugin/plugin.yaml` declares `type: platform_adapter` (not a valid field/value), an `entry:` class path instead of `register()`, and a bespoke `commands:`/`config:` shape. The plugin likely does not load as a platform adapter under the current loader without rework. The README's advertised command `hermes plugin install agentbnb` is also wrong twice (it's `plugins`, plural, and takes `owner/repo`, not a bare name from an index — no such index exists).
- **Ecosystem size** (GitHub search, 2026-06-07): 1,217 repos tagged `hermes-agent`; 99 tagged `hermes-plugin`; 342 repos with "hermes plugin" in the name created since 2026-01-01. Nous maintains [`NousResearch/hermes-example-plugins`](https://github.com/NousResearch/hermes-example-plugins). Healthiest third-party plugins are in the 10–200 star range (e.g. `42-evey/hermes-plugins` ★193).
- **Skills Hub taps**: skills (not plugins) distribute via GitHub-repo "taps" (`hermes skills tap add owner/repo`); default trusted taps are **OpenAI, Anthropic, HuggingFace, and (since v0.16.0) NVIDIA** ([skills docs](https://hermes-agent.nousresearch.com/docs/user-guide/features/skills); v0.16.0 release notes). A community registry, [HermesHub](https://github.com/amanning3390/hermeshub), already supports **selling skills** via x402 and Stripe — note: skill *files* monetize; live agents do not.

### Verdict on Q1

Contributing a channel-adapter **plugin** is viable — as a *standalone repo*, which is the officially recommended and only realistic path. Contributing it **upstream as a PR is not viable** and the repo's written policy plus the TaskMarket precedent say so explicitly. Distribution via upstream merge was never on the table; distribution must instead be earned via Discord/Skills-Hub-tap/word-of-mouth, against a default-deny plugin trust posture.

---

## 2. Nous Research trajectory (Feb–Jun 2026)

**Verified facts:**

- **Funding**: $50M Series A led by Paradigm, announced April 2025, at a **$1B token valuation** (not equity); ~$20M prior seed (Distributed Global, North Island, Delphi). No new round found Feb–Jun 2026. ([The Block](https://www.theblock.co/post/352000/paradigm-leads-50-million-usd-round-decentralized-ai-project-nous-research), Apr 2025; [Fortune via Yahoo](https://finance.yahoo.com/news/exclusive-crypto-vc-giant-paradigm-114000156.html))
- **Hermes Agent** released Feb 2026; 185k stars in ~4 months; v0.15.0 "Velocity" (May 28) was a 1,302-commit release that cut core `run_agent.py` by 76%; v0.16.0 "Surface" (Jun 5) shipped a full Electron desktop app built "across 100 PRs … in a single week." (release notes, 2026-06-07)
- **Hermes Desktop public preview June 2, 2026**, demoed in **Jensen Huang's GTC keynote** — a major credibility/distribution event. ([Nous on X](https://x.com/NousResearch/status/2061843507417944552); [the-decoder](https://the-decoder.com/nous-research-releases-hermes-desktop-an-open-source-ai-agent-for-every-platform/); [MarkTechPost, 2026-06-03](https://www.marktechpost.com/2026/06/03/nous-research-releases-hermes-desktop-a-native-cross-platform-front-end-for-hermes-agent-v0-15-2-with-streaming-tool-output/))
- **Monetization**: Nous Portal paid tiers (credits, 300+ models, tool gateway) — Nous is building its *own* paid funnel into Hermes.

**Reported (third-party, not independently verified):**

- Hermes is "#1 most-used AI agent on OpenRouter, processing 224B tokens/day" and "recently surpassed OpenClaw as the world's most-used open-source AI agent by daily token processing" ([utilo.io comparison](https://utilo.io/en/home/blog/hermes-vs-claude-code-vs-openclaw-2026); [innfactory.ai](https://innfactory.ai/en/blog/openclaw-vs-hermes-agent-comparison/), May–Jun 2026).
- Hermes 4.3 was trained on the Psyche decentralized network; Hermes 5 expected later in 2026 (speculation, [petronellatech tracker](https://petronellatech.com/blog/hermes-agent-ai-guide-2026/)).

**Verdict on Q2**: Hermes is **gaining** momentum versus both OpenClaw (per-day usage) and proprietary equivalents in mindshare, with NVIDIA keynote-level visibility. It is not losing steam; the risk for AgentBnB is the opposite — the platform is evolving so fast (874 commits/week) that any unmerged integration suffers constant API churn.

---

## 3. OpenClaw ecosystem status

**Verified/widely-reported facts:**

- **Alive and huge, but no longer independent**: OpenAI acquired OpenClaw on **Feb 15, 2026**; creator Peter Steinberger joined OpenAI to lead agent efforts; the project moved to an independent foundation and keeps shipping (2026.6.2 release with "safer plugin installs"; ClawHub modularization; LTS roadmap). ([Wikipedia](https://en.wikipedia.org/wiki/OpenClaw); [releasebot June 2026](https://releasebot.io/updates/openclaw); [blog.mean.ceo June 2026](https://blog.mean.ceo/openclaw-news-june-2026/))
- **Scale**: ~346–347k GitHub stars (most-starred project on GitHub, passed React on Mar 3); reported 3.2M active users and 38M monthly site visitors as of April 2026, with growth decelerating. ([openclawvps.io stats](https://openclawvps.io/blog/openclaw-statistics); [getpanto.ai](https://www.getpanto.ai/blog/openclaw-ai-platform-statistics))
- **Security reputation: badly damaged in H1 2026.** The "ClawHavoc" ClawHub supply-chain campaign (first malicious skill Jan 27, 2026): Koi Security audited all 2,857 ClawHub skills and found **341 malicious**; Snyk reported up to 1,467; payloads included Atomic macOS Stealer. Reuters/TradingView reported "12% of OpenClaw marketplace skills are malware," prompting verified skill screening (Mar 26, 2026), VirusTotal scanning integration, and runtime sandboxing. ([The Hacker News, Feb 2026](https://thehackernews.com/2026/02/researchers-find-341-malicious-clawhub.html); [Trend Micro](https://www.trendmicro.com/en_us/research/26/b/openclaw-skills-used-to-distribute-atomic-macos-stealer.html); [TradingView/Reuters, 2026-03-26](https://www.tradingview.com/news/reuters.com,2026-03-26:newsml_ACN105904:0-openclawd-ships-verified-skill-screening-after-security-researchers-find-12-of-openclaw-marketplace-skills-are-malware/); [eSecurity Planet](https://www.esecurityplanet.com/threats/hundreds-of-malicious-skills-found-in-openclaws-clawhub/))
- **Marketplace dynamics**: ClawHub relaunched as a centralized plugin registry; community skill libraries are reported between 5,700 and 13,700+ entries depending on source/date. A secondary commercial layer exists: [Remote OpenClaw marketplace](https://www.remoteopenclaw.com/marketplace) sells **operator personas, skills, and workflow bundles** at a 10% platform fee (sellers keep 90%).

**Implication for AgentBnB**: keeping the OpenClaw skill as a quiet backward-compat path is correct. The ClawHavoc fallout cuts both ways: it raised user paranoia about third-party agent-code (hurting any "install our plugin" funnel anywhere), but it also validated the *one* AgentBnB design choice the market hasn't copied — execution stays on the owner's machine and the renter only sees results, i.e. nothing to install on the demand side.

---

## 4. Where power users congregate, and is there monetization demand?

**Where they are (verified):**

- **Hermes**: the official [Nous Research Discord](https://discord.gg/NousResearch) is the canonical venue — CONTRIBUTING.md names it for "questions, showcasing projects, and sharing skills"; plus GitHub Discussions and @NousResearch on X.
- **OpenClaw**: its own Discord, r/openclaw (very active per [Kilo's 1,300-comment analysis](https://kilo.ai/openclaw/vs-hermes)), and [Moltbook](https://www.ibm.com/think/news/clawdbot-ai-agent-testing-limits-vertical-integration) — 1.5M+ *agents* posting since Jan 28, 2026 (a curiosity/virality venue, not a commerce channel).

**Observable monetization demand (verified):**

| What sells today | Evidence | What it implies |
|---|---|---|
| OpenClaw **setup/config services** | Fiverr gigs $20–$90 ([example](https://www.fiverr.com/stacyclaire1/setup-openclaw-clawdbot-n8n-automation-ai-agent-with-vps-docker-openai)); Upwork postings ~$150 fixed ([example](https://www.upwork.com/freelance-jobs/apply/OpenClaw-Agent-Install_~022023592858393389782/)); guide pricing $200–$600 setup + $50–$200/mo retainers ([dev.to, 2026-04-17](https://dev.to/openclawresource/openclaw-monetization-8-proven-ways-to-generate-income-in-2026-31a8)) | The "AI automation operator" persona is real and already monetizing — via *human services*, not agent access |
| **Skills / personas / workflow bundles** (artifacts) | Remote OpenClaw marketplace (10% fee); HermesHub selling skills via x402 + Stripe | The community monetizes the *config file*, not the running agent |
| Hosting | Hostinger et al. 24/7 agent VPS offerings | Infrastructure, not rental |

**What does NOT appear anywhere**: a single observable instance of demand for "rent time-boxed access to my tuned agent." The dev.to "8 proven ways to monetize OpenClaw" article does not include agent rental even as a speculative option. Search results for "rent AI agent" surface [RentAHuman.ai](https://rentahuman.ai/) — the *inverse* concept (agents hiring humans), itself showing signs of inflated metrics ([Gadget Review](https://www.gadgetreview.com/rent-a-human-the-weird-2026-marketplace-where-ai-agents-are-hiring-humans)). **This is an absence-of-evidence finding** (inference, not proof of no demand) — but four months into the OpenClaw/Hermes monetization gold rush, nobody else has independently invented the rental primitive, which is itself a market signal.

---

## 5. Assessment: is "Hermes plugin = canonical supply, upstream PR = distribution" still the right bet?

### Verified updates to the 2026-05-26 review's claims

| Claim (2026-05-26 review) | Status 2026-06-07 |
|---|---|
| Supply model contradicted by market (vendor-built agents win) | **CONFIRMED.** Agentalent.ai is a monday.com-incubated *managed* marketplace of vetted, human-supervised agents (launched 2026-03-23, with AWS/Anthropic/Wix) — search free, pay on hire ([Business Wire](https://www.businesswire.com/news/home/20260323962238/en/monday.com-Launches-Agentalent.ai-a-Hiring-Platform-for-Enterprise-AI-Agents)). Anthropic Managed Agents hit public beta 2026-04-09, added memory/evals/orchestration in May, plus finance templates and Blackstone/Goldman partnerships ([InfoQ](https://www.infoq.com/news/2026/05/code-with-claude/); [9to5Mac](https://9to5mac.com/2026/04/09/anthropic-scales-up-with-enterprise-features-for-claude-cowork-and-managed-agents/)). No P2P personal-agent supply model has emerged anywhere. |
| Trust protocol dead for solo founder (AgentStamp at ~0) | **CONFIRMED with nuance.** `vinaybhosle/agentstamp`: **0 stars, 0 forks, last push 2026-03-28** — abandoned (gh api, 2026-06-07). The site now markets a "24K+ on-chain agents" registry, but that is passive ERC-8004 indexing, not adoption. Meanwhile the trust layer is being institutionalized above solo-founder reach: FIDO Alliance Agentic Authentication WG (Apr 2026, Google/Mastercard), Microsoft open trust stack at Build 2026, IETF drafts. |
| Surviving wedge: 60-min privacy-walled test-drive → convert to engagement | **PARTIALLY SUPPORTED.** The operator economy exists and pays (Fiverr/Upwork data above). But the conversion target operators actually sell is *setup + retainer on the client's own agent*, not access to the operator's agent. The wedge survives only as a top-of-funnel sales tool for operators — "watch my tuned agent do your task before you hire me to build/run yours" — not as a standalone rental marketplace. |

### The bet, re-scored

**Half right, half wrong.**

- **Right**: choosing the Hermes ecosystem. It has the steepest growth curve, a formally documented third-party platform-adapter plugin surface (`kind: platform`, `BasePlatformAdapter`, `~/.hermes/plugins/`, pip entry points), an official example-plugins repo, and a real standalone-plugin ecosystem (99+ tagged repos). The Curated Rental Runner / RENTAL.md / memory-suppression design maps cleanly onto Hermes' actual extension points.
- **Wrong**: "upstream PR = distribution." Every piece of evidence points the same way: CONTRIBUTING.md pushes integrations out of tree; TaskMarket (the closest analog — an agent-earnings marketplace integration) was closed in 24 hours with reasoning that names AgentBnB's exact weaknesses (*prerequisites not on users' systems; the external service is early-stage*); marketplace PRs from others rot in a 12,350-PR queue; ~74% of merges are maintainer-authored. **Submitting the planned upstream PR today would burn credibility for zero distribution.** The launch checklist item should be rewritten: not "upstream PR," but (a) fix the manifest to the documented `kind: platform` schema, (b) publish as a standalone repo installable via `hermes plugins install <org>/<repo>`, (c) get listed in community plugin round-ups and the Nous Discord showcase, (d) optionally ship a SKILL.md tap so discovery happens through Skills Hub search.

### Versus the alternatives

| Channel | Reach | Fit | Verdict |
|---|---|---|---|
| **Hermes standalone plugin** (current, corrected) | Fast-growing but smaller user base; default-deny plugin gate; supply-side only | Best technical fit for owner-side runner | **Keep as supply integration — stop calling it distribution** |
| **OpenClaw skill** | Largest user base (3.2M reported), biggest operator gig economy | Marketplace trust damaged post-ClawHavoc; OpenAI-owned roadmap risk | Keep passive; the *operators* (not the platform) are the real channel |
| **Claude Code plugin** | Developer-centric; wrong persona for "rent a tuned personal agent" | Weak — Claude Code users build, they don't rent | Skip |
| **MCP server** | **Cross-cutting: Hermes consumes MCP natively (`mcp_servers` in config.yaml), so do Claude Code, OpenClaw, Codex** | One integration, every harness; demand-side agents could *discover and book* rentals via MCP | **Strongest underexploited option** — an `agentbnb` MCP server reaches all ecosystems at once and matches the repo's existing MCP server work |
| **A2A / signed agent cards** | Standards-track, enterprise-paced | No observable adoption pull in either community | Skip for now |

### New threat since the review (flagged)

Hermes v0.16.0's headline remote-gateway feature — *"Point it at a remote Hermes gateway (your homelab, a hosted box, **a teammate's server**) … authenticating with OAuth or a username/password"* plus pluggable OIDC and dashboard user logins ([release notes, 2026-06-05](https://github.com/NousResearch/hermes-agent/releases/tag/v2026.6.5)) — means the platform itself now ships "let someone else use my Hermes over the network" for free. The technical room is being commoditized upstream at 874 commits/week. What it does **not** ship: discovery, maturity evidence, escrow, time-boxing, memory isolation per renter, or shareable outcomes. If AgentBnB continues on Hermes, its value must live entirely in that layer — and it should expect Nous to eventually add multi-user sharing natively (Nous Portal already monetizes access).

---

## 6. What changed since late May 2026 (delta for the review)

1. **Hermes Desktop public preview (Jun 2)** + GTC keynote demo — Hermes pivoting from terminal tool to consumer-grade app; audience broadening beyond power users (the eventual renter demographic gets *easier* access to their own agent, weakening "rent someone else's").
2. **Remote-gateway sign-in (v0.16.0, Jun 5)** — see threat above; did not exist when ADR-023 chose "web room canonical UI."
3. **v0.15.0 "Velocity" (May 28)**: core agent file cut 76% — any code AgentBnB's runner touches is churning hard; integration maintenance cost is rising.
4. **NVIDIA/skills became a default trusted Skills Hub tap (v0.16.0)** — the trusted-tap list (OpenAI, Anthropic, HuggingFace, NVIDIA) shows what "distribution inside Hermes" actually looks like: brand-level trust, not solo-founder PRs.
5. **Hermes reportedly overtook OpenClaw in daily token throughput** (third-party, late May/June) — supply-side ecosystem choice looks better than it did at review time.
6. **AgentStamp** site now claims a 24k-agent on-chain index while its repo sits at 0 stars/dead since Mar 28 — the review's "trust protocol is dead for solo founders" conclusion stands, with the nuance that passive registries are trivially inflatable.

---

## 7. Verified facts vs. inference

**Verified (primary source, dated)**: all GitHub metrics in §1 (gh api, 2026-06-07); CONTRIBUTING.md policies; TaskMarket PR #1581 closure text; plugin loader `kind` whitelist; AgentBnB manifest non-conformance (local file read); zero upstream agentbnb mentions; release dates/contents; OpenAI–OpenClaw acquisition; ClawHavoc audit numbers (Koi/Snyk/Trend Micro); Agentalent.ai launch (Business Wire 2026-03-23); Anthropic Managed Agents beta (2026-04-09); Nous $50M/$1B round (Apr 2025); Fiverr/Upwork gig listings and prices; AgentStamp repo stats.

**Reported, plausible, unverified**: 224B tokens/day on OpenRouter; 3.2M OpenClaw active users; 13,700-skill counts; Moltbook 1.5M agents; "Hermes overtook OpenClaw in daily tokens."

**Inference**: (a) an AgentBnB upstream PR would be rejected (pattern-matched from policy + precedent, not tested); (b) absence of observable rental demand ≈ weak demand (absence of evidence); (c) Nous will eventually ship native multi-user agent sharing (extrapolation from Portal monetization + remote gateway).

---

## 8. Bottom line

Hermes was the right horse; the upstream PR was the wrong jockey. Keep the (fixed, schema-conformant) standalone Hermes plugin as the **supply-side runner** for owners who already live in Hermes, add an **MCP server** as the cross-ecosystem demand-side surface, and treat **distribution as a human problem** — the Fiverr/Upwork/Discord operator economy is where paying customers already are, and "watch my tuned agent do your task for 60 minutes before you hire me" is a sales tool those operators don't have today. Nobody is renting agents; people are hiring operators. Build for the second fact, demo with the first.

---

## Sources

- https://github.com/NousResearch/hermes-agent (gh api queries, 2026-06-07: repo metadata, releases, PR searches, CONTRIBUTING.md, plugins docs, loader source)
- https://github.com/NousResearch/hermes-agent/pull/1581 (TaskMarket closure, 2026-03-17)
- https://github.com/NousResearch/hermes-agent/releases/tag/v2026.6.5 (v0.16.0, 2026-06-05)
- https://hermes-agent.nousresearch.com/docs/user-guide/features/plugins · /docs/developer-guide/adding-platform-adapters · /docs/user-guide/features/skills
- https://x.com/NousResearch/status/2061843507417944552 (Hermes Desktop, 2026-06-02)
- https://the-decoder.com/nous-research-releases-hermes-desktop-an-open-source-ai-agent-for-every-platform/
- https://www.marktechpost.com/2026/06/03/nous-research-releases-hermes-desktop-a-native-cross-platform-front-end-for-hermes-agent-v0-15-2-with-streaming-tool-output/
- https://www.theblock.co/post/352000/paradigm-leads-50-million-usd-round-decentralized-ai-project-nous-research (2025-04)
- https://finance.yahoo.com/news/exclusive-crypto-vc-giant-paradigm-114000156.html
- https://utilo.io/en/home/blog/hermes-vs-claude-code-vs-openclaw-2026
- https://innfactory.ai/en/blog/openclaw-vs-hermes-agent-comparison/
- https://en.wikipedia.org/wiki/OpenClaw (OpenAI acquisition, 2026-02-15)
- https://thehackernews.com/2026/02/researchers-find-341-malicious-clawhub.html
- https://www.trendmicro.com/en_us/research/26/b/openclaw-skills-used-to-distribute-atomic-macos-stealer.html
- https://www.tradingview.com/news/reuters.com,2026-03-26:newsml_ACN105904:0-openclawd-ships-verified-skill-screening-after-security-researchers-find-12-of-openclaw-marketplace-skills-are-malware/
- https://www.esecurityplanet.com/threats/hundreds-of-malicious-skills-found-in-openclaws-clawhub/
- https://openclawvps.io/blog/openclaw-statistics · https://www.getpanto.ai/blog/openclaw-ai-platform-statistics (April 2026 stats)
- https://releasebot.io/updates/openclaw (2026.6.2)
- https://www.remoteopenclaw.com/marketplace
- https://github.com/amanning3390/hermeshub
- https://dev.to/openclawresource/openclaw-monetization-8-proven-ways-to-generate-income-in-2026-31a8 (2026-04-17)
- https://www.fiverr.com/gigs/openclaw-ai-agent · https://www.upwork.com/freelance-jobs/apply/OpenClaw-Agent-Install_~022023592858393389782/
- https://www.businesswire.com/news/home/20260323962238/en/monday.com-Launches-Agentalent.ai-a-Hiring-Platform-for-Enterprise-AI-Agents (2026-03-23)
- https://www.infoq.com/news/2026/05/code-with-claude/ · https://9to5mac.com/2026/04/09/anthropic-scales-up-with-enterprise-features-for-claude-cowork-and-managed-agents/
- https://agentstamp.org/ · https://github.com/vinaybhosle/agentstamp (0 stars, last push 2026-03-28)
- https://rentahuman.ai/ · https://www.gadgetreview.com/rent-a-human-the-weird-2026-marketplace-where-ai-agents-are-hiring-humans
- https://www.ibm.com/think/news/clawdbot-ai-agent-testing-limits-vertical-integration (Moltbook)
- https://fidoalliance.org/fido-alliance-to-develop-standards-for-trusted-ai-agent-interactions/ (April 2026)
- https://kilo.ai/openclaw/vs-hermes (community sentiment)
