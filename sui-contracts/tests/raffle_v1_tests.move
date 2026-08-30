// SPDX-License-Identifier: BUSL-1.1
// Copyright (c) 2026 Northlatch Labs LLC
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/// The invariants the raffle guarantees.
///
/// Each of these is something that would be theft, a stranded entrant, or a rigged draw if it
/// stopped holding — not a convenience. The money ones are checked against worked numbers rather
/// than against whatever the implementation computes, because a split that takes slightly too
/// much still passes any test written as `fee > 0`.
#[test_only]
module projectx_raffle::raffle_v1_tests;

use projectx_raffle::raffle_v1::{Self as R, Platform, PlatformCap, Raffle, OperatorCap};
use std::string;
use std::unit_test::destroy;
use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::random::{Self, Random};
use sui::sui::SUI;
use sui::test_scenario::{Self as ts, Scenario};

const PX: address = @0x9111;      // ProjectX, holds the PlatformCap
const ORG: address = @0x0126;     // the organiser
const ALICE: address = @0xA;
const BOB: address = @0xB;
const CAROL: address = @0xC;

const PRICE: u64 = 2_400;         // £2.40 in pence
const TOTAL: u64 = 1_000;
const MIN: u64 = 100;
const CAP: u64 = 500;
const FEE_BPS: u64 = 250;         // 2.5%

/// When a raffle is created in these tests. v2 checks the schedule against the clock, so
/// this has to leave a real sales window ahead of T_CLOSE.
const T_CREATE: u64 = 900_000;
const T_OPEN: u64 = 1_000_000;
const T_CLOSE: u64 = 2_000_000;
/// A minute clear of T_CLOSE: `close` is permissionless but somebody still has to call it,
/// so create_raffle_v2 refuses a draw at the same instant as the seal.
const T_DRAW: u64 = 2_100_000;
const WINDOW: u64 = 3_600_000;

// === Fixtures ===

fun open_platform(sc: &mut Scenario) {
    sc.next_tx(PX);
    R::init_for_testing(sc.ctx());
    sc.next_tx(PX);
    let mut p = sc.take_shared<Platform>();
    let cap = sc.take_from_sender<PlatformCap>();
    p.set_fee_bps(&cap, FEE_BPS);
    p.set_paused(&cap, false);
    p.allow_organiser(&cap, ORG);
    ts::return_shared(p);
    sc.return_to_sender(cap);
}

fun make_raffle(sc: &mut Scenario) {
    sc.next_tx(ORG);
    let mut p = sc.take_shared<Platform>();
    let c = clock_at(sc, T_CREATE);
    let cap = R::create_raffle_v2<SUI>(
        &mut p,
        string::utf8(b"Example Competitions Ltd"),
        string::utf8(b"Win a Defender"),
        string::utf8(b"A 2026 Land Rover Defender 110"),
        PRICE, TOTAL, MIN, CAP,
        T_OPEN, T_CLOSE, T_DRAW, WINDOW,
        &c, sc.ctx(),
    );
    transfer::public_transfer(cap, ORG);
    c.destroy_for_testing();
    ts::return_shared(p);
}

fun clock_at(sc: &mut Scenario, ms: u64): Clock {
    let mut c = clock::create_for_testing(sc.ctx());
    c.set_for_testing(ms);
    c
}

fun money(sc: &mut Scenario, amount: u64): Coin<SUI> {
    coin::mint_for_testing<SUI>(amount, sc.ctx())
}

/// Buy `n` tickets as `who`, at `ms`.
fun buy(sc: &mut Scenario, who: address, n: u64, ms: u64) {
    sc.next_tx(who);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let c = clock_at(sc, ms);
    let change = r.buy_tickets(money(sc, PRICE * n), n, &c, sc.ctx());
    destroy(change);
    destroy(c);
    ts::return_shared(r);
}

/// Seed the shared `Random` so a draw can run. Only @0x0 may update it.
fun arm_randomness(sc: &mut Scenario) {
    sc.next_tx(@0x0);
    random::create_for_testing(sc.ctx());
    sc.next_tx(@0x0);
    let mut rnd = sc.take_shared<Random>();
    rnd.update_randomness_state_for_testing(
        0,
        x"1f1e1d1c1b1a191817161514131211100f0e0d0c0b0a09080706050403020100",
        sc.ctx(),
    );
    ts::return_shared(rnd);
}

// === Fail-closed configuration ===

