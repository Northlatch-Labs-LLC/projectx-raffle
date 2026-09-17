# ProtocolX Draws — arrival to receipt

**2026-09-17 · the lead engineer's map · not committed, not law**

You asked for the product complete: from the moment somebody reaches the domain to the moment
they hold a receipt. This is what is actually there, what is actually missing, and the two
decisions only you can make. Everything below I checked in the repository or compiled; nothing in
it is assumed.

---

## The finding that reframes the job

The application is not a prototype. `/raffle/[id]` builds a real `buy_tickets` transaction
through dapp-kit and submits it. `/verify/[id]` renders on the server, reads `close` and `draw`
from the chain, and puts the two timestamps on screen in order — because the order is the entire
argument, and a page that exists to be sent to a sceptic has to survive being sent to one. There
are 26 routes, a database-backed organiser application queue, an admin cap flow, a mutation-test
script and 102 web tests.

So this is not "build the product". It is **three finishing problems**, and only one of them is
large.

---

## Journey 1 — the entrant, paid competition

**Today, end to end, with the break marked:**

```
  land on  /                         v3 skin
     ->    /competitions             v3 skin
     ->    /raffle/[id]              v3 skin, client-side
     ->    CONNECT A SUI WALLET      <-- the wall
     ->    buy_tickets               real transaction, real escrow
     ->    close (permissionless)    anyone, time-based
     ->    draw                      Sui Random, entry not public
     ->    /verify/[id]              server-rendered receipt
```

Everything in that column works. One step in it disqualifies the product for the market you named.

A person who saw a competition on Instagram is not going to install a browser extension, write
down twelve words, buy SUI on an exchange that wants their passport, and bridge it, in order to
enter a draw for a Steam Deck. This is not a UX complaint. It is the reason the paid product can
only ever be sold to organisers whose audience is already on chain, and that is a rounding error
next to the market you are actually going after.

Your `/for-organisers` page states the requirement plainly, in a paragraph that is honest and
also the single most expensive paragraph on the site: it tells a prospective organiser, before
they have been persuaded of anything, that their entrants need a wallet and SUI from an exchange.

**What is missing here: nothing.** This journey is finished. It is finished for the wrong
audience.

---

## Journey 2 — the entrant, giveaway

This is the product. As of this morning the contract exists — `giveaway_v1`, 44 tests, in the
same package — and **nothing in the web application knows it exists.**

The contract deliberately requires no wallet, because a zkLogin address is an ordinary address
and a sponsored transaction is an ordinary transaction. `take_free_seat` takes no coin at all.
What that buys you is this journey:

```
  land on  /giveaway/[id]            a page, not an app
     ->    "Continue with Google"    zkLogin: no wallet, no seed phrase, no exchange
     ->    take_free_seat            sponsored: the entrant pays no gas either
     ->    "you are in, seat #412"   in under fifteen seconds, on a phone
     ->    close / draw              same guarantees as the paid product
     ->    /verify/[id]              the same receipt, and it names them or it doesn't
```

Not one step of that exists in the app yet. It needs, in order:

1. **A zkLogin sign-in.** Ephemeral keypair in the browser, Google OIDC, a user salt, a ZK proof,
   address derivation. `@mysten/sui` ships the primitives; there is no dependency to add. There
   is a salt to store per user, which is a database row and a policy decision about what happens
   when someone loses access to the Google account.
2. **A gas station.** Someone has to sign as gas payer. See the fork below.
3. **The pages.** `/giveaways`, `/giveaway/[id]`, the seat confirmation, and the deposit variant
   for anyone who wants sybil resistance instead of sponsorship.
4. **A reader.** `app/chain/client.ts` reads `raffle_v1` only; it needs the giveaway equivalents
   and `/verify/[id]` needs to recognise both.

---

## Journey 3 — the organiser

```
  land on  /for-organisers           v3 skin, and see Journey 1's wall
     ->    /organiser/apply          514 lines, database-backed, real
     ->    admin approves            /admin, cap flow, real
     ->    /organiser                creates a raffle on chain, real
     ->    draws, claims proceeds    real
```

Also finished, also in the old skin, and it has one gap the new product opens: an organiser who
runs a **sponsored** giveaway is spending money on gas for strangers. There is nothing anywhere
that tells them how much, caps it, or bills it. A sponsored giveaway with an uncapped seat count
is an uncapped invoice. `max_seats` in the contract is the cap — the web surface has to make
that visible as a budget, in pounds, before they press create.

---

## The seams

**Three design systems are live in one application.** `v3.module.css` + `app/v3/Chrome`, the new
Tailwind v4 token set under `app/v4`, and `weir-skin.css`. Every functional page — the ones that
take money and show receipts — is in v3. Every page that looks like the product you want is in
v4, and the v4 pages link out to `/competitions` and `/organiser/apply`, which are v3. A visitor
crosses that seam on their second click.

