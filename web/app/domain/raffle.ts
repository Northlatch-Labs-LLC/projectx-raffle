// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * Raffle domain logic — pure, no React, no chain, no I/O.
 *
 * Everything here is the part that must be right whether the UI is a mockup or production, so it
 * lives apart from both and is tested apart from both. When `raffle_v1` exists, the adapter under
 * `app/mock/` is replaced and none of this changes.
 *
 * # Where the skill gate lives, and why it is not in the contract
 *
 * The gate is the interface. There is no purchase step until the answer is correct, so a wrong
 * answer cannot become an entry — which is why nothing here has to decide what a wrong answer
 * means afterwards, and why the contract never sees an answer at all.
 *
 * That leaves one open door, and the promoter's position is that it is a door rather than a hole:
 * somebody who bypasses this interface and calls the contract directly can enter without
 * answering. They will have demonstrated considerably more capability than the question asks for,
 * and their entry is as valid as anyone's. Either you answer correctly and enter through here, or
 * you send to the contract yourself and expect a draw.
 *
 * The consequence for this module: `commitAnswer` records a choice, and nothing downstream
 * depends on a wrong one — because a wrong one never reaches a purchase.
 */

export type Minor = bigint;

export interface SkillQuestion {
  readonly prompt: string;
  /** Exactly four. The order shown is the order stored, so an index means one thing forever. */
  readonly answers: readonly string[];
  readonly correctIndex: number;
}

/**
 * A route into the draw that costs nothing.
 *
 * The odds must be identical to a paid entry — that is the entire point of the route, and the
 * thing the promotion's legal footing rests on (RAFFLE-V1.md §2). So one free entry yields
 * exactly one ticket, the same as one paid ticket, and `validateFreeRoute` refuses anything else
 * rather than letting an organiser quietly weaken it.
 */
export interface FreeEntryRoute {
  readonly kind: 'postal' | 'online';
  readonly label: string;
  readonly instructions: string;
  /** Free entries this entrant may make. Cannot exceed the paid per-entrant cap. */
  readonly maxPerEntrant: number;
}

export interface RaffleSpec {
  /** The legal entity running the promotion. Regulatory, not decorative — see RAFFLE-V1.md §2. */
  readonly organiserLegalName: string;
  readonly title: string;
  readonly prizeDescription: string;
  /** Minor units of the payment coin (pence, or MIST). Never a float. */
  readonly ticketPriceMinor: Minor;
  readonly totalTickets: number;
  /** Below this at close, every entrant is refunded. */
  readonly minTickets: number;
  readonly maxPerEntrant: number;
  readonly opensAtMs: number;
  readonly closesAtMs: number;
  readonly drawAtMs: number;
  readonly question: SkillQuestion;
  /**
   * The organiser pays the network fee, so an entrant needs no crypto of their own and the
   * price they see is the price they pay. Off by default: it spends the organiser's money.
   */
  readonly gasSponsored: boolean;
  /** Zero or more no-cost routes into the same draw, at identical odds. */
  readonly freeRoutes: readonly FreeEntryRoute[];
}

export type RaffleState = 'SCHEDULED' | 'OPEN' | 'SOLD_OUT' | 'CLOSED' | 'DRAWN' | 'REFUNDING';

export class RaffleError extends Error {}

const MAX_TICKETS_CEILING = 1_000_000;

/**
 * How long after the close a draw may be scheduled.
 *
 * The mistake this refuses is a typo, not an attack: a year typed as 20260 rather than 2026 is
 * eighteen thousand years out, and it satisfies every other rule here. The raffle then sells
 * tickets normally, anyone may call the permissionless `close()`, and CLOSED is where the exits
 * run out — `cancel()` needs OPEN, `claim_refund()` needs REFUNDING, and both draw paths wait on
 * a clock nobody alive will see come round. The escrow is not slow to return; it is unreachable,
 * by the entrants, the organiser and the platform alike.
 *
 * Measured from `closesAtMs`, like every other date rule in this function, and deliberately not
 * from now: `now` here is the organiser's own machine, and anchoring to it would let a wrong
 * system clock move the bound underneath a spec that was already valid.
 *
 * This is the client half and only the client half. `raffle_v1.move` still accepts any
 * `draw_at_ms` at or after the close, so anyone calling the contract directly is refused nothing
 * — this closes the path organisers actually use, at the surface they use it from. The contract's
 * matching bound is queued under this same name; until it ships, do not read this as protection.
 */