#[test]
fun a_new_platform_sells_nothing() {
    // Paused with a zero fee. A platform that arrived open at a default fee would charge that
    // default in every deployment where somebody forgot to configure one.
    let mut sc = ts::begin(PX);
    sc.next_tx(PX);
    R::init_for_testing(sc.ctx());
    sc.next_tx(PX);
    let p = sc.take_shared<Platform>();
    assert!(p.platform_paused());
    assert!(p.platform_fee_bps() == 0);
    assert!(p.raffles_created() == 0);
    ts::return_shared(p);
    sc.end();
}

#[test]
#[expected_failure(abort_code = R::EPlatformPaused)]
fun no_raffle_can_be_created_while_paused() {
    let mut sc = ts::begin(PX);
    sc.next_tx(PX);
    R::init_for_testing(sc.ctx());
    make_raffle(&mut sc);
    abort
}

#[test]
#[expected_failure(abort_code = R::EFeeTooHigh)]
fun a_fee_above_ten_percent_is_refused() {
    let mut sc = ts::begin(PX);
    sc.next_tx(PX);
    R::init_for_testing(sc.ctx());
    sc.next_tx(PX);
    let mut p = sc.take_shared<Platform>();
    let cap = sc.take_from_sender<PlatformCap>();
    p.set_fee_bps(&cap, 1_001);
    abort
}

#[test]
#[expected_failure(abort_code = R::EBadSchedule)]
fun a_draw_before_the_close_is_refused() {
    // Entries would still be arriving while the winner was picked.
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    sc.next_tx(ORG);
    let mut p = sc.take_shared<Platform>();
    let c = clock_at(&mut sc, T_CREATE);
    let cap = R::create_raffle_v2<SUI>(
        &mut p, string::utf8(b"Org"), string::utf8(b"T"), string::utf8(b"P"),
        PRICE, TOTAL, MIN, CAP, T_OPEN, T_CLOSE, T_CLOSE - 1, WINDOW, &c, sc.ctx(),
    );
    destroy(cap);
    abort
}

#[test]
#[expected_failure(abort_code = R::EBadTicketCounts)]
fun a_minimum_above_the_total_is_refused() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    sc.next_tx(ORG);
    let mut p = sc.take_shared<Platform>();
    let c = clock_at(&mut sc, T_CREATE);
    let cap = R::create_raffle_v2<SUI>(
        &mut p, string::utf8(b"Org"), string::utf8(b"T"), string::utf8(b"P"),
        PRICE, TOTAL, TOTAL + 1, CAP, T_OPEN, T_CLOSE, T_DRAW, WINDOW, &c, sc.ctx(),
    );
    destroy(cap);
    abort
}

// === The v2 schedule rules ===
//
// These are the reason for the upgrade. The old `create_raffle` saw no clock, so it could only
// check that its timestamps were in order — it accepted a raffle already closed at creation, a
// draw on the same instant as the seal, and an operator window of any length. The last is the
// dangerous one: `draw_permissionless` waits for `draw_at_ms + operator_window_ms`, so an
// unbounded window means a sealed raffle whose organiser disappears holds its escrow with no
// way out. `cancel` is unavailable once the list is sealed.

#[test]
#[expected_failure(abort_code = R::EDeprecated)]
fun the_old_creator_now_refuses_everything() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    sc.next_tx(ORG);
    let mut p = sc.take_shared<Platform>();
    let cap = R::create_raffle<SUI>(
        &mut p, string::utf8(b"Org"), string::utf8(b"T"), string::utf8(b"P"),
        PRICE, TOTAL, MIN, CAP, T_OPEN, T_CLOSE, T_DRAW, WINDOW, sc.ctx(),
    );
    destroy(cap);
    abort
}

#[test]
#[expected_failure(abort_code = R::EScheduleInPast)]
fun a_sale_that_has_already_closed_is_refused() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    sc.next_tx(ORG);
    let mut p = sc.take_shared<Platform>();
    // Past T_CLOSE at creation: this raffle would be born closed.
    let c = clock_at(&mut sc, T_CLOSE + 1);
    let cap = R::create_raffle_v2<SUI>(
        &mut p, string::utf8(b"Org"), string::utf8(b"T"), string::utf8(b"P"),
        PRICE, TOTAL, MIN, CAP, T_OPEN, T_CLOSE, T_DRAW, WINDOW, &c, sc.ctx(),
    );
    destroy(cap);
    abort
}

