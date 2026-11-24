// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
import type { SuiClient } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import type { RaffleSpec } from "../domain/raffle";
import {
  ORIGINAL_PACKAGE_ID,
  STATE,
  type Deployment,
  type RafflePresentation,
} from "./deployments";

/**
 * Reads a raffle from chain and builds the transaction that enters one.
 *
 * This is the second implementation behind the seam `app/mock/store.ts` defined. The mock is
 * kept: it is how the flow is exercised without a chain, and it is the thing the domain tests
 * run against.
 *
 * Nothing here interprets. Every number shown to an entrant is read from the shared object at
 * the moment it is shown, never cached into a constant — an organiser can close a raffle and a
 * page holding a remembered `state` would keep selling tickets that the contract will refuse.
 */

/** The shape the contract stores. Strings on the wire; converted once, here. */
interface RaffleFields {
  organiser_legal_name: string;
  title: string;
  prize: string;
  ticket_price: string;
  total_tickets: string;
  min_tickets: string;
  max_per_entrant: string;
  opens_at_ms: string;
  closes_at_ms: string;
  draw_at_ms: string;
  fee_bps_snapshot: string;
  state: number | string;
  sold: string;
  escrow: string;
  winner: string | null;
  winning_ticket: string | null;
  entrants?: { fields?: { id?: { id?: string } } };
}

export interface ChainRaffle {
  readonly id: string;
  readonly spec: RaffleSpec;
  readonly sold: number;
  readonly escrowMinor: bigint | null;
  readonly state: number;
  readonly winner: string | null;
  readonly feeBps: number;
}

export class RaffleNotFound extends Error {}

/**
 * Sui addresses compare modulo padding: the chain prints 64 hex digits, a wallet may report
 * fewer, and a comparison that trusted the strings would miss real matches. Both sides are
 * normalised to the padded lowercase form before comparing.
 */
function sameAddress(a: string, b: string): boolean {
  const norm = (x: string) => x.replace(/^0x/i, "").toLowerCase().padStart(64, "0");
  return norm(a) === norm(b);
}

function asNumber(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n))
    throw new Error(`expected a number, got ${JSON.stringify(v)}`);
  return n;
}

/**
 * `Option<address>` arrives from the JSON-RPC layer in more than one shape depending on how the
 * object was serialised. Normalising here rather than at every call site, and returning null
 * when it cannot be read, because a winner we cannot parse must not render as "nobody won".
 */
function optionAddress(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === "string") return v;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("fields" in o)
      return optionAddress((o.fields as Record<string, unknown>)?.vec);
    if (Array.isArray(o)) return (o[0] as string) ?? null;
    if ("vec" in o) return optionAddress(o.vec);
  }
  if (Array.isArray(v)) return (v[0] as string) ?? null;
  return null;
}

/** Same normalising as optionAddress, for the winning ticket index. */
function optionNumber(v: unknown): number | null {
  const a = optionAddress(v);
  if (a === null) return null;
  const n = Number(a);
  return Number.isFinite(n) ? n : null;
}

export async function readRaffle(
  client: SuiClient,
  raffleId: string,
  presentation: RafflePresentation,
): Promise<ChainRaffle> {
  const res = await client.getObject({
    id: raffleId,
    options: { showContent: true },
  });
  const content = res.data?.content;
  if (!content || content.dataType !== "moveObject") {
    throw new RaffleNotFound(`No raffle at ${raffleId} on this network.`);
  }
  const f = content.fields as unknown as RaffleFields;

  const spec: RaffleSpec = {
    organiserLegalName: f.organiser_legal_name,
    title: f.title,
    prizeDescription: f.prize,
    ticketPriceMinor: BigInt(f.ticket_price),
    totalTickets: asNumber(f.total_tickets),
    minTickets: asNumber(f.min_tickets),
    maxPerEntrant: asNumber(f.max_per_entrant),
    opensAtMs: asNumber(f.opens_at_ms),
    closesAtMs: asNumber(f.closes_at_ms),
    drawAtMs: asNumber(f.draw_at_ms),
    question: presentation.question,
    gasSponsored: presentation.gasSponsored,
    freeRoutes: presentation.freeRoutes,
  };

  return {
    id: raffleId,
    spec,
    sold: asNumber(f.sold),
    escrowMinor: f.escrow == null ? null : BigInt(f.escrow),
    state: asNumber(f.state),
    winner: optionAddress(f.winner),
    feeBps: asNumber(f.fee_bps_snapshot),
  };
}

