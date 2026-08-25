// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RaffleError,
  availableBulkOptions,
  clampQuantity,
  commitAnswer,
  countdown,
  formatMinor,
  headroom,
  lineTotal,
  raffleState,
  soldPercent,
  validateFreeRoute,
  validateQuestion,
  validateSpec,
  TICKETS_PER_FREE_ENTRY,
  MAX_DRAW_HORIZON_MS,
  type FreeEntryRoute,
  type RaffleSpec,
  type SkillQuestion,
} from './raffle';

const QUESTION: SkillQuestion = {
  prompt: 'What is the capital of France?',
  answers: ['Paris', 'London', 'Amsterdam', 'Lisbon'],
  correctIndex: 0,
};

const HOUR = 3_600_000;
const T0 = 1_800_000_000_000;

const SPEC: RaffleSpec = {
  organiserLegalName: 'Example Competitions Ltd',
  title: 'Win a 2026 Land Rover Defender',
  prizeDescription: 'A 2026 Land Rover Defender 110, delivered to the winner’s address.',
  ticketPriceMinor: 240n, // £2.40
  totalTickets: 59_900,
  minTickets: 20_000,
  maxPerEntrant: 500,
  opensAtMs: T0,
  closesAtMs: T0 + 72 * HOUR,
  drawAtMs: T0 + 73 * HOUR,
  question: QUESTION,
  gasSponsored: true,
  freeRoutes: [
    {
      kind: 'postal',
      label: 'Free postal entry',
      instructions: 'Send an unenclosed postcard with your name, address and answer to …',
      maxPerEntrant: 1,
    },
  ],
};

// === Spec validation =====================================================================

test('a well-formed spec passes', () => {
  assert.doesNotThrow(() => validateSpec(SPEC));
});

test('the organiser’s legal name is required', () => {
  // Regulatory, not cosmetic: the promotion has to name who is running it.
  assert.throws(() => validateSpec({ ...SPEC, organiserLegalName: '   ' }), RaffleError);
});

test('a minimum above the total could never succeed, so it is refused', () => {
  assert.throws(() => validateSpec({ ...SPEC, minTickets: 60_000 }), RaffleError);
});

test('the draw cannot precede the close', () => {
  // Otherwise entries are still arriving while the winner is being picked.
  assert.throws(() => validateSpec({ ...SPEC, drawAtMs: SPEC.closesAtMs - 1 }), RaffleError);
  assert.doesNotThrow(() => validateSpec({ ...SPEC, drawAtMs: SPEC.closesAtMs }));
});

test('the draw cannot be scheduled beyond a year after the close', () => {
  // A draw far enough out is not a late draw, it is a locked escrow: close() is permissionless,
  // and CLOSED has no exit that does not wait on the draw clock.
  const edge = SPEC.closesAtMs + MAX_DRAW_HORIZON_MS;
  assert.doesNotThrow(() => validateSpec({ ...SPEC, drawAtMs: edge }));
  assert.throws(() => validateSpec({ ...SPEC, drawAtMs: edge + 1 }), RaffleError);
});

test('the year 20260 typo is refused', () => {
  // The scenario this bound exists for: 20260 typed for 2026 in the draw field. It clears the
  // close check, both contract assertions, and would sell tickets against an escrow nobody could
  // ever reach.
  assert.throws(() => validateSpec({ ...SPEC, drawAtMs: Date.UTC(20260, 0, 15) }), RaffleError);
});

test('sales must close after they open', () => {
  assert.throws(() => validateSpec({ ...SPEC, closesAtMs: SPEC.opensAtMs }), RaffleError);
});

test('a zero or negative ticket price is refused', () => {
  assert.throws(() => validateSpec({ ...SPEC, ticketPriceMinor: 0n }), RaffleError);
});

test('a per-entrant cap above the total is refused', () => {
  assert.throws(() => validateSpec({ ...SPEC, maxPerEntrant: 60_000 }), RaffleError);
});

// === The question ========================================================================

test('exactly four answers, all filled, all distinct', () => {
  assert.throws(() => validateQuestion({ ...QUESTION, answers: ['Paris', 'London', 'Rome'] }), RaffleError);
  assert.throws(() => validateQuestion({ ...QUESTION, answers: ['Paris', '', 'Rome', 'Lisbon'] }), RaffleError);
  // Duplicates make the question unanswerable: two answers are equally right.
  assert.throws(() => validateQuestion({ ...QUESTION, answers: ['Paris', 'paris', 'Rome', 'Lisbon'] }), RaffleError);
});