#[test]
#[expected_failure(abort_code = R::EOperatorWindowOutOfRange)]
fun an_operator_window_that_never_expires_is_refused() {
    // The whole point of the upgrade: ten years of exclusivity means the permissionless draw
    // never arrives, so an absent organiser locks the escrow rather than delaying the result.
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    sc.next_tx(ORG);
    let mut p = sc.take_shared<Platform>();
    let c = clock_at(&mut sc, T_CREATE);
    let cap = R::create_raffle_v2<SUI>(
        &mut p, string::utf8(b"Org"), string::utf8(b"T"), string::utf8(b"P"),
        PRICE, TOTAL, MIN, CAP, T_OPEN, T_CLOSE, T_DRAW, 3650 * 24 * 60 * 60 * 1000, &c, sc.ctx(),
    );
    destroy(cap);
    abort
}

#[test]
#[expected_failure(abort_code = R::EOperatorWindowOutOfRange)]
fun a_zero_operator_window_is_refused() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    sc.next_tx(ORG);
    let mut p = sc.take_shared<Platform>();
    let c = clock_at(&mut sc, T_CREATE);
    let cap = R::create_raffle_v2<SUI>(
        &mut p, string::utf8(b"Org"), string::utf8(b"T"), string::utf8(b"P"),
        PRICE, TOTAL, MIN, CAP, T_OPEN, T_CLOSE, T_DRAW, 0, &c, sc.ctx(),
    );
    destroy(cap);
    abort
}

#[test]
#[expected_failure(abort_code = R::EBadSchedule)]
fun a_draw_on_the_same_instant_as_the_seal_is_refused() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    sc.next_tx(ORG);
    let mut p = sc.take_shared<Platform>();
    let c = clock_at(&mut sc, T_CREATE);
    let cap = R::create_raffle_v2<SUI>(
        &mut p, string::utf8(b"Org"), string::utf8(b"T"), string::utf8(b"P"),
        PRICE, TOTAL, MIN, CAP, T_OPEN, T_CLOSE, T_CLOSE, WINDOW, &c, sc.ctx(),
    );
    destroy(cap);
    abort
}

#[test]
fun a_window_at_the_ceiling_is_accepted() {
    // The bound is inclusive. Seven days is allowed; a day more is not.
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    sc.next_tx(ORG);
    let mut p = sc.take_shared<Platform>();
    let c = clock_at(&mut sc, T_CREATE);
    let cap = R::create_raffle_v2<SUI>(
        &mut p, string::utf8(b"Org"), string::utf8(b"T"), string::utf8(b"P"),
        PRICE, TOTAL, MIN, CAP, T_OPEN, T_CLOSE, T_DRAW, 7 * 24 * 60 * 60 * 1000, &c, sc.ctx(),
    );
    destroy(cap);
    c.destroy_for_testing();
    ts::return_shared(p);
    sc.end();
}

#[test]
fun a_draw_at_the_horizon_ceiling_is_accepted() {
    // The bound is inclusive, and anchored to the close like the client's: a year is allowed,
    // a millisecond more is not.
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    sc.next_tx(ORG);
    let mut p = sc.take_shared<Platform>();
    let c = clock_at(&mut sc, T_CREATE);
    let cap = R::create_raffle_v2<SUI>(
        &mut p, string::utf8(b"Org"), string::utf8(b"T"), string::utf8(b"P"),
        PRICE, TOTAL, MIN, CAP,
        T_OPEN, T_CLOSE, T_CLOSE + 365 * 24 * 60 * 60 * 1000, WINDOW, &c, sc.ctx(),
    );
    destroy(cap);
    c.destroy_for_testing();
    ts::return_shared(p);
    sc.end();
}

#[test]
#[expected_failure(abort_code = R::EDrawHorizonExceeded)]
fun a_draw_beyond_a_year_after_the_close_is_refused() {
    // The year-20260 typo: it clears every ordering check, sells tickets normally, and seals
    // into a CLOSED raffle whose only exits wait on a clock nobody alive will see come round.
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    sc.next_tx(ORG);
    let mut p = sc.take_shared<Platform>();
    let c = clock_at(&mut sc, T_CREATE);
    let cap = R::create_raffle_v2<SUI>(
        &mut p, string::utf8(b"Org"), string::utf8(b"T"), string::utf8(b"P"),
        PRICE, TOTAL, MIN, CAP,
        T_OPEN, T_CLOSE, T_CLOSE + 365 * 24 * 60 * 60 * 1000 + 1, WINDOW, &c, sc.ctx(),
    );
    destroy(cap);
    abort
}

// === Selling ===

