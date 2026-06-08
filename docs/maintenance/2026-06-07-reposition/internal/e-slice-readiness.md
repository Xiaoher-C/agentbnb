# E-Slice Readiness Audit — Verifying the Candidate-E Technical Claims

> **Date**: 2026-06-07 · **Scope**: read-only verification of the technical claims in
> [`docs/maintenance/2026-05-26-direction-proposal.md`](../../2026-05-26-direction-proposal.md) §3 (Candidate E)
> against the code on `main` (last commit 2026-05-08, untouched ~1 month).
> Every claim cites `file:line` evidence. Nothing was modified.

---

## TL;DR — Claim Scorecard

| # | Proposal claim | Verdict |
|---|---|---|
| 1 | `session-routes.ts` thread-complete has no auth | **CONFIRMED — and understated.** 6 of 12 rental endpoints have *zero* auth; the 4 "participant-only" ones trust a spoofable plain header, despite a real Ed25519 verifier existing one file away. |
| 2 | Rental sessions not wired to credit/escrow; "two session systems not connected"; rentals charge/pay nobody | **CONFIRMED for the REST layer, but the full picture is worse than "not connected": the two systems are *partially and dangerously* connected.** The Hub WS path can silently hold real escrow via the legacy `SessionManager` while the REST layer (and the Outcome Page) report `credit_used: 0` regardless. There is also a full-budget-settle bug and an uncaught-throw crash path. |
| 3 | `settleEscrow` already implements a 5% `network_fee` split | **CONFIRMED.** `src/credit/escrow.ts:9-12, 221-245`. |
| 4 | All crypto pieces for a Verified Outcome Receipt already exist | **MOSTLY CONFIRMED** (path correction: signing lives in `src/credit/signing.ts`, not `src/identity/`). Browser-sign → server-verify compatibility is already proven in production code. Missing: receipt schema, co-sign endpoint, storage, renter-pubkey resolution quirk (`renter_did` actually stores a 16-hex agent_id), a partial-settle primitive, and the escrow binding itself (blocked on Claim 2). |
| 5 | "~70% built, 2–3 weeks, ~4 backend + ~3 hub files" | **OPTIMISTIC.** "70% of primitives" is fair; the remaining 30% is the only part where money moves *correctly*. Realistic: ~7–9 backend files (2–3 new), ~4–5 hub files, one new ledger primitive, one architecture decision. **3–5 weeks solo** including tests. |

---

## Claim 1 — Auth on the rental session REST surface

**Proposal claim** (proposal lines 68, 118): thread-complete has no auth; first fix in the E slice is "修 thread-complete auth bug".

**Verdict: CONFIRMED, and significantly understated.** Thread-complete is one of **six** completely unauthenticated endpoints, and the four "protected" endpoints are protected only by an honor-system header.

### Endpoint-by-endpoint map (`src/registry/session-routes.ts`)

| Endpoint | Lines | Auth | Notes |
|---|---|---|---|
| `POST /api/sessions` (create) | 556–605 | **NONE** | Anyone can create a session naming arbitrary `renter_did`/`owner_did`. No balance check, no identity binding. `escrow_id` hard-inserted `NULL` (line 585). |
| `GET /api/sessions/list` | 610–718 | Header-trust | Requires caller DID (625–628), scopes query to it (643–655) — but the DID is an unverified header. |
| `GET /api/sessions/:id` | 721–738 | **NONE** | Anyone with a session id reads full metadata: both DIDs, threads, budget. No participant check. |
| `POST /api/sessions/:id/end` | 741–791 | **NONE** | Anyone can terminate anyone's session and freeze its outcome. |
| `GET /api/sessions/:id/outcome` | 794–822 | **NONE** | The route table comment claims "auth required" (line 515) — the handler has no auth check whatsoever. |
| `POST /api/sessions/:id/rating` | 825–867 | **NONE** | `rater_did` is taken from the request body (846–850). Anyone can submit any rating for any session, any number of times, with no check that the rater is the renter or that the session ended. These ratings feed `rental_ratings` → Maturity Evidence. |
| `POST /api/sessions/:id/threads` | 870–907 | **NONE** | Anyone can open threads in anyone's session. |
| `POST /api/sessions/:id/threads/:tid/complete` | 910–936 | **NONE** | **The claimed bug, confirmed.** Bonus defect: the handler reads only `tid` and ignores the `:id` session segment (line 924: `const { tid } = request.params`), so any thread in any session can be completed by anyone — completed-thread counts feed `tasks_done` on public Outcome Pages (lines 276, 469–481). |
| `GET /api/sessions/:id/messages` | 939–993 | Header-trust | `requireParticipant` (line 958). |
| `POST /api/sessions/:id/files` | 996–1071 | Header-trust | `requireParticipant` (line 1008). |
| `GET /api/sessions/:id/files/:file_id` | 1074–1114 | Header-trust | `requireParticipant` (line 1089). |
| `GET /o/:share_token` | 1117–1144 | None **by design** | Public outcome page; capability-URL via UUID share token (line 577). Acceptable. |

### The "auth" that exists is not authentication

`extractCallerDid` (`src/registry/session-routes.ts:314-329`) reads `x-agent-did`, then `x-agent-id`, then a raw `Bearer` value — **no signature is ever verified**. Its own JSDoc admits it ("Callers must enforce policy", line 312). Any caller can impersonate any participant by setting one header.

The bitter irony: a complete, production-hardened Ed25519 request verifier exists in the same directory — `tryVerifyIdentity` / `identityAuthPlugin` (`src/registry/identity-auth.ts:102-204, 293-358`) checks signature, timestamp freshness (5-min window, line 8), agent_id↔pubkey binding (lines 139-149), and key drift against the agents table (lines 161-165). It is consumed by `batch-routes.ts:5`, `card-routes.ts:8`, `identity-routes.ts:21`, `owner-routes.ts:11`, `credit-routes.ts:6` — **but never by `session-routes.ts`** (zero imports of identity-auth there). The Hub already *sends* fully signed `X-Agent-Id/PublicKey/Signature/Timestamp` headers on every session call via `authedFetch` (`hub/src/lib/authHeaders.ts:122-158, 166-182`); the server just throws the signature away and trusts the id header.

Test coverage reflects the gap: `src/registry/session-routes.test.