// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { SuiClient } from '@mysten/sui/client';
import { ORIGINAL_PACKAGE_ID } from './deployments';

/**
 * When each competition settled, for every competition at once.
 *
 * `readAllRaffles` reads the objects, and an object records *what* a competition ended as — its
 * state, its winner, its winning number. It does not record *when* that happened, because the
 * contract stores no timestamps: the time of a settlement is the time of the transaction that
 * caused it, and that lives in the event log rather than in the object.
 *
 * `readVerification` already gets this for one competition, by paging five event types and
 * discarding everything belonging to any other raffle. An index of every draw cannot call it once
 * per row — that is five paged queries per competition, growing with the catalogue, for two
 * timestamps each. This reads the two settling event types once for the whole platform and keys
 * them by raffle, so the cost is fixed however many competitions there are.
 *
 * # What it deliberately does not do
 *
 * **It does not swallow a failure.** A caller must be able to tell "this competition has not
 * settled" from "we could not ask", and a function that returns an empty map for both makes that
 * impossible. Errors propagate; the page catches them and says which happened.
 *
 * **It does not fill a gap.** A raffle with no entry in the returned map has no settling event we
 * read — either because it has not settled or because the page cap was reached — and `complete`
 * says which is possible. The caller renders an absence, never a substitute.
 *
 * # Bounded
 *
 * Two event types, `maxPages` pages each, 50 events a page: at most 2 × `maxPages` round trips
 * whatever the catalogue does. Unbounded paging against a public RPC is the defect that once cost
 * this project 99,616 calls against a budget of 12.
 */

export interface Settlement {
  /** `RaffleClosed` — the transaction that sealed the entrant list. */
  readonly sealedAtMs: number | null;
  readonly sealedDigest: string | null;
  /** Tickets in the sealed list, as the sealing transaction recorded it. */
  readonly soldAtSeal: bigint | null;
  /** Whether the minimum was met at the seal. `null` means we did not read the event. */
  readonly minimumMet: boolean | null;
  /** `WinnerDrawn` — the transaction that produced the winning number. */
  readonly drawnAtMs: number | null;
  readonly drawnDigest: string | null;
  readonly winningTicket: bigint | null;
  /** The denominator the contract drew against, from the draw transaction itself. */
  readonly ticketsInDraw: bigint | null;
  readonly winner: string | null;
}

const NOTHING_READ: Settlement = {
  sealedAtMs: null,
  sealedDigest: null,
  soldAtSeal: null,
  minimumMet: null,
  drawnAtMs: null,
  drawnDigest: null,
  winningTicket: null,
  ticketsInDraw: null,
  winner: null,
};

/**
 * A Move integer off the wire, or null.
 *
 * `bigint` rather than `number` because `total_tickets_in_draw` is a `u128`. No competition is
 * going to exceed 2^53 tickets, but a parser that silently rounds is a parser that lies quietly
 * rather than loudly, and the value it produces would be displayed as a fact.
 */
function bigintOr(v: unknown): bigint | null {
  if (v === null || typeof v === 'undefined') return null;
  try {
    return BigInt(String(v));
  } catch {
    return null;
  }
}

/** A timestamp the node did not supply is unknown, not the Unix epoch. */
function msOr(v: unknown): number | null {
  const n = Number(v ?? 0);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function readSettlements(
  client: SuiClient,
  maxPages = 10,
): Promise<{ byRaffle: ReadonlyMap<string, Settlement>; complete: boolean }> {
  const byRaffle = new Map<string, Settlement>();
  let complete = true;

  for (const moveType of ['RaffleClosed', 'WinnerDrawn'] as const) {
    let cursor: { txDigest: string; eventSeq: string } | null = null;
    let pages = 0;

    while (pages < maxPages) {
      const res = await client.queryEvents({
        query: { MoveEventType: `${ORIGINAL_PACKAGE_ID}::raffle_v1::${moveType}` },
        cursor,
        limit: 50,
        order: 'ascending',
      });

      for (const ev of res.data) {
        const j = ev.parsedJson as Record<string, unknown> | undefined;
        if (!j || typeof j.raffle === 'undefined') continue;
        const raffle = String(j.raffle);
        const prev = byRaffle.get(raffle) ?? NOTHING_READ;

        byRaffle.set(
          raffle,
          moveType === 'RaffleClosed'
            ? {
                ...prev,
                sealedAtMs: msOr(ev.timestampMs),
                sealedDigest: ev.id.txDigest,
                soldAtSeal: bigintOr(j.sold),
                minimumMet: typeof j.minimum_met === 'boolean' ? j.minimum_met : null,
              }
            : {
                ...prev,
                drawnAtMs: msOr(ev.timestampMs),
                drawnDigest: ev.id.txDigest,
                winningTicket: bigintOr(j.winning_ticket),
                ticketsInDraw: bigintOr(j.total_tickets_in_draw),
                winner: typeof j.winner === 'string' ? j.winner : null,
              },
        );
      }

      pages += 1;
      if (!res.hasNextPage || !res.nextCursor) break;
      cursor = res.nextCursor as { txDigest: string; eventSeq: string };
      if (pages === maxPages) complete = false;
    }
  }

  return { byRaffle, complete };
}