#[test]
fun tickets_bought_land_as_weight_and_as_escrow() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 10, T_OPEN + 1);

    sc.next_tx(ALICE);
    let r = sc.take_shared<Raffle<SUI>>();
    assert!(r.sold() == 10);
    assert!(r.tickets_of(ALICE) == 10);
    assert!(r.paid_by(ALICE) == PRICE * 10);
    assert!(r.escrow_value() == PRICE * 10);
    assert!(r.state() == R::state_open());
    ts::return_shared(r);
    sc.end();
}

#[test]
fun a_second_purchase_adds_to_the_same_entrant() {
    // Otherwise the per-entrant cap means nothing: buy 500 twice as two "entrants".
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 10, T_OPEN + 1);
    buy(&mut sc, ALICE, 5, T_OPEN + 2);

    sc.next_tx(ALICE);
    let r = sc.take_shared<Raffle<SUI>>();
    assert!(r.tickets_of(ALICE) == 15);
    assert!(r.sold() == 15);
    ts::return_shared(r);
    sc.end();
}

#[test]
fun a_free_entry_weighs_exactly_what_a_paid_ticket_weighs() {
    // The whole legal footing of the promotion rests on this. One free entry is one ticket.
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 3, T_OPEN + 1);

    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let c = clock_at(&mut sc, T_OPEN + 2);
    r.record_free_entry(&cap, BOB, 3, &c);

    assert!(r.tickets_of(BOB) == 3);
    assert!(r.tickets_of(ALICE) == 3);
    // Same weight, and BOB paid nothing for it.
    assert!(r.paid_by(BOB) == 0);
    assert!(r.escrow_value() == PRICE * 3);
    assert!(r.sold() == 6);

    destroy(c);
    sc.return_to_sender(cap);
    ts::return_shared(r);
    sc.end();
}

#[test]
fun a_free_entry_carries_the_same_draw_weight_as_a_paid_ticket() {
    // The sibling test above proves the ticket LEDGER matches. This one proves the DRAW INDEX
    // matches — the Fenwick weights `find` actually samples from. They are updated separately,
    // so a mutation can double one side's odds while every ledger number stays perfect; found
    // by exactly that surviving mutation in the harness. Equal odds is the AMOE legal footing,
    // and odds live here, not in tickets_of.
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 3, T_OPEN + 1);

    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let c = clock_at(&mut sc, T_OPEN + 2);
    r.record_free_entry(&cap, BOB, 3, &c);

    // Same tickets -> byte-for-byte the same weight in the index, pinned to the exact count
    // so neither side can be inflated in step with the other.
    assert!(R::weight_of_for_testing(&r, ALICE) == 3);
    assert!(R::weight_of_for_testing(&r, BOB) == 3);

    destroy(c);
    sc.return_to_sender(cap);
    ts::return_shared(r);
    sc.end();
}

#[test]
#[expected_failure(abort_code = R::EPerEntrantCap)]
fun the_per_entrant_cap_holds_across_separate_purchases() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, CAP, T_OPEN + 1);
    buy(&mut sc, ALICE, 1, T_OPEN + 2);
    abort
}

#[test]
#[expected_failure(abort_code = R::EUnderpaid)]
fun an_underpayment_is_refused() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    sc.next_tx(ALICE);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let c = clock_at(&mut sc, T_OPEN + 1);
    let change = r.buy_tickets(money(&mut sc, PRICE * 10 - 1), 10, &c, sc.ctx());
    destroy(change);
    abort
}

#[test]
fun overpayment_is_returned_rather_than_kept() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    sc.next_tx(ALICE);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let c = clock_at(&mut sc, T_OPEN + 1);
    let change = r.buy_tickets(money(&mut sc, PRICE * 10 + 777), 10, &c, sc.ctx());
    assert!(change.value() == 777);
    assert!(r.escrow_value() == PRICE * 10);
    destroy(change);
    destroy(c);
    ts::return_shared(r);
    sc.end();
}

#[test]
#[expected_failure(abort_code = R::ESalesOver)]
fun no_ticket_is_sold_after_the_close_time() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 1, T_CLOSE);
    abort
}

#[test]
#[expected_failure(abort_code = R::ESoldOut)]
fun selling_past_the_total_is_refused() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, CAP, T_OPEN + 1);
    buy(&mut sc, BOB, CAP, T_OPEN + 2);
    buy(&mut sc, CAROL, 1, T_OPEN + 3); // 1001st ticket
    abort
}

// === Closing ===

#[test]
fun closing_seals_the_list_and_anyone_may_do_it() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, MIN, T_OPEN + 1);

    // CAROL is neither operator nor platform.
    sc.next_tx(CAROL);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let c = clock_at(&mut sc, T_CLOSE);
    r.close(&c);
    assert!(r.state() == R::state_closed());
    destroy(c);
    ts::return_shared(r);
    sc.end();
}

