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

## 2026-09-17 · The live contract is one commit behind this repository: the draw-horizon ceiling was never published

Established with `sui client verify-source` against mainnet, not inferred. The finding:

- HEAD's `raffle_v1` does **not** match the package at `published-at`.
- The source as of `0263652^` — the commit before "Add on-chain draw-horizon ceiling to raffle
  creation" — verifies exactly, and the tool fetched toolchain 1.77.2 to do it, so this is a real
  source difference and not a compiler-version artefact.

So `0263652` is in this repository and is not on chain. **The live contract does not enforce
`MAX_DRAW_HORIZON_MS`.** A raffle created with a typo'd draw year would be accepted by the live
package and would strand its escrow in CLOSED, which is the exact failure that commit was written
to prevent.

Present exposure is bounded but not zero. The organiser console enforces the same ceiling in
TypeScript (`app/domain/raffle.ts`, `app/organiser/page.tsx`), so nobody creating a raffle through
the interface can set one. The gap is a direct call to the contract, and creation is allowlisted,
so it takes a vetted organiser calling the package directly. That is a small set of people, and it
is not nobody.

Consequence for the giveaway module: an upgrade publishes the whole package, so the first upgrade
that ships `giveaway_v1` also ships the draw-horizon ceiling. That is the right outcome and it
must be a decision rather than a rider — it is recorded here so that whoever runs the upgrade
knows both modules are in it.

Standing gap this exposes: nothing in the check suite compares local Move source against the live
package, so source and chain can diverge silently and did. `sui client verify-source` is the check
that would have caught it on the day.

## 2026-09-17 · `giveaway_v1` added to the raffle package: free-to-enter draws, sponsored or deposit-backed. Branch `design/v4-commercial-surface`, not merged

A second module beside `raffle_v1`, in the same package, for the product that the raffle contract
structurally cannot be: a promotion where nobody pays for anything. It is unpublished — this
entry records that it exists, builds and is tested, not that it is on chain.

**The invariant it is built around.** Every coin that enters `deposits` leaves to the address that
placed it, and to no other address, in every reachable state. No fee on a deposit, no operator
claim, no sweep, no forfeiture, no expiry. One function takes anything out of that balance and it
pays the sender. That is what makes a deposit a returnable stake rather than consideration, and
the contract is the evidence for the claim; a contract that could keep the money would be no
evidence at all.

**Two shapes, one module.** `deposit_amount == 0` is the sponsored shape: the entrant signs
`take_free_seat` and pays nothing, including gas, when the organiser sponsors the transaction.
With zkLogin that is a Google sign-in and no wallet, no seed phrase, no exchange — which is the
objection that has been in the way of every consumer-facing version of this product. Non-zero is
the deposit shape, which exists because an entry that costs an honest entrant nothing costs a
sybil nothing too; a returnable deposit does not make addresses scarce, it makes holding them
expensive for exactly the window that matters.

**What was decided, and why it is the way it is.** One seat per address, hard, with no top-up and
no second seat. No Fenwick tree — every seat weighs one, so the draw is a uniform selection over
the seats taken and a prefix-sum structure would be maintained to answer a question nobody asks.
The deposit unlocks at the seal and not before, because a withdrawal path open during entry hands
the sybil their capital back and leaves the deterrent as theatre; the seal is permissionless and
time-based, so nobody can hold the money locked by refusing to call it. `cancel` is refused once
the list is sealed, so an organiser cannot read the entrant list and then decline to run it. A
giveaway nobody entered seals to `CANCELLED` rather than `CLOSED`, because `CLOSED` has no other
exit and an escrowed prize would be stranded there. An optional on-chain prize sits in a dynamic
field, fundable only while open and claimable only by the drawn winner, returnable to the
organiser only out of `CANCELLED`.

**Inherited, deliberately.** Admission and the pause switch come from the raffle platform: a
giveaway may only be created by an address already vetted to create raffles. One allowlist, one
admin object. Nothing else crosses — this module holds no treasury and charges no fee, so it
never needs the platform cap and takes the platform immutably.

**Verified.** `sui move build` clean, `sui move build --lint` reports nothing, `sui move test`
135 passed / 0 failed (44 of them new). Both draw entry points are `entry` and not `public`, for
the composition reason set out at the top of `raffle_v1`. Toolchain is the mainnet CLI 1.79.1,
run locally; no part of this was reasoned about without compiling it.

## 2026-09-05 · The `/|\` glyph removed from every file header; main is `70ec847`, pushed

On the owner's ruling of 2026-09-05 the three-character glyph after `@projectx.sui` in every `Built-by` header line is gone; the attribution stays. Scraped copies of these files rendered it as runs of escaped backslashes. One sed over every tracked text file, only header lines changed, `git grep` for the glyph returns nothing tracked. Landed on main by fast-forward from `chore/drop-the-mark` and pushed to GitHub; no deploy, because no rendered byte changed. The commit trailer is now `Built-by: @projectx.sui` then `Co-authored-by: Kaela <kaela@projectxprotocol.dev>`.
## 2026-09-04 · Security sweep: this file's convention corrected going forward

Every entry above and below this one stands as written; law here is never edited, only
superseded by a newer entry, and this is that entry. The estate's security desk swept every
repository this company holds for material meant to stay on the local machine and found, among
entries in this file, a decision quoted word for word and the paths of internal documents named
directly. Neither belongs in a file whose only job is telling the next reader what changed, why,
and what was verified.

GOING FORWARD: an entry may state that a decision was made and by whom in role terms, never quote
the decision's exact wording, and never name the path of an internal report, state file or desk
tool. Where the fact of a decision matters to the next reader, it is stated as a fact, not as a
quotation or a path. Findings sit on this repository's own `security/eyes-only` branch; the estate
sweep's own report is a desk document and is not named here on purpose.

