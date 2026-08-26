// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { FreeEntryRoute, SkillQuestion } from '../domain/raffle';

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
 */
export const ORIGINAL_PACKAGE_ID =
  '0x44a9e92e005b9375750045304268ea57e86f8a16a68dfac41f593d771cf40a6a';

export const DEPLOYMENT: Deployment = {
  packageId: '0xb475146208b53d16c3498c9757d623386c17fc197df544386ed496a74e79f8ee',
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
 */
export const DEFAULT_PRESENTATION: RafflePresentation = {
  question: {
    prompt: 'Which of these is a planet in our solar system?',
    answers: ['Neptune', 'Sirius', 'Andromeda', 'Halley'],
    correctIndex: 0,
  },
  freeRoutes: [
    {
      kind: 'postal',
      label: 'Free postal entry',
      instructions:
        'Send an unenclosed postcard with your full name, address, email, the competition title and your answer to the skill question to the promoter’s registered address. One entry per postcard. It must arrive before sales close, and it carries exactly the same weight in the draw as a paid ticket.',
      maxPerEntrant: 1,
    },
    {
      kind: 'online',
      label: 'Free online entry',
      instructions:
        'Email the promoter with your full name, address, the competition title and your answer to the skill question. One entry per person. Your request must arrive before sales close, and the promoter records your entry on chain, where it carries exactly the same weight as a paid ticket.',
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

export function presentationFor(raffleId: string): RafflePresentation {
  return PRESENTATIONS[raffleId] ?? DEFAULT_PRESENTATION;
}

/** RPC that still answers. Sui Foundation fullnodes disabled JSON-RPC in July 2026. */
export const RPC = 'https://rpc-mainnet.suiscan.xyz';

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