#[test]
fun an_undersold_raffle_closes_into_refunding() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, MIN - 1, T_OPEN + 1);

    sc.next_tx(CAROL);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let c = clock_at(&mut sc, T_CLOSE);
    r.close(&c);
    assert!(r.state() == R::state_refunding());
    destroy(c);
    ts::return_shared(r);
    sc.end();
}

#[test]
#[expected_failure(abort_code = R::ESalesNotOver)]
fun closing_early_is_refused_while_tickets_remain() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 5, T_OPEN + 1);
    sc.next_tx(CAROL);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let c = clock_at(&mut sc, T_CLOSE - 1);
    r.close(&c);
    abort
}

// === The draw ===

#[test]
fun the_draw_names_a_winner_and_moves_no_money() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    arm_randomness(&mut sc);
    buy(&mut sc, ALICE, 60, T_OPEN + 1);
    buy(&mut sc, BOB, 40, T_OPEN + 2);

    sc.next_tx(CAROL);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let c = clock_at(&mut sc, T_CLOSE);
    r.close(&c);
    let escrow_before = r.escrow_value();
    destroy(c);
    ts::return_shared(r);

    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let rnd = sc.take_shared<Random>();
    let c = clock_at(&mut sc, T_DRAW);
    r.draw_for_testing(&cap, &rnd, &c, sc.ctx());

    assert!(r.state() == R::state_drawn());
    assert!(r.winner().is_some());
    let w = *r.winner().borrow();
    assert!(w == ALICE || w == BOB);
    // The draw is not a payment. Nothing left the escrow.
    assert!(r.escrow_value() == escrow_before);

    destroy(c);
    ts::return_shared(rnd);
    sc.return_to_sender(cap);
    ts::return_shared(r);
    sc.end();
}

#[test]
#[expected_failure(abort_code = R::ENotClosed)]
fun the_draw_runs_exactly_once() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    arm_randomness(&mut sc);
    buy(&mut sc, ALICE, MIN, T_OPEN + 1);

    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let rnd = sc.take_shared<Random>();
    let c = clock_at(&mut sc, T_DRAW);
    r.close(&c);
    r.draw_for_testing(&cap, &rnd, &c, sc.ctx());
    // Second attempt: the state is DRAWN, not CLOSED.
    r.draw_for_testing(&cap, &rnd, &c, sc.ctx());
    abort
}

#[test]
#[expected_failure(abort_code = R::EDrawTooEarly)]
fun the_operator_cannot_draw_before_the_draw_time() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    arm_randomness(&mut sc);
    buy(&mut sc, ALICE, MIN, T_OPEN + 1);

    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let rnd = sc.take_shared<Random>();
    let c = clock_at(&mut sc, T_DRAW - 1);
    r.draw_for_testing(&cap, &rnd, &c, sc.ctx());
    abort
}

#[test]
#[expected_failure(abort_code = R::EOperatorWindowOpen)]
fun a_stranger_cannot_draw_inside_the_operators_window() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    arm_randomness(&mut sc);
    buy(&mut sc, ALICE, MIN, T_OPEN + 1);

    sc.next_tx(CAROL);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let rnd = sc.take_shared<Random>();
    let c = clock_at(&mut sc, T_DRAW + WINDOW - 1);
    r.close(&c);
    r.draw_permissionless_for_testing(&rnd, &c, sc.ctx());
    abort
}

#[test]
fun after_the_window_anyone_can_draw() {
    // Liveness: an organiser who disappears delays a result, they do not withhold one.
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    arm_randomness(&mut sc);
    buy(&mut sc, ALICE, MIN, T_OPEN + 1);

    sc.next_tx(CAROL);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let rnd = sc.take_shared<Random>();
    let c = clock_at(&mut sc, T_DRAW + WINDOW);
    r.close(&c);
    r.draw_permissionless_for_testing(&rnd, &c, sc.ctx());
    assert!(r.state() == R::state_drawn());
    assert!(*r.winner().borrow() == ALICE);

    destroy(c);
    ts::return_shared(rnd);
    ts::return_shared(r);
    sc.end();
}

// === Money ===

