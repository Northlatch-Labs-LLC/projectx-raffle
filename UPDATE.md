# PROTOCOLX DRAWS — protocolx.io — UPDATE

**READ THIS FILE FROM THE TOP. Newest first.** The entry below the title is the current state;
everything under it is history, in reverse. Stop reading when you know enough.

**This is the governing document.** Where it disagrees with a plan, an audit, a code comment or
anything a desk told you, **this wins** — and the newer entry wins over the older one. An older
entry that contradicts a newer one is not a conflict to resolve; it was already superseded.

Never edit an old entry to agree with a new one. Never delete one. Add, and say what you
superseded. Append with `operations/watcher/note-update.sh draws "<summary>"`.
Law: `operations/company/UPDATE-FILE-LAW.md`.

---

## 2026-08-31 · Copy-matches-contract fixes are MERGED and LIVE — the ten-place payment claim is closed; supersedes the Open lines below

**Who:** desk audit (read-only verification) · **Where:** production protocolx.io + main at `e33dbfd` · **Ref:** PRs #16–#19

Supersedes the two **Open** lines in the entry below. PR #16 (`fix/copy-matches-contract`) landed the payment-story corrections in four named commits: the party that actually refunds is named and the fee timing stated; the postal free route is conditional on an address that exists; what an organiser can do to the draw is said where the promise is made; the chrome says competition, not raffle. PRs #17–#19 followed (held-five fix, governing document committed, comment hygiene).

Verified 2026-08-31 against the live site: the meta description now reads *"The prize is the organiser's promise, and we name them"*, and a repo-wide grep at HEAD finds zero instances of the contract-pays-the-winner phrasing. The remaining findings from the 2026-08-30 audit beyond these PRs were NOT re-verified line-by-line — the audit file stays the worklist; this entry closes only the headline claim.

---

## 2026-08-30 · Copy audit found 107 findings — the worst is a false claim about who pays

**Who:** Lexi (audit) · **Where:** `operations/copy-audit-protocolx-io-2026-08-30.md`

**The site says the contract pays the winner. It does not.** `sui-contracts/sources/raffle_v1.move:34-36`
in its own words: *"the draw moves no money at all. It records a winner and stops. Every payment
is a separate claim."* And `:7`: *"This contract never holds a prize."* Escrow goes to the
**organiser** via `claim_operator_proceeds`; the prize is the organiser's own promise, delivered
off chain.

The claim is live in **ten places** — the sitewide meta description (`layout.tsx:23`), the PWA
manifest (`manifest.ts:15`), the OG card, and the homepage at `page.tsx:275, 118, 147, 95-97,
194-195, 187-188, 202`.

- **Open:** a session is working this now, instructed to verify the contract first-hand rather
  than trust the audit. Nothing merged.
- **Open:** 106 further findings, unstarted. 5 of them are places the copy claims LESS than the
  contract delivers.
- **Held for the Master:** anything touching free-entry rules, prize terms or licensing.
