// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
import type { FreeEntryRoute, SkillQuestion } from '../domain/raffle';
import { SITE_HOST } from '../site';

/**
 * Where the contract lives, and the things it deliberately does not store.
 *
 * Mainnet only. There is no network switch and no testnet build: a competition sells real
 * tickets for a real prize, so an interface that can be pointed at a practice chain is an
 * interface that can take somebody's money on the wrong one. The contract is published once and
 * this app talks to that publication.
 *
 * The skill question is not on chain. It gates this interface and nothing else, so the contract
 * has no field for it and no opinion about it — see the note at the top of domain/raffle.ts. The
 * same is true of the free entry routes and gas sponsorship: they describe how the promoter runs
 * the competition around the contract, not what the contract enforces.
 */

export interface Deployment {
  readonly packageId: string;
  /**
   * The digest of the current package object, as the chain itself serves it.
   *
   * A package id says *which* object to call; the digest is the chain's fingerprint of *what
   * that object is* — change one bytecode byte in an upgrade and the id moves with it, but the
   * digest is what a sceptic can re-read off the object today and compare against. Without it,
   * "the contract" on a public page points at an id with no stated content, and a reader
   * holding a copy of the bytecode has nothing to check it against (finding #57: the verify
   * page published the ids and no digest).
   *
   * Not the tx digest of the upgrade, and not a local build digest — the object digest, read
   * back off mainnet. Where it came from is stated in `digestSource`, so the page can say so
   * honestly instead of implying a stronger provenance than it has.
   */
  readonly packageDigest: string;
  /** How `packageDigest` was obtained. `chain-capture`: read from the live object on mainnet. */
  readonly digestSource: 'chain-capture';
  /** UTC date `packageDigest` was captured, e.g. `2026-11-26`. Stated beside it on the page. */
  readonly digestCaptured: string;
  readonly platformId: string;
  /** The payment coin. Decimals and symbol are the coin's, not a preference. */
  readonly coinType: string;
  readonly decimals: number;
  readonly symbol: string;
}

export interface RafflePresentation {
  readonly question: SkillQuestion;
  readonly freeRoutes: readonly FreeEntryRoute[];
  readonly gasSponsored: boolean;
  /**
   * The promoter's postal address, in full, as an entrant would write it on an envelope.
   *
   * Absent by default and absent everywhere else in this codebase: the promoter disclosure block
   * publishes legal name, country and contact email, and nothing publishes a postal address. A
   * postal free entry route that says "send it to the promoter's registered address" is therefore
   * a route nobody can use, which is worse than no postal route at all — the free route is the
   * legal spine of a paid-entry prize competition and it has to actually work.
   *
   * So the postal route is generated from this field and only from this field. Supply the address
   * here — in `PRESENTATIONS` for one organiser, or in `DEFAULT_PRESENTATION` for all of them —
   * and the postal route appears, correctly addressed, on the competition page, in the rules and
   * in the disclosure block. Leave it out and the online route stands alone. Restoring the postal
   * route is one value, not a code change.
   */
  readonly promoterPostalAddress?: string;
}

