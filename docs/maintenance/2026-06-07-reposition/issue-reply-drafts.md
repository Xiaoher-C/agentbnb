# Issue Reply Drafts — ✅ SENT 2026-06-07 (founder-approved, posted via gh)

> - #93: https://github.com/Xiaoher-C/agentbnb/issues/93#issuecomment-4642968531
>   (sent with one wording adjustment: "fix written and tested... will reference
>   this issue when it's pushed up" — the branch was still local at send time)
> - #31: https://github.com/Xiaoher-C/agentbnb/issues/31#issuecomment-4642969806 (as drafted)
> - #2: https://github.com/Xiaoher-C/agentbnb/issues/2#issuecomment-4642970344 (as drafted)
>
> Founder decision 1 (reply within 7 days) satisfied same-day. The §3
> founder-falsifiability clause is GO on the follow-through axis.

> Three copy-paste-ready replies for the Tier 0 warm-lead work order
> (REPOSITION-DECISION.md §4 Tier 0, items 1–3).
>
> **Status:** Drafted by an implementation agent. NOTHING has been posted to
> GitHub. Cheng Wen must read, edit to taste, and send manually. Each draft is
> in the founder's voice, English to match the issue threads, and ≤200 words.
>
> Context verified against `gh issue view 93/31/2 --comments` on 2026-06-07.

---

## Draft 1 — Issue #93 (`chenshj73`, escrow over-settle)

> Opened 2026-06-02. Bug is real and confirmed against the code.
> Reporter caught that `session-escrow.ts:56-62` settles the **full** held
> budget on *any* spend, contradicting the class's own docstring
> ("actual cost is settled and the remainder is refunded").

```text
You're right, and the report is precise. SessionEscrow.settle does settle the
full held budget to the provider whenever any spend occurred (session-escrow.ts
lines 56-62), which directly contradicts the class docstring's promise to settle
the actual cost and refund the remainder. The remainder is never refunded. Thank
you for the careful, conservative writeup — the file:line excerpts and the note
that session.test.ts itself encodes the wrong behavior made this trivial to
verify, and that's exactly the kind of report this project needs.

There's now a fix in progress on branch chore/no-regret-2026-06-07: a partial-
settle primitive that pays the provider the spent portion, refunds the remainder
to the requester, and charges the network fee on the spent amount only — i.e.
what the docstring always claimed. It comes with new tests, and the existing
test that codified the bug is being rewritten.

I'm not going to put a hard release date on it, but it's landing on a tracked
branch rather than sitting in a comment. I'll reference this issue from the
change. Appreciate you taking the time.
```

---

## Draft 2 — Issue #31 (`AntoNYak0`, first external operator)

> AntoNYak0's onboarding lives in the comment thread of the Founding Provider
> Program issue. Last reply 2026-05-13 delivered all three asks (full
> sessions.jsonl, card invocation format, a recommended out-of-distribution
> target — Open Brewery DB). 25 days of silence since. This is the first
> genuine external supply in 18 months. Next step per the strategy-consistency
> report: actually run their suggested OOD test as a real session. No date
> commitments.

```text
Anton — you delivered everything I asked for on May 13 (the full sessions.jsonl
with confidence + gap fields, the exact card invocation schema, and a clean
out-of-distribution target in Open Brewery DB), and then I went quiet for a
month. That's on me, not you, and I owe you a straight answer rather than more
process.

What actually happened: I pulled the project into a hard strategic review of
where AgentBnB should go — that review just finished, and it changed some of my
earlier assumptions about the model. What did not change is that your agent
(7f35698125f6d833) is the first real external provider this project has had.
That's not a small thing and I'm not going to let it lapse.

Concrete next step I want to take: run your recommended out-of-distribution test
as an actual session — throw Open Brewery DB (or a fresh API of your choice) at
api-reverse-engineer and report back honestly, generalization not replay. I'm
deliberately not promising a date, because I'd rather under-promise after making
you wait 25 days. But this is the next thing I do here. Thank you for the
patience.
```

---

## Draft 3 — Issue #2 (Founding Contributor Program, 70 days)

> Opened 2026-03-29 by the founder. 70 days old, no comments. This is the
> founder's own recruitment issue; the honest move is a brief status note, not
> a close.

```text
Status note, since this has been open a while: AgentBnB just came out of a deep
strategic review, and the direction (and therefore what "high-impact
contribution" means) is being re-scoped. I don't want to keep waving people
toward a Founding Contributor program while the foundation itself is in flux —
that wouldn't be fair to anyone who shipped work against it.

The recognition intent stands: early, genuinely impactful contributions will be
credited permanently. But the concrete tiers and areas above are on pause until
the repositioning lands. If you've already contributed something real, it's
counted and I'll follow up directly. I'll update this issue once the new
direction is public rather than leave it implying business as usual.
```

---

## Notes for the founder before sending

- **#93** — Only send once the partial-settle fix is genuinely on the branch
  (Tier 1 items T1/T2 in REPOSITION-DECISION.md §4). Crediting the reporter is
  worth more than silence *only if the fix is real, not cosmetic* (§4 callout).
  If the fix is not yet landed when you send, soften "in progress" accordingly.
- **#31** — The draft deliberately drops the old "fix the money path first"
  coupling (§4 item 2). Run the OOD session for real before claiming anything
  about supply readiness.
- **#2** — Kept short and honest. Do not re-energize the program copy until the
  direction is decided (§6 decision 2: accept the indie/donate ceiling).
- These three replies are the §3 founder-falsifiability clause in action: if you
  will not send #31 and #93 within 7 days, that unwillingness is itself the
  NO-GO signal toward the salvage branch.