#[test]
fun the_split_is_exact_and_the_escrow_ends_empty() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    arm_randomness(&mut sc);
    buy(&mut sc, ALICE, 100, T_OPEN + 1);

    // 100 x 2400 = 240,000. Fee 2.5% = 6,000. Operator 234,000.
    let gross = PRICE * 100;
    let expected_fee = gross * FEE_BPS / 10_000;

    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let rnd = sc.take_shared<Random>();
    let c = clock_at(&mut sc, T_DRAW);
    r.close(&c);
    r.draw_for_testing(&cap, &rnd, &c, sc.ctx());

    let proceeds = r.claim_operator_proceeds(&cap, sc.ctx());
    assert!(proceeds.value() == gross - expected_fee);
    assert!(proceeds.value() == 234_000);
    ts::return_shared(r);
    destroy(proceeds);
    destroy(c);
    ts::return_shared(rnd);
    sc.return_to_sender(cap);

    sc.next_tx(PX);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let p = sc.take_shared<Platform>();
    let pcap = sc.take_from_sender<PlatformCap>();
    let fee = r.claim_platform_fee(&p, &pcap, sc.ctx());
    assert!(fee.value() == expected_fee);
    assert!(fee.value() == 6_000);
    // Everything owed has been paid and nothing is stranded.
    assert!(r.escrow_value() == 0);

    destroy(fee);
    sc.return_to_sender(pcap);
    ts::return_shared(p);
    ts::return_shared(r);
    sc.end();
}

#[test]
fun the_fee_cannot_be_raised_on_a_raffle_that_is_already_selling() {
    // Without this an operator is trusting ProjectX not to, and they should not have to.
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 10, T_OPEN + 1);

    sc.next_tx(PX);
    let mut p = sc.take_shared<Platform>();
    let pcap = sc.take_from_sender<PlatformCap>();
    p.set_fee_bps(&pcap, 1_000); // 10%, four times the snapshot
    ts::return_shared(p);
    sc.return_to_sender(pcap);

    sc.next_tx(ALICE);
    let r = sc.take_shared<Raffle<SUI>>();
    assert!(r.fee_bps_snapshot() == FEE_BPS);
    ts::return_shared(r);
    sc.end();
}

#[test]
fun pausing_the_platform_does_not_freeze_a_running_raffle() {
    // A pause that stopped live competitions would make ProjectX a party to somebody else's
    // promotion, and hand us a lever their entrants would have to trust us not to pull.
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);

    sc.next_tx(PX);
    let mut p = sc.take_shared<Platform>();
    let pcap = sc.take_from_sender<PlatformCap>();
    p.set_paused(&pcap, true);
    ts::return_shared(p);
    sc.return_to_sender(pcap);

    buy(&mut sc, ALICE, 10, T_OPEN + 1); // still sells
    sc.next_tx(ALICE);
    let r = sc.take_shared<Raffle<SUI>>();
    assert!(r.sold() == 10);
    ts::return_shared(r);
    sc.end();
}

#[test]
fun an_undersold_raffle_refunds_every_entrant_in_full() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 10, T_OPEN + 1);
    buy(&mut sc, BOB, 20, T_OPEN + 2);

    sc.next_tx(CAROL);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let c = clock_at(&mut sc, T_CLOSE);
    r.close(&c);
    assert!(r.state() == R::state_refunding());
    destroy(c);
    ts::return_shared(r);

    sc.next_tx(ALICE);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let a = r.claim_refund(sc.ctx());
    assert!(a.value() == PRICE * 10);
    destroy(a);
    ts::return_shared(r);

    sc.next_tx(BOB);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let b = r.claim_refund(sc.ctx());
    assert!(b.value() == PRICE * 20);
    // Everyone is out and nothing is left behind.
    assert!(r.escrow_value() == 0);
    destroy(b);
    ts::return_shared(r);
    sc.end();
}

#[test]
#[expected_failure(abort_code = R::EAlreadyClaimed)]
fun a_refund_cannot_be_claimed_twice() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 10, T_OPEN + 1);

    sc.next_tx(CAROL);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let c = clock_at(&mut sc, T_CLOSE);
    r.close(&c);
    destroy(c);
    ts::return_shared(r);

    sc.next_tx(ALICE);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let a = r.claim_refund(sc.ctx());
    destroy(a);
    let b = r.claim_refund(sc.ctx());
    destroy(b);
    abort
}

#[test]
#[expected_failure(abort_code = R::ENotDrawn)]
fun proceeds_cannot_be_claimed_before_the_draw() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, MIN, T_OPEN + 1);

    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let c = clock_at(&mut sc, T_CLOSE);
    r.close(&c);
    let p = r.claim_operator_proceeds(&cap, sc.ctx());
    destroy(p);
    abort
}