/**
 * `packageId` is where calls go; it moves on every upgrade. Types never move — a Move struct is
 * named for the package that *defined* it, so `Raffle`, `OperatorCap` and every event stay on
 * `0x44a9e92e…` forever. Filtering owned objects or events on this id after an upgrade returns
 * an empty list that is indistinguishable from "there are none", which is the failure that cost
 * V1.0.1 its revenue ledger for a week.
 *
 * Upgraded 11 Aug 2026 (digest BDce2g9J6aMYfpu8JKbsW5bFrhZ9EJJfZD62dwvFoVvW): `create_raffle`
 * now aborts and `create_raffle_v2` replaces it, taking a Clock so the schedule can be checked
 * against wall time rather than only for internal ordering.
 *
 * Upgraded 25 Aug 2026 (digest BwSct853C6Xg4iTSjGgisXDsqEx9tpD9tjBeT1KsgegH): three audit fixes.
 * `close` now judges the minimum on tickets somebody paid for rather than on `sold`, which counts
 * entries the organiser granted; the platform fee no longer waits on the organiser's claim, so a
 * lost operator cap can no longer strand the escrow; and a sold-out raffle can no longer be
 * cancelled after its entrant list is public. Calls must target the id below to get any of it —
 * an old package id keeps executing the old code and reports success while doing it.
 *
 * Upgraded 26 Aug 2026 (digest D2zXQHXmi2Lwbm4i1XsDEJch8p4aorzJsCsLQES82us9): `deposit_to_treasury`
 * makes `withdraw_platform` reachable at last — nothing had ever joined the treasury, so it aborted
 * for any non-zero amount while `platform_treasury` reported zero. And `cancel_before_close` is
 * `cancel` with the clock consulted; `cancel` is public and could not take a `&Clock` without
 * breaking organiser integrations, so point organiser tooling at the new one.
 *
 * The digests above are the upgrade *transactions*. The deployed package object's own digest is
 * `DEPLOYMENT.packageDigest`, captured from a live mainnet read on 26 Nov 2026 — that is the
 * number a reader can re-check against the object at the id below, today, without trusting this
 * file. The verify page prints it, reads the object live, and says so when the two disagree.
 */
export const ORIGINAL_PACKAGE_ID =
  '0x44a9e92e005b9375750045304268ea57e86f8a16a68dfac41f593d771cf40a6a';

export const DEPLOYMENT: Deployment = {
  packageId: '0xb475146208b53d16c3498c9757d623386c17fc197df544386ed496a74e79f8ee',
  packageDigest: '2Wmw3Aaup3ingY2epgqG1Ro4nBU3yribDMCabNe3HXYo',
  digestSource: 'chain-capture',
  digestCaptured: '2026-11-26',
  platformId: '0x34acee63ae42f4d1e644375703ea65c041c6469e8921c55a5c44abb899ba5a09',
  coinType: '0x2::sui::SUI',
  decimals: 9,
  symbol: 'SUI',
};

/**
 * What every competition gets unless its organiser has supplied something of their own.
 *
 * A skill question is required before entry, so one always has to be present. Keying it to a
 * single raffle id meant a new competition could not be entered until somebody edited this file,
 * which is a deployment standing between an organiser and their own sales.
 *
 * # The default question is deliberately easy, and that is the design
 *
 * `PRESENTATIONS` is empty, so the question below gates every competition on the service. It is
 * not an oversight and it is not a placeholder waiting for something harder. Four choices and a
 * low bar are the point: the gate exists to establish that a real person of sound mind made a
 * deliberate choice to enter, so what it filters is confusion and accident, not knowledge. An
 * entrant who cannot be bothered to read one line has not entered by mistake — they have not
 * entered.
 *
 * Do not raise the difficulty here. An organiser who needs a harder question for their own
 * competition sets one in `PRESENTATIONS`; the warranty in Organiser Terms §3(c) is theirs to
 * meet, and this default does not decide it for them.
 */
export const DEFAULT_PRESENTATION: RafflePresentation = {
  question: {
    prompt: 'Which of these is a planet in our solar system?',
    answers: ['Neptune', 'Sirius', 'Andromeda', 'Halley'],
    correctIndex: 0,
  },
  freeRoutes: [
    {
      kind: 'online',
      label: 'Free online entry',
      instructions:
        'Email the promoter — their address is in the promoter disclosure at the top of the competition page — with your full name, postal address, the competition title and your answer to the skill question. One free entry per person, however many emails you send. Your request must arrive before sales close, and the promoter records your entry on chain, where it carries exactly the same weight as a paid ticket.',
      maxPerEntrant: 1,
    },
  ],
  gasSponsored: false,
};

/**
 * Per-raffle overrides, keyed by raffle id. An organiser who wants their own skill question or
 * free entry routes gets an entry here; everyone else inherits the default above.
 */
export const PRESENTATIONS: Record<string, RafflePresentation> = {};