/**
 * Tickets this address holds in one raffle, folded from the contract's own entry events.
 *
 * It used to call the contract's `tickets_of` view through `devInspect`. The chain bridge cannot
 * reproduce devInspect's return-value shape, and it does not have to: `record_entry` emits a
 * `TicketsBought` event for every mutation of the entrant table — paid or free — so the sum of
 * a wallet's events is exactly what `tickets_of` would return. Same public record
 * `readParticipants` rebuilds the entrant list from.
 *
 * Bounded at the same 20 pages. The 99,616-call scar again.
 */
export async function ticketsOwnedBy(
  client: SuiClient,
  raffleId: string,
  who: string,
): Promise<number> {
  let total = 0;
  let cursor: { txDigest: string; eventSeq: string } | null = null;
  for (let page = 0; page < 20; page += 1) {
    const res = await client.queryEvents({
      query: { MoveEventType: `${ORIGINAL_PACKAGE_ID}::raffle_v1::TicketsBought` },
      cursor,
      limit: 50,
      order: "ascending",
    });
    for (const ev of res.data) {
      const j = ev.parsedJson as Record<string, unknown> | undefined;
      if (!j) continue;
      if (String(j.raffle) !== raffleId) continue;
      if (!sameAddress(String(j.entrant ?? ""), who)) continue;
      total += Number(j.tickets ?? 0);
    }
    if (!res.hasNextPage || !res.nextCursor) break;
    cursor = res.nextCursor as { txDigest: string; eventSeq: string };
  }
  return total;
}

/**
 * The entry transaction: split the exact cost from gas, buy, and merge the change back.
 *
 * The change is merged rather than transferred so an entrant is not left holding a zero-value
 * coin object for every ticket they ever buy.
 */
export function buildBuyTransaction(args: {
  deployment: Deployment;
  raffleId: string;
  tickets: number;
  ticketPriceMinor: bigint;
}): Transaction {
  const { deployment: d, raffleId, tickets, ticketPriceMinor } = args;
  const cost = ticketPriceMinor * BigInt(tickets);

  const tx = new Transaction();
  const [payment] = tx.splitCoins(tx.gas, [tx.pure.u64(cost)]);
  const [change] = tx.moveCall({
    target: `${d.packageId}::raffle_v1::buy_tickets`,
    typeArguments: [d.coinType],
    arguments: [
      tx.object(raffleId),
      payment,
      tx.pure.u64(tickets),
      tx.object("0x6"),
    ],
  });
  tx.mergeCoins(tx.gas, [change]);
  return tx;
}

export function stateName(s: number): string {
  switch (s) {
    case STATE.OPEN:
      return "OPEN";
    case STATE.CLOSED:
      return "CLOSED";
    case STATE.DRAWN:
      return "DRAWN";
    case STATE.REFUNDING:
      return "REFUNDING";
    default:
      return `UNKNOWN(${s})`;
  }
}

/**
 * The transaction that creates a competition.
 *
 * Returns an `OperatorCap`, which must be transferred in the same transaction or the whole thing
 * is rejected — Move will not silently drop a returned value. `sui client call` cannot invoke
 * this for exactly that reason; it has to be a programmable transaction.
 */
export function buildCreateRaffleTransaction(args: {
  deployment: Deployment;
  sender: string;
  organiserLegalName: string;
  title: string;
  prize: string;
  ticketPriceMinor: bigint;
  totalTickets: number;
  minTickets: number;
  maxPerEntrant: number;
  opensAtMs: number;
  closesAtMs: number;
  drawAtMs: number;
  operatorWindowMs: number;
}): Transaction {
  const d = args.deployment;
  const tx = new Transaction();
  const [cap] = tx.moveCall({
    target: `${d.packageId}::raffle_v1::create_raffle_v2`,
    typeArguments: [d.coinType],
    arguments: [
      tx.object(d.platformId),
      tx.pure.string(args.organiserLegalName),
      tx.pure.string(args.title),
      tx.pure.string(args.prize),
      tx.pure.u64(args.ticketPriceMinor),
      tx.pure.u64(args.totalTickets),
      tx.pure.u64(args.minTickets),
      tx.pure.u64(args.maxPerEntrant),
      tx.pure.u64(args.opensAtMs),
      tx.pure.u64(args.closesAtMs),
      tx.pure.u64(args.drawAtMs),
      tx.pure.u64(args.operatorWindowMs),
      tx.object("0x6"),
    ],
  });
  tx.transferObjects([cap], tx.pure.address(args.sender));
  return tx;
}