## 2026-09-03 · MERGED, PUSHED, DEPLOYED. Main is `f11aa5a` (merge of `truth/protocolx-io`): the home page and llms.txt state the record as it is — one settled draw ever (the proving run), no competition open, the promoter as the contract records it; no price or fee figure changed; AMOE and disclaimer untouched. Web typecheck, lint and 102 tests exit 0 before the merge. Pushed to GitHub. Deployed from this laptop by `vercel pull` / `vercel build --prod` / `vercel deploy --prebuilt --prod` with the project's identifiers in the environment (Vercel project `projectx-raffle`, root directory `web`), aliased to https://protocolx.io; live llms.txt read afterwards carries the corrected text. Deploy recorded in the estate ledger. The one-merge-a-week rhythm was broken tonight on the owner's explicit word to ship everything that was ready. Supersedes the "staged, unmerged" entry below.

## 2026-09-03 · Branch `truth/protocolx-io` staged, unmerged — the Master's truth-pass order

**Who:** engineering agent on the chief technology officer's dispatch, under the Master's order
2026-09-03 ("present that we are less and be more, than present more and be less") · **Where:**
branch `truth/protocolx-io`, created from `main` at `868b35c` · **Ref:**
`work/reports/2026-09-03-product-truth-pass-claim-ledger.md` §6–§7; rows 221–237 of the CSV
beside it.

`web/app/page.tsx`, `web/app/llms.txt/route.ts`, staged with `git add`, not committed:

- Hero ticker (row 220): heading and caption now say plainly this is an illustration, not a real
  draw, and point at `/results` for the one that is real.
- "Next competition · being prepared" panel (row 225): now reads "No competition is open today.
  Organisers can apply below." — this branch of the page only renders when nothing is open, so the
  words now match the state that triggers it.
- Organiser's-return intro and the compliance card (rows 226–227, 230): prefixed "What we expect"
  and "one organiser so far — us"; the CAP Code sentence dropped the claim of writing "assurances"
  in favour of "compliance is the organiser's, and we are not counsel" (both places this line
  appears, lines ~437 and ~477).
- `llms.txt`: the audit sentence now says "digest-verified against its published source" rather
  than "source-verified" (row 235 — suiscan's own source-verification badge was not checked
  tonight, and the thing actually confirmed is the build digest matching `ci-expected-digest`, per
  the Move gate below); the Weir line now matches how weir.social itself describes Weir — paid
  posts and subscriptions, staking as a second income, closed alpha (row 236).

**Not changed, and why.** The receipt card's promoter label (`settledDemo.organiserLegalName`,
row 224) reads live from the chain/DB record for the one settled draw and currently shows
"ProjectX Protocol Ltd" — not the company's legal name (Northlatch Labs LLC). This is data, not
copy, and a legal question the ledger raises as open question 2; no code change was made pending
the Master's word on which name the record should carry. The "Source-verified" badge at
`web/app/page.tsx:83` (ledger row 218) is outside this branch's assigned row range (221–237) and
was left alone. The stray worktree under `web/.claude/worktrees/nifty-maxwell-72f53b/` that fails
`guardrails.py` (see the gate-run entry below) was not moved — it is a live linked worktree on
another branch, and moving another agent's checkout was judged out of scope for a copy-only pass;
it is not caused by, or fixed by, this branch.

**Claims changed: 7** (rows 220, 225, 226, 227, 230, 235, 236). Unmerged. Nothing pushed,
committed or deployed.

---

## 2026-09-03 · Gate run on this laptop FAILS on guardrails because of a stray worktree inside the tree; main at `868b35c`, clean; Move gates green

**Who:** engineering agent on the chief technology officer's dispatch · **Where:** `main` at `868b35c`, 0 dirty files, `main...origin/main` per the local ref (not fetched) · **Ref:** `work/state/gate-runs.json` id `projectx-raffle`; report `work/reports/2026-09-03-engineering-gates-for-every-solution.md`

**Web (`web/`, `npm run check`), 20 seconds, exit 1.** `tsc -p tsconfig.json --noEmit` clean; `eslint . --max-warnings 0` clean; `node --test` → `tests 102 · pass 102 · fail 0`; `python3 ../scripts/guardrails.py` → **`6 NEW violation(s)`** (`server-action-auth` 2, `tokenised-colour` 4), `109 pre-existing accepted`. **Every one of the six is a path under `web/.claude/worktrees/nifty-maxwell-72f53b/`** — a linked git worktree on branch `projectx.sui/sleepy-turing-b63e9d` at `1323d0c`, git-ignored by `.gitignore:21 web/.claude/`, which `guardrails.py` walks because its `SKIP_DIRS` does not include `.claude`. Main's own files raised no new violation. `git worktree list` also shows a second worktree at `.claude/worktrees/determined-bohr-fd8df0` (`projectx.sui/clever-lewin-4394ee`) and two `prunable` entries pointing at dead session scratchpads. Nothing was moved, removed or edited; the gate is recorded as **fail** with this cause.

**Move (`sui-contracts`), 16 seconds.** `sui move build --dump-bytecode-as-base64 --no-tree-shaking` at `sui 1.78.1-homebrew` → digest `0426e587…80a4` **matches `ci-expected-digest`** (CI pins 1.77.2; the digest agrees across the two compilers). `sui move test` → `Total tests: 91; passed: 91; failed: 0`.

**Result: fail** (web guardrails). What closes it is the desk's: move the stray worktree out of the tree (never delete; `git worktree move` keeps it), or teach `guardrails.py` to skip `.claude/`, and re-run.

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