/**
 * The postal route, written around an address that exists.
 *
 * "One entry per postcard" used to sit in this string next to `maxPerEntrant: 1`, which says the
 * opposite — one postcard per person in total, not one entry per postcard — and two other pages
 * print "1 free entry per person". The cap is the true one; the sentence now says what the cap
 * does.
 */
function postalRoute(address: string): FreeEntryRoute {
  return {
    kind: 'postal',
    label: 'Free postal entry',
    instructions:
      `Send an unenclosed postcard with your full name, address, email, the competition title and your answer to the skill question to: ${address}. One free entry per person — further postcards add nothing. It must arrive before sales close, and it carries exactly the same weight in the draw as a paid ticket.`,
    maxPerEntrant: 1,
  };
}

/**
 * Resolved once at module load rather than per call, so the object and the routes array keep a
 * stable identity. Several pages pass the result straight into a `useMemo` dependency list, and a
 * fresh array on every call re-fetches the competition in a loop.
 */
function resolve(p: RafflePresentation): RafflePresentation {
  const address = p.promoterPostalAddress?.trim();
  if (!address) return p;
  return { ...p, freeRoutes: [postalRoute(address), ...p.freeRoutes] };
}

const RESOLVED_DEFAULT = resolve(DEFAULT_PRESENTATION);
const RESOLVED: Record<string, RafflePresentation> = Object.fromEntries(
  Object.entries(PRESENTATIONS).map(([id, p]) => [id, resolve(p)]),
);

export function presentationFor(raffleId: string): RafflePresentation {
  return RESOLVED[raffleId] ?? RESOLVED_DEFAULT;
}

/**
 * The chain endpoint.
 *
 * It points at this app's own bridge route (`app/api/rpc`): the browser's dapp-kit client and the
 * og-image/sitemap reads all speak JSON-RPC to it, and it answers from Sui's official GraphQL
 * endpoint. The history that put a translation layer here:
 *
 * - Sui Foundation disabled JSON-RPC on its public fullnodes in July 2026, and the app moved to a
 *   mirror (the commit that set `rpc-mainnet.suiscan.xyz` recorded exactly that).
 * - In November 2026 that mirror died — and a hand check of every public JSON-RPC host we could
 *   name (Foundation, publicnode, Blast, BlockPI, OmniTech, 1RPC, drpc, Tatum, OnFinality, nodies,
 *   grove, chainstack, Ankr) found the whole free-mirror generation dead, deprecating or
 *   keywalled. The mirror age is over; GraphQL is what Sui maintains.
 * - So the endpoint became ours: a route we deploy, test and monitor, translating to the one
 *   officially maintained read surface. A third-party mirror cannot break this site again.
 *
 * Server code does not come through here (a server render fetching its own deployment would be a
 * function depending on its own availability, over a relative URL Node's fetch cannot parse) —
 * `chain/server.ts` calls the bridge in process. This constant is the *browser's* endpoint, plus
 * the absolute URL for the few server files that make raw JSON-RPC POSTs.
 */
export const RPC = '/api/rpc';

/**
 * The same endpoint as an absolute URL, for server-side `fetch(RPC_ABSOLUTE)` calls (og images,
 * the sitemap). Derived from the canonical site origin rather than duplicated as a literal, so
 * the two cannot drift the way the 8 August chain-identifier strings did.
 */
export const RPC_ABSOLUTE = `https://${SITE_HOST}/api/rpc`;

/**
 * The only place this application names a chain.
 *
 * Every signing call and the wrong-network guard read this constant. They used to spell the
 * identifier out for themselves in five places, and on 8 August one of the five was hand-edited
 * from `sui:${network}` to `sui:$mainnet` while the network switch was being removed — which
 * matched no wallet's chain and blocked every sale on the site. One constant, one thing to get
 * wrong, and `network.test.ts` pins its exact value.
 */
export const SUI_CHAIN = 'sui:mainnet' as const;

export const STATE = { OPEN: 0, CLOSED: 1, DRAWN: 2, REFUNDING: 3 } as const;