Two front doors is not a styling problem. It is the reason five or six iterations have not felt
like a product: each iteration has built a better *front*, and the front has never met the back.

**So: v4 becomes the site, or it gets deleted.** There is no third option that is honest. My
recommendation is the former, done as a promotion rather than a rewrite — `/v4/*` moves to `/*`,
the old marketing pages retire, and the functional pages (`/raffle/[id]`, `/verify/[id]`,
`/results`, `/organiser/*`, `/operator`, `/admin`, `/legal/*`) keep every line of their logic and
change only their chrome and tokens. Their logic is the most tested code in the repository and I
am not proposing to touch it.

---

## The fork only you can decide: the gas station

Sponsored transactions need a funded key that signs as gas payer, online, for every entry. There
is no version of "the entrant pays nothing" that does not have one. Two ways to hold it:

**A. Enoki.** Mysten's managed service. zkLogin proving and gas sponsorship, both hosted. It is
days of work instead of weeks. It is also a third party in the entry path of every giveaway, an
API key, and a dependency whose pricing and existence are not yours.

**B. Self-hosted.** Your own proving endpoint and your own gas station: a small signing service
with a hot key holding float, rate limits, a per-giveaway budget, and an allowlist so it only
ever signs `take_free_seat` on giveaways this platform created. Weeks, not days. It is also the
only version consistent with what you have told me twice — that you do not want services
anywhere and are building everything your own.

I think **B**, and I think the way to get there without stalling is to build the sponsor as an
interface with two implementations, the self-hosted one first. But this is a standing-key
decision with real money behind it and I am not going to quietly pick one and hand you the bill.

The second decision, smaller: **which giveaway shape ships first.** Sponsored is the one that
sells; deposit-backed is the one that survives ten thousand throwaway Google accounts. The
contract does both from the same module, so this is a product-order question, not an engineering
one. My recommendation is to ship the **deposit** shape first — it needs no gas station at all,
so it is buildable this week and it proves the whole giveaway path end to end — and to add
sponsorship once the station exists.

---

## Build order

Each of these is independently shippable and each leaves the site working.

| # | What | Depends on | Why here |
|---|---|---|---|
| 1 | Promote v4 to `/`, retire the old marketing pages | nothing | one front door; every later step lands in one place |
| 2 | Re-skin `/raffle/[id]`, `/verify/[id]`, `/results` in v4 tokens | 1 | the seam closes; no logic touched |
| 3 | Giveaway reads in `app/chain/client.ts` + `/verify/[id]` recognises both | nothing | the receipt is the product; it must cover the new shape before the new shape ships |
| 4 | `/giveaways` and `/giveaway/[id]`, **deposit shape**, wallet entry | 2, 3 | full journey, no gas station, no zkLogin |
| 5 | Publish `giveaway_v1` as a package upgrade | 3, 4 | adding a module is upgrade-compatible; nothing existing changes |
| 6 | zkLogin sign-in | your fork decision | removes the wallet |
| 7 | Gas station, sponsored shape, organiser budget in pounds | 6 | removes the last cost, and bounds yours |
| 8 | Organiser-facing pricing and billing for sponsored gas | 7 | do not ship 7 without this |

Steps 1–5 are all buildable now, against things that exist, with no decision from you outstanding.
That is where I will go next unless you send me elsewhere.

---

## What is not on this list, and why

**Random.org.** You named them as the thing to go after. I want to be precise about what the
comparison is, because the wrong version of it is a losing argument. Random.org draws a number
from atmospheric noise and gives you a certificate that they drew it. What they cannot give you
is proof that the entrant list was final before the number existed — because the list never went
near them. That is the one thing every person disputing a result asks about, and it is the thing
`close`-then-`draw` answers structurally: the draw transaction aborts unless the state is already
CLOSED, so the order is not a policy, it is a failure mode. That argument is already written, on
`/verify/[id]`, in prose I would not improve on. It does not need a comparison table. It needs to
be the first thing a visitor reads instead of the fourth.

**A pricing page with numbers I cannot source.** The `5%` weir fee and `0.5%` draws fee are
written into page copy and are not in `products.ts`. Two places, one number, no owner. Before
pricing goes on a commercial front page it gets one source in the repository.

**The sample bundle on `/verify`.** `--pr 482`, `sha256:8f42…`. It is a plausible-looking digest
of nothing. On the page whose subject is that digests are checkable, it is the defect the product
exists to remove — the same mistake as the invented receipt I pulled off the v4 home page last
night, in a quieter place. It should be a real bundle from a real run, or clearly marked as a
shape rather than a value.
