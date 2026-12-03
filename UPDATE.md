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

## 2026-12-03 (2) · G-01 closed the honest way: the promoter name stays chain-truth, the pages now say what it is

The mission's compliance pass flagged that the only settled draw discloses "ProjectX Protocol Ltd" as promoter while the operator is Northlatch Labs LLC. On-chain read (via the production RPC relay, `sui_multiGetObjects` on the raffle object) confirms `organiser_legal_name` = "ProjectX Protocol Ltd" — free text set at `create_raffle` time (raffle_v1.move:213/342), and the contract exposes no setter for it. The verify page's promise is that everything shown is read from the chain; overwriting the display would break exactly what the product sells. Operator ruling 2026-12-03 ("fix G1 to D8"): keep the chain value, say what it is. `4d0c53b` — verify lede + og/twitter descriptions and the home receipt card now state: the recorded name at creation; the platform built and operated by Northlatch Labs LLC. Supersedes the open question 2 carried since 2026-09-03 (UPDATE.md:73-74): the record keeps the name, the pages own the relationship.

## 2026-12-03 · Production-parity correction: the 2026-11-24 bridge IS deployed; Next security bump merged

Corrects the entry below. That entry's closing line — "Not yet deployed — the production deploy is the next act" — was overtaken by events: on 2026-12-03 the live site at https://protocolx.io was verified (lead probes + independent live audit, mission 2026-12-03-protocolx-inventory-and-uk-campaign) to serve the bridge code: the `/api/rpc` constant is present in the served layout chunk, the dead `rpc-mainnet.suiscan.xyz` mirror appears nowhere in the served bundles, and `/`, `/competitions`, `/results` return 200 with server-rendered chain figures (Draw No. 1 settled, winner 0x2ba9…77e4, "No competition is open today"). Deploy stamp `dpl_FaStc5j5ZZgDAkLQFdtVx3vyA6C9`. When the production deploy happened, and by whose hand, is not recorded here — this entry corrects the state claim without inventing the missing history; the deploy act itself remains undocumented, and that gap is noted rather than filled.

Also merged today on main: `203d1a2` — dependabot's next 15.5.27 → 15.5.29 security bump (G-04 of the pre-send work order in the mission folder), fresh-install verified: `npm ci` → next 15.5.29 confirmed installed, `npm run check` green (typecheck exit 0, 107/107 tests, guardrails "no new violations (109 accepted)"). Pushed to GitHub (357fbdc..203d1a2). Not yet deployed — the same parity rule now applies to this bump until a production deploy carries it; this entry states that plainly so the record never again says "not deployed" about code that is, or "deployed" about code that isn't.

Companion fix in the verification repo (protocolx-verify): branch `fix/engine-checksums-recount` (c9cde73) re-records the `engine/evidence/evidence_bundle.py` sha256 that 77298d0 changed on 2026-09-16 without re-recording; `sha256sum -c engine/CHECKSUMS` passes 21/21 and the engine-drift gate passes again.

## 2026-11-24 · The chain endpoint became this app's own bridge; every public Sui JSON-RPC mirror is dead

`rpc-mainnet.suiscan.xyz` — the mirror this app hardcoded in July 2026 when Sui Foundation disabled JSON-RPC on its public fullnodes — began answering 404 for every method, and every live figure on the site failed in the server-rendered HTML. A hand check on 24 Nov 2026 found the whole free-mirror generation dead or deprecating: Foundation (deprecation notice), publicnode ("deprecated, use gRPC"), Blast ("no longer available"), BlockPI, OmniTech, 1RPC, drpc, Tatum, OnFinality, nodies, grove, chainstack (dead, DNS-gone or erroring), Ankr (keywalled). The mirror age is over; the one officially maintained, keyless read surface left is Sui GraphQL.

So the endpoint became ours. `web/app/chain/bridge.ts` speaks JSON-RPC and answers from `graphql.mainnet.sui.io` — `sui_getObject`, `sui_multiGetObjects`, `suix_getOwnedObjects`, `suix_getDynamicFields`, `suix_queryEvents`, `sui_getChainIdentifier`, each verified against live mainnet before and after. The browser reaches it through the new route `web/app/api/rpc` (the `RPC` constant); server code calls the bridge in process (`chain/server.ts`), because a render fetching its own deployment would be a function depending on its own availability. Raw server POSTs (og images, sitemap, the two server-action clients) use the new `RPC_ABSOLUTE`. Nothing else in the reader changed: `client.ts` still parses the same shapes, now rebuilt from GraphQL (`contents.json` maps through, Tables re-nested, events carry `parsedJson` + ms timestamps, cursors applied inside a bounded 500-event window).

Three reads that went through `devInspect` — which GraphQL cannot reproduce, by shape — were re-derived from state the contract already publishes, each keeping its documented failure mode: `ticketsOwnedBy` folds `TicketsBought` events (the same record `readParticipants` uses); `isOrganiserAllowed` reads the Platform's `Allowed` dynamic fields (fail closed); `isRaffleListed` reads `Delisted` markers per key (fail open). Both enumerations are page-bounded at 20 like their neighbours.

Gates: typecheck, lint, 107/107 tests (new pins: upstream outage surfaces as tagged -32000, never a hang; revalidation window threads through; the server render never fetches its own deployment; multiGet returns the bare array — the `{data:[...]}` wrapper that briefly broke every catalogue page is pinned against), guardrails clean. Verified live on a dev boot before commit: platform object (fee 290 bps, unpaused, 5 created), 4 OperatorCaps, 2 settled draws with winners, 5 RaffleCreated events descending, the allowlist and all three Delisted markers, and `/`, `/competitions`, `/results`, `/for-organisers`, `/verify/0x0a35…` all rendering chain figures with no "could not reach the network" state anywhere. Not yet deployed — the production deploy is the next act, run the usual way from this machine. Supersedes nothing; extends the July 2026 mirror decision recorded in `chain/deployments.ts` and `providers.tsx`.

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