#[test]
#[expected_failure(abort_code = R::EWrongRaffle)]
fun an_operator_cap_governs_exactly_one_raffle() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc); // first raffle, cap sent to ORG

    sc.next_tx(ORG);
    let foreign = sc.take_from_sender<OperatorCap>();

    // A second, independent raffle.
    sc.next_tx(ORG);
    let mut p = sc.take_shared<Platform>();
    let c = clock_at(&mut sc, T_CREATE);
    let cap2 = R::create_raffle_v2<SUI>(
        &mut p, string::utf8(b"Other Ltd"), string::utf8(b"T2"), string::utf8(b"P2"),
        PRICE, TOTAL, MIN, CAP, T_OPEN, T_CLOSE, T_DRAW, WINDOW, &c, sc.ctx(),
    );
    ts::return_shared(p);
    let second = cap2.raffle_of();

    sc.next_tx(ORG);
    let mut r2 = ts::take_shared_by_id<Raffle<SUI>>(&sc, second);
    let c = clock_at(&mut sc, T_OPEN + 1);
    // The first raffle's cap, used against the second.
    r2.record_free_entry(&foreign, BOB, 1, &c);
    abort
}

// === Organiser admission ===================================================

#[test]
#[expected_failure(abort_code = R::EOrganiserNotAllowed)]
/// **An unvetted address cannot create a raffle, even on an unpaused platform.**
///
/// This is the whole point of the allowlist. `organiser_legal_name` is free text the contract
/// cannot check, so anyone could previously have run a competition under any company's name on
/// this infrastructure. Admission binds the right to create to an address ProjectX has actually
/// vetted, which is the only part of "who is this organiser" that is enforceable on chain.
fun an_unvetted_address_cannot_create_a_raffle() {
    let mut sc = ts::begin(PX);
    sc.next_tx(PX);
    R::init_for_testing(sc.ctx());
    sc.next_tx(PX);
    let mut p = sc.take_shared<Platform>();
    let cap = sc.take_from_sender<PlatformCap>();
    p.set_paused(&cap, false);
    // Deliberately NOT allow_organiser(ORG).
    ts::return_shared(p);
    sc.return_to_sender(cap);

    make_raffle(&mut sc);
    abort
}

#[test]
/// Admission is idempotent, and revocation of an unknown address is a no-op.
///
/// An admin transaction that aborts for having already succeeded is one an operator retries in a
/// panic during an incident. Both directions settle to the state that was asked for.
fun admission_is_idempotent_in_both_directions() {
    let mut sc = ts::begin(PX);
    sc.next_tx(PX);
    R::init_for_testing(sc.ctx());
    sc.next_tx(PX);
    let mut p = sc.take_shared<Platform>();
    let cap = sc.take_from_sender<PlatformCap>();

    assert!(!p.is_organiser_allowed(ORG), 0);
    p.allow_organiser(&cap, ORG);
    p.allow_organiser(&cap, ORG);
    assert!(p.is_organiser_allowed(ORG), 1);

    p.revoke_organiser(&cap, ORG);
    p.revoke_organiser(&cap, ORG);
    assert!(!p.is_organiser_allowed(ORG), 2);

    // An address never admitted is refused rather than defaulting open.
    p.revoke_organiser(&cap, BOB);
    assert!(!p.is_organiser_allowed(BOB), 3);

    ts::return_shared(p);
    sc.return_to_sender(cap);
    sc.end();
}

#[test]
/// **Revoking an organiser stops new raffles and leaves entrants' money alone.**
///
/// Entrants have already paid into anything the organiser started. A revocation that could strand
/// those funds would be a worse power than the one it exists to control, so it is scoped to
/// creation only — the same scoping the pause flag has.
fun revoking_stops_new_raffles_but_not_running_ones() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);

    sc.next_tx(PX);
    let mut p = sc.take_shared<Platform>();
    let cap = sc.take_from_sender<PlatformCap>();
    p.revoke_organiser(&cap, ORG);
    assert!(!p.is_organiser_allowed(ORG), 0);
    ts::return_shared(p);
    sc.return_to_sender(cap);

    // The raffle they already created keeps selling.
    buy(&mut sc, ALICE, 2, T_OPEN + 1000);

    sc.next_tx(ALICE);
    let r = sc.take_shared<Raffle<SUI>>();
    assert!(r.sold() == 2, 1);
    ts::return_shared(r);
    sc.end();
}