export const MAX_DRAW_HORIZON_MS = 365 * 24 * 60 * 60 * 1000;

// === Validation ==========================================================================

/**
 * Every rejection here is a mistake that would otherwise be discovered by an entrant, after
 * money moved. Each message names the field so an organiser can fix it without guessing.
 */
export function validateSpec(spec: RaffleSpec): void {
  const t = (s: string) => s.trim();

  if (t(spec.organiserLegalName).length === 0) {
    throw new RaffleError('The organiser’s legal name is required — it identifies who is running the promotion.');
  }
  if (t(spec.title).length === 0) throw new RaffleError('A title is required.');
  if (t(spec.prizeDescription).length === 0) {
    throw new RaffleError('Describe the prize. Entrants are buying against this description.');
  }
  if (spec.ticketPriceMinor <= 0n) throw new RaffleError('Ticket price must be greater than zero.');

  if (!Number.isInteger(spec.totalTickets) || spec.totalTickets < 1) {
    throw new RaffleError('Total tickets must be a whole number of at least 1.');
  }
  if (spec.totalTickets > MAX_TICKETS_CEILING) {
    throw new RaffleError(`Total tickets cannot exceed ${MAX_TICKETS_CEILING.toLocaleString()}.`);
  }
  if (!Number.isInteger(spec.minTickets) || spec.minTickets < 1) {
    throw new RaffleError('Minimum tickets must be a whole number of at least 1.');
  }
  if (spec.minTickets > spec.totalTickets) {
    throw new RaffleError('Minimum tickets cannot exceed total tickets — the competition could never succeed.');
  }
  if (!Number.isInteger(spec.maxPerEntrant) || spec.maxPerEntrant < 1) {
    throw new RaffleError('Maximum per entrant must be at least 1.');
  }
  if (spec.maxPerEntrant > spec.totalTickets) {
    throw new RaffleError('Maximum per entrant cannot exceed total tickets.');
  }

  if (!(spec.opensAtMs < spec.closesAtMs)) {
    throw new RaffleError('Sales must close after they open.');
  }
  if (!(spec.drawAtMs >= spec.closesAtMs)) {
    throw new RaffleError('The draw cannot happen before sales close — entries would still be arriving.');
  }
  if (spec.drawAtMs > spec.closesAtMs + MAX_DRAW_HORIZON_MS) {
    throw new RaffleError('The draw must be within a year of the close — check the year on the draw date.');
  }

  validateQuestion(spec.question);
  spec.freeRoutes.forEach((r) => validateFreeRoute(r, spec));

  const kinds = new Set(spec.freeRoutes.map((r) => r.kind));
  if (kinds.size !== spec.freeRoutes.length) {
    throw new RaffleError('Each free entry route must be a different kind.');
  }
}

export function validateFreeRoute(route: FreeEntryRoute, spec: RaffleSpec): void {
  if (route.label.trim().length === 0) throw new RaffleError('A free entry route needs a name.');
  if (route.instructions.trim().length === 0) {
    throw new RaffleError('A free entry route without instructions cannot be used, so it is not a route.');
  }
  if (!Number.isInteger(route.maxPerEntrant) || route.maxPerEntrant < 1) {
    throw new RaffleError('A free entry route must allow at least one entry.');
  }
  if (route.maxPerEntrant > spec.maxPerEntrant) {
    throw new RaffleError('A free route cannot allow more entries than the per-entrant ticket cap.');
  }
}

/**
 * One free entry is worth exactly one ticket. Not a setting — the free route exists so its odds
 * match a paid entry's, and a route worth more or less than a ticket is not that route.
 */
export const TICKETS_PER_FREE_ENTRY = 1;