/** Is the platform accepting new raffles at all? Read live, never assumed. */
export async function readPlatform(client: SuiClient, platformId: string) {
  const res = await client.getObject({
    id: platformId,
    options: { showContent: true },
  });
  const c = res.data?.content;
  if (!c || c.dataType !== "moveObject")
    throw new RaffleNotFound("Platform not readable.");
  const f = c.fields as Record<string, unknown>;
  return {
    feeBps: asNumber(f.fee_bps),
    paused: Boolean(f.paused),
    rafflesCreated: asNumber(f.raffles_created),
    treasury:
      f.treasury == null ? null : BigInt(f.treasury as string | number),
  };
}

/**
 * Whether an address may create a competition, read from the Platform's own dynamic fields.
 *
 * The allowlist is stored as dynamic fields on the Platform — `Allowed { organiser }` keys, written
 * by `allow_organiser` and removed by `revoke_organiser`. Enumerating them is the same state the
 * contract's `is_organiser_allowed` view reads, without needing `devInspect`, which the chain
 * bridge cannot reproduce.
 *
 * **Fails closed.** Any error — unreachable node, malformed reply, an unreadable Platform — returns
 * `false`. The cost of a false negative is an admitted organiser briefly told to wait; the cost of a
 * false positive is someone filling in a whole competition and losing it at signing.
 */