test('exactly one answer is marked correct, and it must exist', () => {
  assert.throws(() => validateQuestion({ ...QUESTION, correctIndex: 4 }), RaffleError);
  assert.throws(() => validateQuestion({ ...QUESTION, correctIndex: -1 }), RaffleError);
});

test('a committed answer records what was chosen, not just whether it was right', () => {
  const right = commitAnswer(QUESTION, 0, T0);
  assert.equal(right.correct, true);
  assert.equal(right.selectedIndex, 0);

  const wrong = commitAnswer(QUESTION, 2, T0);
  assert.equal(wrong.correct, false);
  // The chosen index is kept: the organiser's rules are applied to what the entrant actually
  // picked, not to a boolean somebody could later dispute.
  assert.equal(wrong.selectedIndex, 2);
});

test('an answer outside the four is refused', () => {
  assert.throws(() => commitAnswer(QUESTION, 9, T0), RaffleError);
  assert.throws(() => commitAnswer(QUESTION, -1, T0), RaffleError);
});

// === State ===============================================================================

test('state is derived from the clock and the count, never stored', () => {
  const s = (now: number, sold: number) => raffleState(SPEC, now, sold, false, false);
  assert.equal(s(T0 - 1, 0), 'SCHEDULED');
  assert.equal(s(T0, 0), 'OPEN');
  assert.equal(s(T0 + HOUR, 100), 'OPEN');
  assert.equal(s(T0 + 72 * HOUR, 100), 'CLOSED');
  assert.equal(s(T0 + HOUR, SPEC.totalTickets), 'SOLD_OUT');
});

test('sold out beats open even before the close', () => {
  assert.equal(raffleState(SPEC, T0 + HOUR, SPEC.totalTickets, false, false), 'SOLD_OUT');
});

test('drawn and refunding outrank everything', () => {
  assert.equal(raffleState(SPEC, T0 + HOUR, 10, true, false), 'DRAWN');
  assert.equal(raffleState(SPEC, T0 + HOUR, 10, false, true), 'REFUNDING');
});

// === Quantity ============================================================================

test('headroom respects both the per-entrant cap and what is left', () => {
  assert.equal(headroom(SPEC, 0, 0), 500);
  assert.equal(headroom(SPEC, 490, 0), 10);
  assert.equal(headroom(SPEC, 500, 0), 0);
  assert.equal(headroom(SPEC, 0, 59_895), 5);
  assert.equal(headroom(SPEC, 0, SPEC.totalTickets), 0);
});

test('bulk buttons hide amounts that cannot be bought', () => {
  assert.deepEqual(availableBulkOptions(59_900, 500), [1, 10, 100, 500]);
  assert.deepEqual(availableBulkOptions(30, 500), [1, 10]);
  assert.deepEqual(availableBulkOptions(500, 7), [1]);
  assert.deepEqual(availableBulkOptions(0, 500), []);
  assert.deepEqual(availableBulkOptions(60_000, 50_000), [1, 10, 100, 500, 1000, 5000]);

  // The ladder above is a product choice and may change; this is the part that must not. A
  // button offering more than is buyable sends the entrant to a wallet for a transaction the
  // contract will abort, so check both limits bind, either side of every rung.
  const cases: readonly (readonly [number, number])[] = [
    [0, 0], [1, 9], [9, 1], [10, 10], [99, 100], [100, 99],
    [500, 501], [501, 500], [4_999, 5_000], [5_000, 4_999], [60_000, 50_000],
  ];
  for (const [remaining, room] of cases) {
    const ceiling = Math.min(remaining, room);
    for (const n of availableBulkOptions(remaining, room)) {
      assert.ok(n <= ceiling, `offered ${n} tickets when only ${ceiling} could be bought`);
    }
  }
});

test('a requested quantity is clamped rather than allowed to fail at the contract', () => {
  assert.equal(clampQuantity(25, 500), 25);
  assert.equal(clampQuantity(900, 500), 500);
  assert.equal(clampQuantity(0, 500), 0);
  assert.equal(clampQuantity(-5, 500), 0);
  assert.equal(clampQuantity(7.9, 500), 7);
  assert.equal(clampQuantity(NaN, 500), 0);
  assert.equal(clampQuantity(10, 0), 0);
});

