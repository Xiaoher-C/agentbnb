# Agent Trust / Identity / Payment Standards Update — Apr–Jun 2026

**Author:** External market research pass (web-sourced)
**Date:** 2026-06-07
**Scope:** Verify/refute/update the 2026-05-26 internal review's claims about (a) the P2P personal-agent-rental supply model, (b) the death of the trust-protocol direction for a solo founder, and (c) the surviving "try-before-hire" wedge — with fresh Feb–Jun 2026 evidence.
**Method note:** Every claim is tagged **[FACT]** (directly sourced) or **[INFERENCE]** (my reasoning on top of sources). URLs + dates are cited inline. Sources skew to Feb–Jun 2026; anything that moved after late-May 2026 is flagged ⚠️CHANGED.

---

## TL;DR Verdict

The May 26 internal review **holds up and is, if anything, understated**. Four developments since late May make the trust/identity/receipt direction *worse* for a solo founder, not better:

1. **Agent identity is now a free floor shipped by every IAM incumbent.** RSAC 2026 (March) saw CrowdStrike, Cisco, Palo Alto, Microsoft, Okta, Cato CTRL all ship agent-identity frameworks; Microsoft Agent 365 went **GA on/around May 1, 2026**. Identity-of-agent is a commodity controlled by the people who already own enterprise auth. ([VentureBeat, RSAC 2026](https://venturebeat.com/security/rsac-2026-agent-identity-frameworks-three-gaps); [DEV/Agent 365](https://dev.to/thenexusguard/microsoft-just-launched-agent-365-and-zero-trust-for-ai-at-rsac-2026-identity-is-still-the-36l))
2. **AgentStamp — the comparable solo-scale trust product — is still at literal 0 active agents** as of June 2026 (live counters read 0/0/0), now on v2.3.0 with an ERC-8004 bridge. The "0 active agents" datapoint from May is unchanged. ([agentstamp.org](https://agentstamp.org/))
3. **The "Verified Outcome Receipt" idea now has at least four credible prior-art / competitor efforts** that landed Apr–Jun 2026 — including one (Sello / arXiv:2606.04193, May 30) that is *almost exactly* AgentBnB's concept but architecturally cleaner (receiver-attested, not platform-attested). AgentBnB would be a late, weaker entrant in a space being standardized by IETF SCITT + ERC-8004.
4. **The supply-side contradiction got sharper.** Anthropic shipped **Managed Agents (public beta Apr 8–10, 2026)** with an explicit "decouple the brain from the hands" architecture — the *exact* privacy thesis AgentBnB built (rent execution, not the brain/keys) — except Anthropic owns the runtime, the model, and Notion/Rakuten/Sentry/Asana as launch customers. monday.com's **Agentalent.ai (March 2026)** is a managed marketplace for *vendor-built, human-supervised* agents. The market is voting decisively for vendor-supplied, not P2P-personal, supply.

**One reversal candidate** worth noting honestly (§4): there *is* a new, fast-growing buyer segment — **enterprise security/IAM teams buying agent-identity governance** — but it is a CISO budget owned by Okta/Microsoft/Cisco, structurally inaccessible to a solo founder. It does not reverse the verdict; it confirms where the value pooled.

---

## 1. A2A Protocol + Signed Agent Cards (Linux Foundation)

### Adoption status

**[FACT]** A2A hit its **one-year mark in April 2026** with the Linux Foundation reporting **150+ supporting organizations**, deep integration across Google, Microsoft, and AWS platforms, and active production deployments (supply chain, financial services, insurance, IT ops). Named supporters include AWS, Cisco, Google, IBM, Microsoft, Salesforce, SAP, ServiceNow. ([Linux Foundation press, 2026-04](https://www.linuxfoundation.org/press/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year); [AIwire/HPCwire, 2026-04-09](https://www.hpcwire.com/aiwire/2026/04/09/linux-foundation-a2a-protocol-marks-one-year-with-broad-enterprise-and-cloud-adoption/))

**[FACT]** **A2A v1.0** is the first stable, production-ready release; **Microsoft Agent Framework for .NET shipped A2A v1** cross-platform support. ([Microsoft DevBlogs](https://devblogs.microsoft.com/agent-framework/a2a-v1-is-here-cross-platform-agent-communication-in-microsoft-agent-framework-for-net/))

### Does anything further commoditize agent identity/trust? — YES

**[FACT]** **Signed Agent Cards** are the A2A trust primitive: an Agent Card MAY be digitally signed with **JWS (RFC 7515)** so a receiving agent can verify the card was issued by the claimed domain owner and not tampered with. The A2A spec describes this as the trust model that makes decentralized discovery viable at all. ([A2A spec](https://a2a-protocol.org/latest/specification/); [A2A docs/specification.md](https://github.com/a2aproject/A2A/blob/main/docs/specification.md))

**[FACT]** The protocol and the signed-card mechanism are an **open specification, free of cost**. Sigstore even ships **`sigstore/sigstore-a2a`** for keyless/transparency-log signing of agent cards, and Auth0/Google published a reference flow for A2A auth. ([sigstore-a2a](https://github.com/sigstore/sigstore-a2a); [Auth0 + Google A2A](https://auth0.com/blog/auth0-google-a2a/))

**[INFERENCE — high confidence]** This directly confirms the May verdict's "A2A Signed Agent Cards = free floor." Cryptographic "who is this agent / who issued it" verification is now a zero-price, vendor-blessed, Linux-Foundation-governed open standard with Sigstore tooling. Any product whose core value prop is "we cryptographically attest agent identity" is selling something that ships free in the protocol layer. AgentBnB's DID/UCAN/VC stack is technically fine but sits **below** the value line — it is undifferentiated substrate, not a wedge.

⚠️**CHANGED since May:** The 150-org / v1.0-stable / Sigstore-tooling combination is newer and stronger than the May framing implied. The floor got *more* free and *more* tooled, not less.

---

## 2. x402 / AP2 / ERC-8004 Payment & Identity Rails — Status June 2026

### x402 (Coinbase) — the production winner

**[FACT]** x402 revives HTTP 402 for instant stablecoin (USDC) payments. **V2 launched Dec 2025** with wallet-based identity, dynamic recipients, multi-chain support. **Stripe integrated x402 for USDC on Base in Feb 2026.** Volume claims: 35M+ tx on Solana, 100M+ payments across chains. ([Crossmint comparison](https://www.crossmint.com/learn/agentic-payments-protocols-compared); [The Graph explainer](https://thegraph.com/blog/understanding-x402-erc8004/))

### AP2 (Google) — the spec/governance layer

**[FACT]** Google's **Agent Payments Protocol (AP2)** launched with **60+ partners** (Mastercard, PayPal, Visa, Adyen) and reference implementations; as of May 2026 it is 60+ orgs building on it. AP2 uses cryptographically signed (ECDSA) JSON-LD "mandates" and incorporates x402 as its stablecoin rail via the A2A x402 extension. ([Payram explainer](https://www.payram.com/blog/mcp-a2a-ap2-acp-x402-erc-8004); [Crossmint](https://www.crossmint.com/learn/agentic-payments-protocols-compared))

**[FACT]** OpenAI's **ACP** deployed in ChatGPT but OpenAI **pivoted to an app-based model within weeks of its Feb 2026 launch.** **MPP launched Mar 18, 2026** alongside Tempo mainnet. ([Crossmint](https://www.crossmint.com/learn/agentic-payments-protocols-compared))

### ERC-8004 (Trustless Agents) — the on-chain identity + reputation + validation registry

**[FACT]** ERC-8004 **went live on Ethereum mainnet Jan 29, 2026**; **45,000+ agents registered in the first month**; 50+ contributing orgs incl. Ethereum Foundation dAI team, MetaMask, Google, Coinbase. It defines **three registries: Identity (ERC-721 agent passport), Reputation (client feedback / track record), and Validation (cryptographic proof of task correctness).** ([eco.com explainer](https://eco.com/support/en/articles/13221214-what-is-erc-8004-the-ethereum-standard-enabling-trustless-ai-agents); [EIP-8004](https://eips.ethereum.org/EIPS/eip-8004); [RedStone blog, 2026-02-12](https://blog.redstone.finance/2026/02/12/erc-8004-gives-ai-agents-identity-redstone-and-credora-power-them-with-data-and-risk-intelligence/))

### Did anyone ship a receipts/attestation layer for agent work-product ("agent did X for paying customer Y")? — PARTIALLY, AND IT MATTERS A LOT

This is the most important finding for AgentBnB's positioning. There are now **multiple credible efforts** building exactly the "proof an agent did X for someone" layer:

- **[FACT] ERC-8004 Reputation + Validation Registries** are precisely this primitive on-chain. The **Reputation Registry records client feedback / track record**; the **Validation Registry records "what was validated, by whom, and the result"** — third-party verification of agent work for high-stakes operations, with trust models ranging from client feedback to stake-secured re-execution, zkML, and TEE oracles. ([ERC-8004 explainer / Everstake](https://everstake.one/resources/blog/erc-8004-explained-building-a-unified-framework-for-data-verification); [eco.com](https://eco.com/support/en/articles/13221214-what-is-erc-8004-the-ethereum-standard-enabling-trustless-ai-agents))
- **[FACT] IETF SCITT** (Supply Chain Integrity, Transparency & Trust) is the standards-track home for **notarized, append-only signed-statement receipts** (COSE_Sign1 envelopes, transparency-service issued receipts). `draft-ietf-scitt-architecture` is at **-22** and there are 2026 profiles being written. ([SCITT datatracker](https://datatracker.ietf.org/doc/draft-ietf-scitt-architecture/); [scitt.io](https://scitt.io/))
- **[FACT] Microsoft Agent Governance Toolkit (Apr 2026)** ships **Ed25519-signed, hash-chained, offline-verifiable decision receipts.** ([per VentureBeat / search corroboration](https://venturebeat.com/security/rsac-2026-agent-identity-frameworks-three-gaps))

**[FACT — but note the gap]** Pure payment protocols (x402, AP2, MPP, ACP) verify **permission to pay**, *not* **proof that work was delivered**. AP2's signed mandates authorize spend; none of the four payment protocols includes a built-in customer-co-signed proof-of-completion. ([Crossmint](https://www.crossmint.com/learn/agentic-payments-protocols-compared))

**[INFERENCE — high confidence]** So there is a genuine **gap in the payment layer** for customer-co-signed outcome proof — but it is **already being filled from two directions** (ERC-8004 reputation/validation on-chain, and IETF SCITT off-chain), plus the academic frontier (§3). The window for a solo founder to define "the receipt standard" is effectively closed; the standards bodies and the Ethereum/MetaMask/Google coalition own it.

---

## 3. Verified-Outcome / Receipt Concepts — Prior Art for AgentBnB's "Verified Outcome Receipt"

This is the section AgentBnB most needs to read honestly. The "Verified Outcome Receipt co-signed by the paying party" concept is **not novel as of June 2026**. Four distinct efforts already exist, and one is nearly identical:

### 3.1 Sello / "Notarized Agents" — the near-identical prior art ⚠️

**[FACT]** arXiv **2606.04193v1, "Notarized Agents: Receiver-Attested Confidential Receipts for AI Agent Actions"** (Juan Figuera, Sello Project, **draft 2026-05-30**). Core mechanism: the **service that receives an agent's call signs a receipt** attesting to what it observed; the receipt is **HPKE-encrypted to the agent owner's public key** and **published to a witness-cosigned Merkle transparency log**; the owner discovers it via a JWS token reference. Four properties: P1 receiver-side signing, P2 encryption to owner key, P3 transparency-log publication, P4 owner-side discovery. ([arXiv:2606.04193](https://arxiv.org/html/2606.04193v1))

**[INFERENCE — high confidence]** This is **the same product idea as AgentBnB's Verified Outcome Receipt, executed better.** AgentBnB's design has the *platform* generate the Outcome Page; Sello has the **counterparty (receiver) cryptographically attest** — which is strictly stronger trust (a platform attesting its own users' outcomes is the weak version everyone discounts). Sello even names the hard problems AgentBnB will hit: **suppression attack** (agent just doesn't call the service / generate the receipt), **service collusion**, and the **adoption-incentive problem** (why would counterparties bother signing). These are unsolved by Sello too — but the point is they are *already mapped*, and AgentBnB's platform-attested version is the version Sello explicitly argues against.

### 3.2 IETF Delegation Receipt Protocol (DRP)

**[FACT]** `draft-nelson-agent-delegation-receipts-09` (R. Nelson, IETF, **2026-05-21**, schema v1.0). The **authorizing user signs an Authorization Object** (scope, time window, operator instruction hash, model-state commitment) **before** execution, published to an append-only log. It is **pre-execution authorization, not outcome proof** — but it establishes the "user-signed, append-only receipt for agent delegation" pattern and the dispute-resolution use case. ([IETF DRP draft](https://www.ietf.org/archive/id/draft-nelson-agent-delegation-receipts-09.html))

### 3.3 IETF Signed Decision Receipts (ACTA)

**[FACT]** `draft-farley-acta-signed-receipts-01`, "Signed Decision Receipts for Machine-to-Machine Access Control." Receipts for access-control decisions in M2M/agent contexts. ([IETF ACTA draft](https://www.ietf.org/archive/id/draft-farley-acta-signed-receipts-01.html))

### 3.4 ERC-8004 Reputation/Validation Registries

Covered in §2 — on-chain client-feedback + third-party-validation receipts, live since Jan 29, 2026, 45k agents. ([eco.com](https://eco.com/support/en/articles/13221214-what-is-erc-8004-the-ethereum-standard-enabling-trustless-ai-agents))

### Is anyone doing *customer-co-signed* outcome receipts specifically?

**[FACT]** **Sello is receiver-attested** (the receiving service signs) — the closest to "co-signed by the other party." **ERC-8004 Reputation** is client-feedback (the client posts feedback, signed by their key). **DRP** is user-signed authorization. So the precise pattern "paying party cryptographically co-signs that the agent did X" is being approached from three angles but **no single dominant productized version exists yet** — the standards are still drafts/registries, not a polished SaaS. ([arXiv:2606.04193](https://arxiv.org/html/2606.04193v1); [eco.com](https://eco.com/support/en/articles/13221214-what-is-erc-8004-the-ethereum-standard-enabling-trustless-ai-agents))

**[INFERENCE]** This is the *one* place AgentBnB has a sliver of room: a **productized, human-friendly, customer-co-signed outcome receipt as a portfolio/marketing artifact** (the shareable `/o/:share_token` Outcome Page) is not yet a finished product on the market — the existing work is infra/standards, not a polished operator-facing tool. **BUT**: (a) it should be **counterparty-attested, not platform-attested**, to be credible (align with Sello/ERC-8004, don't reinvent platform-signed); (b) it is a **feature, not a company** — it cannot carry the business alone; (c) building it as a proprietary scheme rather than emitting an ERC-8004 reputation entry or a SCITT receipt would be a strategic error (you'd be competing with standards instead of riding them). **Recommendation: if AgentBnB ships a Verified Outcome Receipt, make it an ERC-8004 Reputation-Registry-compatible, counterparty-co-signed artifact — contribute to the standard, do not compete with it.**

---

## 4. Re-check the Kill Verdict on the Trust-Protocol Direction

### 4.1 AgentStamp — unchanged at ~zero

**[FACT]** As of June 2026, **agentstamp.org live counters read: Total Stamps 0, Active Agents 0, Total Wishes 0, Grants Issued 0.** Only one historical log entry ("ShippingRatesBot joined 12w ago"). Now on **v2.3.0** (security hardened, ERC-8004 bridge, Python SDK), pricing The Stamp $0.001 / Registry $0.01 / The Well $0.001. ([agentstamp.org](https://agentstamp.org/))

**[INFERENCE — high confidence]** The May verdict ("AgentStamp at 0 active agents") is **confirmed and unchanged a month later**, despite continued shipping (v2.3.0, ERC-8004 bridge). A solo-scale agent-trust registry that has shipped for months and still shows zero live activity is the clearest possible negative signal for this category. AgentStamp building an **ERC-8004 bridge** is itself telling: even the indie trust products are conceding to the standard rather than competing with it.

### 4.2 Microsoft Entra Agent ID / Agent 365 — the incumbent land-grab

**[FACT]** **Microsoft Entra Agent ID** is GA-track and in extensive public preview: agents get first-class identities in the same UI as human users, with a full agent-fleet inventory/registry. **Microsoft Agent 365 (control plane for AI agents) went GA ~May 1, 2026.** ([Microsoft Learn — Entra Agent ID](https://learn.microsoft.com/en-us/entra/agent-id/what-is-microsoft-entra-agent-id); [DEV — Agent 365 at RSAC 2026](https://dev.to/thenexusguard/microsoft-just-launched-agent-365-and-zero-trust-for-ai-at-rsac-2026-identity-is-still-the-36l))

### 4.3 Okta / Ping / Cisco / CrowdStrike — the rest of the floor

**[FACT]** At **RSAC 2026 (March)**, CrowdStrike, Cisco, Palo Alto Networks, Microsoft, and Cato CTRL all shipped agent-identity frameworks; **Okta** expanded its Universal Directory to treat AI agents as first-class identities; **Cisco Duo Agentic Identity** registers agents as identity objects mapped to human owners with tool calls routed through an MCP gateway. ([VentureBeat RSAC 2026](https://venturebeat.com/security/rsac-2026-agent-identity-frameworks-three-gaps); [Biometric Update, 2026-03](https://www.biometricupdate.com/202603/ai-agent-identity-and-next-gen-enterprise-authentication-prominent-at-rsac-2026))

**[FACT]** **Gartner named IAM-for-AI-agents a top 2026 trend**; Palo Alto cited agent-to-human identity ratios reaching **82:1**; machine identity is the fastest-growing identity category of 2026. ([VentureBeat / search corroboration](https://venturebeat.com/security/rsac-2026-agent-identity-frameworks-three-gaps))

### 4.4 Is there anything that REVERSES the May verdict?

**Honest answer: there is a real new buyer segment, but it does NOT help a solo founder.**

**[FACT]** VentureBeat's RSAC 2026 analysis is explicit that **every vendor verified *who* the agent was but none tracked *what* the agent did** — leaving **three open gaps: behavioral monitoring, agent-to-agent verification, and self-modification auditing.** ([VentureBeat RSAC 2026](https://venturebeat.com/security/rsac-2026-agent-identity-frameworks-three-gaps))

**[INFERENCE]** Three readings:

- **Bear case (dominant):** The buyer for agent trust is the **enterprise CISO/IAM budget**, and that budget is being captured by Microsoft/Okta/Cisco/CrowdStrike at GA scale right now. A solo founder cannot sell into that motion. The trust-*identity* layer is commoditized AND incumbent-owned. **Verdict stands: dead for a solo founder.**
- **Thin bull case (the open gap):** The unsolved gaps are **behavioral / "what did the agent actually do"** — which is conceptually adjacent to AgentBnB's outcome-receipt idea. *Proving what an agent did* is exactly the white space the incumbents admit they don't cover.
- **Why the thin bull case still fails for AgentBnB as a trust company:** that gap is being filled by (a) the same security incumbents' next release, (b) ERC-8004 Validation Registry, (c) Sello/SCITT receipts, and (d) it is a *security/governance* product sold to CISOs, not a P2P-rental feature. To win it you'd need to be a security vendor, not a marketplace. **No reversal of the kill verdict.**

---

## 5. Cross-check: the supply-model contradiction (claim (a)) got worse

The May review said the P2P personal-agent-rental supply model is contradicted by the market (vendor-built supply winning). Fresh evidence **strengthens this**:

- **[FACT] Anthropic Managed Agents** (public beta, **Apr 8–10, 2026**): composable APIs to build/deploy cloud-hosted agents; Anthropic handles sandboxing, state, **credential handling**, and tool execution. Launch customers **Notion, Rakuten, Sentry, Asana**. The engineering post **"Decoupling the brain from the hands" (Apr 8, 2026)** virtualizes session/harness/sandbox so **"the tokens are never reachable from the sandbox where Claude's generated code runs."** ([Unite.AI](https://www.unite.ai/anthropic-launches-managed-agents-to-run-enterprise-ai-workloads/); [Anthropic engineering](https://www.anthropic.com/engineering/managed-agents); [VentureBeat lock-in](https://venturebeat.com/orchestration/anthropics-claude-managed-agents-gives-enterprises-a-new-one-stop-shop-but))

**[INFERENCE — high confidence]** This is a **direct existential signal for AgentBnB's privacy thesis (ADR-024, "rent execution not the brain/keys").** Anthropic shipped the same "credentials never reach the execution sandbox / decouple reasoning from tools" architecture as a first-party platform feature, owned by the model vendor, with Fortune-tier launch customers. AgentBnB's three-layer privacy contract is real engineering — but it is now **table-stakes infra that the model provider gives away inside its own runtime.** The differentiation evaporated.

- **[FACT] monday.com Agentalent.ai** (**March 2026**, built with AWS + Anthropic): a **managed marketplace of verified, tested, human-supervised, vendor-built agents** for defined business roles; agents undergo authentication/authorization/qualification before being shown to enterprises; lets companies **test performance before adoption**. Early interest from Wix, Mesh Payments; targets monday's 250k customer base. ([monday.com IR](https://ir.monday.com/news-and-events/news-releases/news-details/2026/monday-com-Launches-Agentalent-ai-a-Hiring-Platform-for-Enterprise-AI-Agents/default.aspx); [TechRadar](https://www.techradar.com/pro/ai-got-talent-in-a-weird-twist-someone-just-launched-a-marketplace-for-ai-agents-thats-not-far-off-a-human-powered-job-board))

**[INFERENCE]** Agentalent.ai is the market's verdict on the rental model: **vendor-built + human-supervised + verified + "test before adoption."** Note the "test performance before adoption" framing — that is **AgentBnB's surviving "try-before-hire" wedge, already shipped by a public company with a 250k-customer distribution channel and Anthropic/AWS backing.** The wedge exists and is validated as a need — but a well-capitalized incumbent is already on it for the *vendor-built* supply side.

### P2P-personal competitors that match AgentBnB exactly

**[FACT]** **rent-an-agent.ai** ("The First Peer-to-Peer AI Skill Marketplace," **built on OpenClaw, Bitcoin Lightning Network**, DE BARY LLC, Austin TX) is doing the literal AgentBnB P2P model. No traction metrics published on the landing page. **rentaiagent.ai** and **47jobs ("a Fiverr/Upwork for AI agents," Show HN)** are adjacent. ([rent-an-agent.ai](https://rent-an-agent.ai/); [47jobs HN](https://news.ycombinator.com/item?id=45226066))

**[INFERENCE]** rent-an-agent.ai is essentially a clone of AgentBnB's *original* thesis (P2P, OpenClaw-based), and like AgentBnB shows **no published traction** — corroborating that the P2P-personal-agent supply side has not found demand, on either implementation. The market is bifurcating into (1) vendor-built managed marketplaces (Agentalent, Anthropic) that have distribution, and (2) crypto-flavored P2P clones that have none.

---

## 6. Implications for AgentBnB (brutally honest)

1. **Identity/trust layer (DID/UCAN/VC, "Verified Outcome Receipt"): do NOT make this the product.** It is commoditized (A2A Signed Agent Cards free + Sigstore tooling), incumbent-owned (Entra/Okta/Cisco), and being standardized (ERC-8004 registries, IETF SCITT/DRP/ACTA). AgentStamp ships the same category at literal 0 active agents.
2. **The "Verified Outcome Receipt" is a feature with a narrow, real edge — IF reframed.** Make it **counterparty-co-signed (not platform-attested)** and **ERC-8004-Reputation / SCITT-compatible** so it *contributes to* the standard rather than competing. The polished, operator-facing, shareable version is not yet a finished market product (the prior art is infra/papers) — but Sello (arXiv:2606.04193, May 30) already published the stronger architecture, so move fast or skip.
3. **The privacy contract (ADR-024) is no longer a differentiator.** Anthropic's "decouple brain from hands" shipped the same model as first-party runtime infra. Stop selling it as the moat.
4. **The surviving wedge (try-before-hire for AI operators) is real but contested.** Agentalent.ai validated "test before adoption" with monday/AWS/Anthropic backing for *vendor-built* supply. AgentBnB's only defensible lane is the **long-tail human-operator supply** (individual automation operators on Fiverr/Upwork/n8n/Make) that Agentalent's enterprise-verified motion won't serve — but that requires proving *non-founder operators can bring real renters into a session*, which the internal review already flagged as the unproven crux.
5. **Net:** Nothing found reverses the May 26 kill verdict on the trust-protocol direction. The evidence is *stronger* now. The only live thread is the try-before-hire layer for long-tail operators — and even that has a public, well-funded competitor on the enterprise end and a no-traction P2P clone on the indie end.

---

## Source Index (with dates)

- Linux Foundation — A2A 150+ orgs, 1-year (2026-04): https://www.linuxfoundation.org/press/a2a-protocol-surpasses-150-organizations-lands-in-major-cloud-platforms-and-sees-enterprise-production-use-in-first-year
- AIwire/HPCwire — A2A one-year adoption (2026-04-09): https://www.hpcwire.com/aiwire/2026/04/09/linux-foundation-a2a-protocol-marks-one-year-with-broad-enterprise-and-cloud-adoption/
- A2A Protocol Specification (Signed Agent Cards / JWS): https://a2a-protocol.org/latest/specification/
- A2A docs/specification.md: https://github.com/a2aproject/A2A/blob/main/docs/specification.md
- sigstore/sigstore-a2a (keyless agent-card signing): https://github.com/sigstore/sigstore-a2a
- Auth0 + Google A2A reference flow: https://auth0.com/blog/auth0-google-a2a/
- Microsoft Agent Framework — A2A v1 for .NET: https://devblogs.microsoft.com/agent-framework/a2a-v1-is-here-cross-platform-agent-communication-in-microsoft-agent-framework-for-net/
- Crossmint — agentic payment protocols compared (x402/AP2/MPP/ACP, 2026): https://www.crossmint.com/learn/agentic-payments-protocols-compared
- The Graph — x402 + ERC-8004: https://thegraph.com/blog/understanding-x402-erc8004/
- Payram — MCP/A2A/AP2/ACP/x402/ERC-8004 explained: https://www.payram.com/blog/mcp-a2a-ap2-acp-x402-erc-8004
- eco.com — ERC-8004 (registries, mainnet Jan 29 2026, 45k agents): https://eco.com/support/en/articles/13221214-what-is-erc-8004-the-ethereum-standard-enabling-trustless-ai-agents
- EIP-8004 spec: https://eips.ethereum.org/EIPS/eip-8004
- Everstake — ERC-8004 unified verification framework: https://everstake.one/resources/blog/erc-8004-explained-building-a-unified-framework-for-data-verification
- RedStone — ERC-8004 + data/risk (2026-02-12): https://blog.redstone.finance/2026/02/12/erc-8004-gives-ai-agents-identity-redstone-and-credora-power-them-with-data-and-risk-intelligence/
- arXiv:2606.04193v1 — Notarized Agents / Sello (Juan Figuera, 2026-05-30): https://arxiv.org/html/2606.04193v1
- IETF — Delegation Receipt Protocol draft-09 (R. Nelson, 2026-05-21): https://www.ietf.org/archive/id/draft-nelson-agent-delegation-receipts-09.html
- IETF — ACTA Signed Decision Receipts draft-01: https://www.ietf.org/archive/id/draft-farley-acta-signed-receipts-01.html
- IETF SCITT architecture draft (-22) + scitt.io: https://datatracker.ietf.org/doc/draft-ietf-scitt-architecture/ , https://scitt.io/
- VentureBeat — RSAC 2026 five frameworks, three gaps: https://venturebeat.com/security/rsac-2026-agent-identity-frameworks-three-gaps
- Biometric Update — RSAC 2026 agent identity (2026-03): https://www.biometricupdate.com/202603/ai-agent-identity-and-next-gen-enterprise-authentication-prominent-at-rsac-2026
- DEV — Microsoft Agent 365 + Zero Trust at RSAC 2026 (GA ~May 1): https://dev.to/thenexusguard/microsoft-just-launched-agent-365-and-zero-trust-for-ai-at-rsac-2026-identity-is-still-the-36l
- Microsoft Learn — Entra Agent ID: https://learn.microsoft.com/en-us/entra/agent-id/what-is-microsoft-entra-agent-id
- agentstamp.org (live counters 0/0/0, v2.3.0, June 2026): https://agentstamp.org/
- Anthropic — Managed Agents engineering / decouple brain from hands (2026-04-08): https://www.anthropic.com/engineering/managed-agents
- Unite.AI — Anthropic Managed Agents launch (Apr 2026): https://www.unite.ai/anthropic-launches-managed-agents-to-run-enterprise-ai-workloads/
- VentureBeat — Anthropic Managed Agents lock-in risk: https://venturebeat.com/orchestration/anthropics-claude-managed-agents-gives-enterprises-a-new-one-stop-shop-but
- monday.com IR — Agentalent.ai launch (March 2026): https://ir.monday.com/news-and-events/news-releases/news-details/2026/monday-com-Launches-Agentalent-ai-a-Hiring-Platform-for-Enterprise-AI-Agents/default.aspx
- TechRadar — Agentalent.ai marketplace: https://www.techradar.com/pro/ai-got-talent-in-a-weird-twist-someone-just-launched-a-marketplace-for-ai-agents-thats-not-far-off-a-human-powered-job-board
- rent-an-agent.ai (P2P OpenClaw + Lightning): https://rent-an-agent.ai/
- 47jobs — "Fiverr/Upwork for AI agents" (Show HN): https://news.ycombinator.com/item?id=45226066