export async function isOrganiserAllowed(
  client: SuiClient,
  d: Deployment,
  organiser: string,
): Promise<boolean> {
  try {
    let cursor: string | null | undefined = null;
    // Bounded: the allowlist is small by construction (admission is a hand check), and the page
    // loop cannot run away.
    for (let page = 0; page < 20; page += 1) {
      const res = await client.getDynamicFields({ parentId: d.platformId, cursor });
      for (const f of res.data) {
        if (!f.name?.type?.includes("::Allowed")) continue;
        const who = (f.name.value as { organiser?: string } | undefined)?.organiser;
        if (typeof who === "string" && sameAddress(who, organiser)) return true;
      }
      if (!res.hasNextPage) break;
      cursor = res.nextCursor;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Which raffles ProjectX has withdrawn from its own listings.
 *
 * Read in one call from the Platform's dynamic fields rather than one `is_raffle_listed` call per
 * competition, which would be N round trips that grow with the catalogue. The marker records the
 * exception, so anything absent from this set is listed — a new competition is therefore visible
 * the moment it is created, with no admin action and no risk of an interface that has not caught
 * up hiding somebody's live raffle.
 *
 * **Fails open, on purpose, and this is the opposite of the allowlist.** If the node cannot be
 * reached the set is empty and everything shows. Wrongly showing a competition ProjectX has
 * stopped promoting is recoverable; wrongly hiding a live competition takes an entrant's money and
 * then denies they can find it.
 */
export async function delistedRaffleIds(
  client: SuiClient,
  d: Deployment,
): Promise<ReadonlySet<string>> {
  const out = new Set<string>();
  try {
    let cursor: string | null | undefined = null;
    // Bounded: a runaway page loop against a node is a failure mode this repo has already paid for.
    for (let page = 0; page < 20; page += 1) {
      const res = await client.getDynamicFields({ parentId: d.platformId, cursor });
      for (const f of res.data) {
        if (!f.name?.type?.includes("::Delisted")) continue;
        const raffle = (f.name.value as { raffle?: string } | undefined)?.raffle;
        if (typeof raffle === "string") out.add(raffle);
      }
      if (!res.hasNextPage) break;
      cursor = res.nextCursor;
    }
  } catch {
    return new Set();
  }
  return out;
}

/**
 * Whether ProjectX lists one specific raffle — the Platform's dynamic fields again, read for one
 * key rather than the whole set. Used on the competition page, where that is cheaper than
 * fetching all delistings.
 *
 * Fails **open** for the same reason as `delistedRaffleIds`: an unreachable node must never cause
 * a live competition to be labelled as withdrawn.
 */
export async function isRaffleListed(
  client: SuiClient,
  d: Deployment,
  raffleId: string,
): Promise<boolean> {
  try {
    let cursor: string | null | undefined = null;
    for (let page = 0; page < 20; page += 1) {
      const res = await client.getDynamicFields({ parentId: d.platformId, cursor });
      for (const f of res.data) {
        if (!f.name?.type?.includes("::Delisted")) continue;
        const raffle = (f.name.value as { raffle?: string } | undefined)?.raffle;
        if (typeof raffle === "string" && sameAddress(raffle, raffleId)) return false;
      }
      if (!res.hasNextPage) break;
      cursor = res.nextCursor;
    }
    return true;
  } catch {
    return true;
  }
}

/** Operator actions. Each is one call; the cap is the authority for all of them. */
export function buildRecordFreeEntry(
  d: Deployment,
  raffleId: string,
  capId: string,
  entrant: string,
  entries: number,
): Transaction {
  const tx = new Transaction();
  tx.moveCall({
    target: `${d.packageId}::raffle_v1::record_free_entry`,
    typeArguments: [d.coinType],
    arguments: [
      tx.object(raffleId),
      tx.object(capId),
      tx.pure.address(entrant),
      tx.pure.u64(entries),
      tx.object("0x6"),
    ],
  });
  return tx;
}

/** Sealing the list needs no authority — it is time-based, so it cannot wait on the operator. */
export function buildClose(d: Deployment, raffleId: string): Transaction {
  const tx = new Transaction();
  tx.moveCall({
    target: `${d.packageId}::raffle_v1::close`,
    typeArguments: [d.coinType],
    arguments: [tx.object(raffleId), tx.object("0x6")],
  });
  return tx;
}

export function buildDraw(
  d: Deployment,
  raffleId: string,
  capId: string,
): Transaction {
  const tx = new Transaction();
  tx.moveCall({
    target: `${d.packageId}::raffle_v1::draw`,
    typeArguments: [d.coinType],
    // 0x8 is the shared Random. Nothing may follow a command that uses it except TransferObjects
    // or MergeCoins, so this transaction is this call alone.
    arguments: [
      tx.object(raffleId),
      tx.object(capId),
      tx.object("0x8"),
      tx.object("0x6"),
    ],
  });
  return tx;
}

/**
 * What one address holds in one raffle, read from the contract's own table.
 *
 * Deliberately not derived from `TicketsBought` events like the public entrant list is. Events can
 * say what was paid but not whether it has since been refunded, and `refunded` is the single fact
 * that decides whether offering someone a refund button is help or a wasted signature. This reads
 * the record the contract will actually check.
 *
 * Returns null when the address never entered — which is not an error, and is also the case that
 * would abort on chain, since `claim_refund` borrows the table entry without checking it exists.
 */
export async function readEntrant(
  client: SuiClient,
  raffleId: string,
  who: string,
): Promise<{ tickets: number; paidMinor: bigint | null; refunded: boolean } | null> {
  const res = await client.getObject({ id: raffleId, options: { showContent: true } });
  const content = res.data?.content;
  if (!content || content.dataType !== "moveObject") {
    throw new RaffleNotFound(`No raffle at ${raffleId} on this network.`);
  }
  const tableId = (content.fields as unknown as RaffleFields).entrants?.fields?.id?.id;
  if (!tableId) return null;

  const field = await client
    .getDynamicFieldObject({ parentId: tableId, name: { type: "address", value: who } })
    .catch(() => null);
  const fc = field?.data?.content;
  if (!fc || fc.dataType !== "moveObject") return null;

  const v = (fc.fields as { value?: { fields?: Record<string, unknown> } }).value?.fields;
  if (!v) return null;
  return {
    tickets: asNumber(v.tickets),
    paidMinor: v.paid == null ? null : BigInt(String(v.paid)),
    refunded: Boolean(v.refunded),
  };
}

/**
 * An entrant taking their own money back out of a raffle that closed under its minimum.
 *
 * Needs a programmable transaction rather than a plain call: `claim_refund` returns the `Coin`, and
 * Move will not let a returned value be dropped, so the transfer has to be part of the same
 * transaction. That is the same reason `sui client call` cannot invoke it.
 *
 * No capability is involved. The contract refunds `ctx.sender()`'s own record and nobody else's, so
 * this cannot be withheld by the organiser and cannot be pointed at another entrant.
 */
export function buildClaimRefund(
  d: Deployment,
  raffleId: string,
  sender: string,
): Transaction {
  const tx = new Transaction();
  const [coin] = tx.moveCall({
    target: `${d.packageId}::raffle_v1::claim_refund`,
    typeArguments: [d.coinType],
    arguments: [tx.object(raffleId)],
  });
  tx.transferObjects([coin], tx.pure.address(sender));
  return tx;
}

export function buildClaimProceeds(
  d: Deployment,
  raffleId: string,
  capId: string,
  sender: string,
): Transaction {
  const tx = new Transaction();
  const [coin] = tx.moveCall({
    target: `${d.packageId}::raffle_v1::claim_operator_proceeds`,
    typeArguments: [d.coinType],
    arguments: [tx.object(raffleId), tx.object(capId)],
  });
  tx.transferObjects([coin], tx.pure.address(sender));
  return tx;
}

/** Every OperatorCap this address holds, with the raffle each governs. */
export async function findOperatorCaps(
  client: SuiClient,
  d: Deployment,
  owner: string,
) {
  const res = await client.getOwnedObjects({
    owner,
    filter: { StructType: `${ORIGINAL_PACKAGE_ID}::raffle_v1::OperatorCap` },
    options: { showContent: true },
  });
  return (res.data ?? []).flatMap((o) => {
    const c = o.data?.content;
    if (!c || c.dataType !== "moveObject") return [];
    const raffle = (c.fields as Record<string, unknown>).raffle;
    return [{ capId: o.data!.objectId, raffleId: String(raffle) }];
  });
}

export interface Participant {
  readonly entrant: string;
  readonly tickets: number;
  readonly paidMinor: bigint;
  readonly free: boolean;
  readonly firstAtMs: number;
}

/**
 * The entrant list, rebuilt from the chain's own event log.
 *
 * The contract stores entrants in a `Table`, which cannot be enumerated from outside — so the
 * list is reconstructed from every `TicketsBought` event for this raffle and aggregated by
 * address. That is the same thing an indexer would do, and it means the list shown is derived
 * from public transactions rather than from anything we assert.
 *
 * Bounded deliberately. Paging without a ceiling is how a scanner in this project once issued
 * 99,616 RPC calls against a budget of 12; `maxPages` caps it and the caller is told the list is
 * partial rather than being handed a short list that looks complete.
 */
export async function readParticipants(
  client: SuiClient,
  d: Deployment,
  raffleId: string,
  maxPages = 20,
): Promise<{
  participants: Participant[];
  totalTickets: number;
  complete: boolean;
}> {
  const byAddress = new Map<string, Participant>();
  let cursor: { txDigest: string; eventSeq: string } | null = null;
  let pages = 0;
  let complete = true;

  while (pages < maxPages) {
    const res = await client.queryEvents({
      query: {
        MoveEventType: `${ORIGINAL_PACKAGE_ID}::raffle_v1::TicketsBought`,
      },
      cursor,
      limit: 50,
      order: "ascending",
    });
    for (const ev of res.data) {
      const j = ev.parsedJson as Record<string, unknown> | undefined;
      if (!j || String(j.raffle) !== raffleId) continue;
      const who = String(j.entrant);
      const tickets = Number(j.tickets);
      const paid = BigInt(String(j.paid ?? 0));
      const at = Number(ev.timestampMs ?? 0);
      const prev = byAddress.get(who);
      byAddress.set(
        who,
        prev
          ? {
              ...prev,
              tickets: prev.tickets + tickets,
              paidMinor: prev.paidMinor + paid,
              free: prev.free && paid === 0n,
            }
          : {
              entrant: who,
              tickets,
              paidMinor: paid,
              free: paid === 0n,
              firstAtMs: at,
            },
      );
    }
    pages += 1;
    if (!res.hasNextPage || !res.nextCursor) break;
    cursor = res.nextCursor as { txDigest: string; eventSeq: string };
    if (pages === maxPages) complete = false;
  }

  const participants = [...byAddress.values()].sort(
    (a, b) => b.tickets - a.tickets,
  );
  const totalTickets = participants.reduce((n, p) => n + p.tickets, 0);
  return { participants, totalTickets, complete };
}

export interface RaffleSummary {
  readonly id: string;
  readonly title: string;
  readonly prize: string;
  readonly organiserLegalName: string;
  readonly ticketPriceMinor: bigint;
  readonly totalTickets: number;
  readonly minTickets: number;
  readonly maxPerEntrant: number;
  readonly sold: number;
  readonly state: number;
  readonly opensAtMs: number;
  readonly closesAtMs: number;
  readonly drawAtMs: number;
  readonly winner: string | null;
  readonly winningTicket: number | null;
}

/**
 * Every competition ever created by this package, newest first.
 *
 * Built from RaffleCreated events because the Platform counts raffles without listing them —
 * there is no on-chain registry to read. Objects are fetched in one multiGet rather than one
 * request each, and the event paging is capped: an unbounded `while (hasNextPage)` against a
 * public RPC is the defect that once cost this project 99,616 calls against a budget of 12.
 */
export async function readAllRaffles(
  client: SuiClient,
  d: Deployment,
  maxPages = 10,
): Promise<{ raffles: RaffleSummary[]; complete: boolean }> {
  const ids: string[] = [];
  let cursor: { txDigest: string; eventSeq: string } | null = null;
  let pages = 0;
  let complete = true;

  while (pages < maxPages) {
    const res = await client.queryEvents({
      query: {
        MoveEventType: `${ORIGINAL_PACKAGE_ID}::raffle_v1::RaffleCreated`,
      },
      cursor,
      limit: 50,
      order: "descending",
    });
    for (const ev of res.data) {
      const j = ev.parsedJson as Record<string, unknown> | undefined;
      if (j?.raffle) ids.push(String(j.raffle));
    }
    pages += 1;
    if (!res.hasNextPage || !res.nextCursor) break;
    cursor = res.nextCursor as { txDigest: string; eventSeq: string };
    if (pages === maxPages) complete = false;
  }

  if (ids.length === 0) return { raffles: [], complete };

  const raffles: RaffleSummary[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const batch = await client.multiGetObjects({
      ids: ids.slice(i, i + 50),
      options: { showContent: true },
    });
    for (const res of batch) {
      const content = res.data?.content;
      if (!content || content.dataType !== "moveObject") continue;
      const f = content.fields as unknown as RaffleFields;
      const id = res.data!.objectId;
      raffles.push({
        id,
        title: f.title,
        prize: f.prize,
        organiserLegalName: f.organiser_legal_name,
        ticketPriceMinor: BigInt(f.ticket_price),
        totalTickets: asNumber(f.total_tickets),
        minTickets: asNumber(f.min_tickets),
        maxPerEntrant: asNumber(f.max_per_entrant),
        sold: asNumber(f.sold),
        state: asNumber(f.state),
        opensAtMs: asNumber(f.opens_at_ms),
        closesAtMs: asNumber(f.closes_at_ms),
        drawAtMs: asNumber(f.draw_at_ms),
        winner: optionAddress(f.winner),
        winningTicket: optionNumber(f.winning_ticket),
      });
    }
  }
  return { raffles, complete };
}

/** The capability that administers the platform itself, if this wallet holds it. */
export async function findPlatformCap(
  client: SuiClient,
  d: Deployment,
  owner: string,
): Promise<string | null> {
  const res = await client.getOwnedObjects({
    owner,
    filter: { StructType: `${ORIGINAL_PACKAGE_ID}::raffle_v1::PlatformCap` },
    options: { showType: true },
  });
  return res.data[0]?.data?.objectId ?? null;
}

export function buildSetFeeBps(
  d: Deployment,
  capId: string,
  feeBps: number,
): Transaction {
  const tx = new Transaction();
  tx.moveCall({
    target: `${d.packageId}::raffle_v1::set_fee_bps`,
    arguments: [
      tx.object(d.platformId),
      tx.object(capId),
      tx.pure.u64(BigInt(feeBps)),
    ],
  });
  return tx;
}

export function buildSetPaused(
  d: Deployment,
  capId: string,
  paused: boolean,
): Transaction {
  const tx = new Transaction();
  tx.moveCall({
    target: `${d.packageId}::raffle_v1::set_paused`,
    arguments: [
      tx.object(d.platformId),
      tx.object(capId),
      tx.pure.bool(paused),
    ],
  });
  return tx;
}

/**
 * Admit or withdraw an organiser's right to create competitions.
 *
 * The address is the whole of what this enforces. `organiser_legal_name` is free text the contract
 * cannot check, so binding admission to a vetted address is the only part of "who is this
 * organiser" that holds on chain.
 */
export function buildSetOrganiserAllowed(
  d: Deployment,
  capId: string,
  organiser: string,
  allowed: boolean,
): Transaction {
  const tx = new Transaction();
  tx.moveCall({
    target: `${d.packageId}::raffle_v1::${allowed ? "allow_organiser" : "revoke_organiser"}`,
    arguments: [tx.object(d.platformId), tx.object(capId), tx.pure.address(organiser)],
  });
  return tx;
}

export function buildWithdrawPlatform(
  d: Deployment,
  capId: string,
  amountMinor: bigint,
  sender: string,
): Transaction {
  const tx = new Transaction();
  const coin = tx.moveCall({
    target: `${d.packageId}::raffle_v1::withdraw_platform`,
    arguments: [
      tx.object(d.platformId),
      tx.object(capId),
      tx.pure.u64(amountMinor),
    ],
  });
  tx.transferObjects([coin], tx.pure.address(sender));
  return tx;
}

/**
 * The `.sui` name this address is displayed as, or null.
 *
 * A name is presentation, never identity: the holder can re-point it in one transaction and it
 * expires on a date nobody here tracks. So this is only ever used to *label* an address that has
 * already been established some other way — never to decide who someone is.
 *
 * Failure returns null rather than throwing. Not having a name and not being able to ask are the
 * same thing to a caller that is deciding what text to render.
 */
export async function reverseName(
  client: SuiClient,
  address: string,
): Promise<string | null> {
  try {
    const res = await client.resolveNameServiceNames({ address, limit: 1 });
    return res.data?.[0] ?? null;
  } catch {
    return null;
  }
}

/**
 * Everything needed to prove one competition was run honestly, read from the chain's own log.
 *
 * The claim a live stream cannot support is that the entrant list was final *before* the winning
 * number existed. On this contract that is not an assurance, it is two separate transactions with
 * two separate timestamps: `RaffleClosed` seals the list, `WinnerDrawn` draws against it, and the
 * second cannot precede the first because `draw` aborts unless the state is already CLOSED. So the
 * verification page does not argue the point — it shows both transactions and lets the reader
 * compare the times.
 *
 * Bounded like every other reader here, and `complete` is returned rather than assumed: a partial
 * entrant list on a page whose entire purpose is completeness would be worse than no page at all.
 */
export interface VerificationStep {
  readonly kind: 'created' | 'entry' | 'sealed' | 'drawn' | 'paid';
  readonly atMs: number;
  readonly digest: string;
  readonly detail: Record<string, unknown>;
}

export interface Verification {
  readonly raffleId: string;
  readonly steps: VerificationStep[];
  readonly created: VerificationStep | null;
  readonly sealed: VerificationStep | null;
  readonly drawn: VerificationStep | null;
  readonly entryCount: number;
  readonly complete: boolean;
}

export async function readVerification(
  client: SuiClient,
  raffleId: string,
  maxPages = 20,
): Promise<Verification> {
  const KINDS = [
    ['RaffleCreated', 'created'],
    ['TicketsBought', 'entry'],
    ['RaffleClosed', 'sealed'],
    ['WinnerDrawn', 'drawn'],
    ['Claimed', 'paid'],
  ] as const;

  const steps: VerificationStep[] = [];
  let complete = true;

  for (const [moveType, kind] of KINDS) {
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
        if (!j || String(j.raffle) !== raffleId) continue;
        steps.push({
          kind,
          atMs: Number(ev.timestampMs ?? 0),
          digest: ev.id.txDigest,
          detail: j,
        });
      }

      pages += 1;
      if (!res.hasNextPage || !res.nextCursor) break;
      cursor = res.nextCursor as { txDigest: string; eventSeq: string };
      if (pages === maxPages) complete = false;
    }
  }

  steps.sort((a, b) => a.atMs - b.atMs);

  return {
    raffleId,
    steps,
    created: steps.find((s) => s.kind === 'created') ?? null,
    sealed: steps.find((s) => s.kind === 'sealed') ?? null,
    drawn: steps.find((s) => s.kind === 'drawn') ?? null,
    entryCount: steps.filter((s) => s.kind === 'entry').length,
    complete,
  };
}
