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