#[test]
#[expected_failure(abort_code = R::EWrongPlatform)]
/// Admission requires this platform's own cap, not merely any `PlatformCap`.
fun a_foreign_cap_cannot_admit_an_organiser() {
    let mut sc = ts::begin(PX);
    sc.next_tx(PX);
    R::init_for_testing(sc.ctx());
    sc.next_tx(PX);
    let cap = sc.take_from_sender<PlatformCap>();
    let mut p = sc.take_shared<Platform>();

    // A second, unrelated deployment — its cap must not carry authority here.
    sc.next_tx(PX);
    R::init_for_testing(sc.ctx());
    sc.next_tx(PX);
    let other_cap = sc.take_from_sender<PlatformCap>();

    p.allow_organiser(&other_cap, ORG);

    ts::return_shared(p);
    sc.return_to_sender(cap);
    sc.return_to_sender(other_cap);
    abort
}

// === Listing control =======================================================

#[test]
/// **Delisting governs promotion and nothing else.**
///
/// The raffle object, its entrant list, its winning number and its escrow are all untouched. This
/// is the invariant the whole design rests on: a protocol claiming draws happen in public cannot
/// also hold a switch that makes them disappear. It may only decline to advertise them.
fun delisting_a_raffle_changes_nothing_about_it() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 3, T_OPEN + 1000);

    sc.next_tx(ALICE);
    let r = sc.take_shared<Raffle<SUI>>();
    let id = object::id(&r);
    let sold_before = r.sold();
    ts::return_shared(r);

    sc.next_tx(PX);
    let mut p = sc.take_shared<Platform>();
    let cap = sc.take_from_sender<PlatformCap>();
    assert!(p.is_raffle_listed(id), 0);
    p.set_raffle_listed(&cap, id, false);
    assert!(!p.is_raffle_listed(id), 1);
    ts::return_shared(p);
    sc.return_to_sender(cap);

    // Everything about the competition itself survives, and it still sells.
    buy(&mut sc, BOB, 2, T_OPEN + 2000);
    sc.next_tx(ALICE);
    let r2 = sc.take_shared<Raffle<SUI>>();
    assert!(r2.sold() == sold_before + 2, 2);
    ts::return_shared(r2);
    sc.end();
}

#[test]
/// A competition is listed the moment it exists — the marker records the exception.
///
/// The opposite default would leave every new organiser invisible until somebody remembered to
/// approve them, and the first anyone would hear of it is an entrant asking where it went.
fun a_new_raffle_is_listed_without_any_admin_action() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);

    sc.next_tx(ALICE);
    let r = sc.take_shared<Raffle<SUI>>();
    let id = object::id(&r);
    ts::return_shared(r);

    sc.next_tx(PX);
    let p = sc.take_shared<Platform>();
    assert!(p.is_raffle_listed(id), 0);
    ts::return_shared(p);
    sc.end();
}

#[test]
/// Listing is idempotent in both directions and restores cleanly.
fun listing_can_be_withdrawn_and_restored() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);

    sc.next_tx(ALICE);
    let r = sc.take_shared<Raffle<SUI>>();
    let id = object::id(&r);
    ts::return_shared(r);

    sc.next_tx(PX);
    let mut p = sc.take_shared<Platform>();
    let cap = sc.take_from_sender<PlatformCap>();

    p.set_raffle_listed(&cap, id, false);
    p.set_raffle_listed(&cap, id, false);
    assert!(!p.is_raffle_listed(id), 0);

    p.set_raffle_listed(&cap, id, true);
    p.set_raffle_listed(&cap, id, true);
    assert!(p.is_raffle_listed(id), 1);

    ts::return_shared(p);
    sc.return_to_sender(cap);
    sc.end();
}

#[test]
#[expected_failure(abort_code = R::EWrongPlatform)]
/// Listing control requires this platform's own cap.
///
/// Written because a mutation run removed the check and every test still passed: the authority
/// binding was documented and unverified, which is the state in which it quietly stops holding.
fun a_foreign_cap_cannot_change_listing() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);

    sc.next_tx(ALICE);
    let r = sc.take_shared<Raffle<SUI>>();
    let id = object::id(&r);
    ts::return_shared(r);

    sc.next_tx(PX);
    let cap = sc.take_from_sender<PlatformCap>();
    let mut p = sc.take_shared<Platform>();

    // A second, unrelated deployment - its cap carries no authority here.
    sc.next_tx(PX);
    R::init_for_testing(sc.ctx());
    sc.next_tx(PX);
    let other_cap = sc.take_from_sender<PlatformCap>();

    p.set_raffle_listed(&other_cap, id, false);

    ts::return_shared(p);
    sc.return_to_sender(cap);
    sc.return_to_sender(other_cap);
    abort
}