export function validateQuestion(q: SkillQuestion): void {
  if (q.prompt.trim().length === 0) throw new RaffleError('The skill question is required.');
  if (q.answers.length !== 4) throw new RaffleError('Provide exactly four answers.');
  if (q.answers.some((a) => a.trim().length === 0)) throw new RaffleError('Every answer must be filled in.');

  const seen = new Set(q.answers.map((a) => a.trim().toLowerCase()));
  if (seen.size !== 4) throw new RaffleError('Answers must be distinct — duplicates make the question unanswerable.');

  if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 3) {
    throw new RaffleError('Mark exactly one answer as correct.');
  }
}

// === State ===============================================================================

/**
 * Derived, never stored. A state kept as a field drifts from the clock the moment nobody writes
 * to it, and then the page says OPEN while sales have closed.
 */
export function raffleState(
  spec: RaffleSpec,
  nowMs: number,
  sold: number,
  drawn: boolean,
  refunding: boolean,
): RaffleState {
  if (refunding) return 'REFUNDING';
  if (drawn) return 'DRAWN';
  if (nowMs < spec.opensAtMs) return 'SCHEDULED';
  if (sold >= spec.totalTickets) return 'SOLD_OUT';
  if (nowMs >= spec.closesAtMs) return 'CLOSED';
  return 'OPEN';
}

export function canBuy(state: RaffleState): boolean {
  return state === 'OPEN';
}

// === Tickets =============================================================================

export const BULK_OPTIONS = [1, 10, 100, 500, 1000, 5000] as const;

/** Bulk buttons, hiding any that cannot actually be bought right now. */
export function availableBulkOptions(remaining: number, headroom: number): number[] {
  const ceiling = Math.min(remaining, headroom);
  return BULK_OPTIONS.filter((n) => n <= ceiling);
}

/** How many more this entrant may buy, given the per-entrant cap and what is left. */
export function headroom(spec: RaffleSpec, alreadyOwned: number, sold: number): number {
  return Math.max(0, Math.min(spec.maxPerEntrant - alreadyOwned, spec.totalTickets - sold));
}

/**
 * Clamp a requested quantity to what is actually purchasable, rather than letting the request
 * through and failing at the contract. Returns 0 when nothing can be bought.
 */
export function clampQuantity(requested: number, maxAvailable: number): number {
  if (!Number.isFinite(requested)) return 0;
  const whole = Math.floor(requested);
  if (whole < 1) return 0;
  return Math.min(whole, Math.max(0, maxAvailable));
}

/** Exact. bigint throughout, because a rounded line total is a wrong charge. */
export function lineTotal(quantity: number, priceMinor: Minor): Minor {
  if (!Number.isInteger(quantity) || quantity < 0) throw new RaffleError('Quantity must be a whole number.');
  return BigInt(quantity) * priceMinor;
}

/**
 * Sold as a percentage, never rounding up to 100 unless genuinely sold out and never rounding a
 * non-zero sale down to 0. A progress bar that reads 100% with tickets left is a lie people act on.
 */
export function soldPercent(sold: number, total: number): number {
  if (total <= 0) return 0;
  if (sold >= total) return 100;
  const raw = (sold / total) * 100;
  if (raw > 0 && raw < 1) return 1;
  return Math.min(99, Math.floor(raw));
}

// === The skill answer ====================================================================

export interface CommittedAnswer {
  readonly selectedIndex: number;
  readonly correct: boolean;
  readonly committedAtMs: number;
}

export function commitAnswer(q: SkillQuestion, selectedIndex: number, nowMs: number): CommittedAnswer {
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= q.answers.length) {
    throw new RaffleError('Choose one of the four answers.');
  }
  return { selectedIndex, correct: selectedIndex === q.correctIndex, committedAtMs: nowMs };
}

// === Display =============================================================================

/** Minor units to a display string, exact. `decimals` is the coin's, not a preference. */
export function formatMinor(amount: Minor, decimals: number, symbol: string): string {
  const unit = 10n ** BigInt(decimals);
  const whole = amount / unit;
  const frac = (amount % unit).toString().padStart(decimals, '0').replace(/0+$/, '');
  const num = frac.length === 0 ? `${whole}` : `${whole}.${frac}`;
  return `${num} ${symbol}`;
}

/** Whole days/hours/minutes to a deadline. Returns null once it has passed. */
export function countdown(toMs: number, nowMs: number): { d: number; h: number; m: number; s: number } | null {
  const ms = toMs - nowMs;
  if (ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}