test('line totals are exact, with no float anywhere near the money', () => {
  assert.equal(lineTotal(500, 240n), 120_000n);
  assert.equal(lineTotal(1, 240n), 240n);
  assert.equal(lineTotal(0, 240n), 0n);
  // 0.1 + 0.2 territory: this is the multiplication a float gets wrong at scale.
  assert.equal(lineTotal(3, 10n ** 18n), 3n * 10n ** 18n);
});

// === Progress ============================================================================

test('the bar never reads 100% while tickets remain', () => {
  // A full bar with tickets left is a lie an entrant acts on.
  assert.equal(soldPercent(59_899, 59_900), 99);
  assert.equal(soldPercent(59_900, 59_900), 100);
});

test('the bar never reads 0% once someone has bought', () => {
  assert.equal(soldPercent(1, 59_900), 1);
  assert.equal(soldPercent(0, 59_900), 0);
});

test('the worked example from the live site renders sensibly', () => {
  assert.equal(soldPercent(31_097, 59_900), 51);
});

// === Display =============================================================================

test('minor units render exactly', () => {
  assert.equal(formatMinor(240n, 2, 'GBP'), '2.4 GBP');
  assert.equal(formatMinor(120_000n, 2, 'GBP'), '1200 GBP');
  assert.equal(formatMinor(1n, 2, 'GBP'), '0.01 GBP');
  assert.equal(formatMinor(0n, 2, 'GBP'), '0 GBP');
  assert.equal(formatMinor(100_000_000n, 9, 'SUI'), '0.1 SUI');
});

test('a countdown expires rather than going negative', () => {
  assert.equal(countdown(T0, T0), null);
  assert.equal(countdown(T0 - 1, T0), null);
  assert.deepEqual(countdown(T0 + 90_061_000, T0), { d: 1, h: 1, m: 1, s: 1 });
});


// === Free entry routes ===================================================================

const POSTAL: FreeEntryRoute = SPEC.freeRoutes[0];

test('one free entry is worth exactly one ticket, and that is not configurable', () => {
  // The route exists so its odds match a paid entry's. A constant, not a setting, because a
  // route worth more or less than a ticket is not the route the exemption depends on.
  assert.equal(TICKETS_PER_FREE_ENTRY, 1);
});

test('a free route with no instructions is not a route', () => {
  assert.throws(() => validateFreeRoute({ ...POSTAL, instructions: '  ' }, SPEC), RaffleError);
});

test('a free route cannot out-allow the paid per-entrant cap', () => {
  assert.throws(
    () => validateFreeRoute({ ...POSTAL, maxPerEntrant: SPEC.maxPerEntrant + 1 }, SPEC),
    RaffleError,
  );
  assert.doesNotThrow(() => validateFreeRoute({ ...POSTAL, maxPerEntrant: SPEC.maxPerEntrant }, SPEC));
});

test('a free route must allow at least one entry', () => {
  assert.throws(() => validateFreeRoute({ ...POSTAL, maxPerEntrant: 0 }, SPEC), RaffleError);
});

test('two routes of the same kind are refused', () => {
  // Two "postal" routes is a configuration mistake, and an entrant reading the rules would not
  // be able to tell which one applies.
  assert.throws(
    () => validateSpec({ ...SPEC, freeRoutes: [POSTAL, { ...POSTAL, label: 'Also postal' }] }),
    RaffleError,
  );
});

test('postal and online routes coexist', () => {
  const online: FreeEntryRoute = {
    kind: 'online',
    label: 'Free online entry',
    instructions: 'Complete the free entry form once per day.',
    maxPerEntrant: 1,
  };
  assert.doesNotThrow(() => validateSpec({ ...SPEC, freeRoutes: [POSTAL, online] }));
});

test('a raffle may offer no free route at all — that is the organiser’s call, and their risk', () => {
  assert.doesNotThrow(() => validateSpec({ ...SPEC, freeRoutes: [] }));
});

test('gas sponsorship is a plain flag on the spec', () => {
  assert.doesNotThrow(() => validateSpec({ ...SPEC, gasSponsored: false }));
  assert.doesNotThrow(() => validateSpec({ ...SPEC, gasSponsored: true }));
});
