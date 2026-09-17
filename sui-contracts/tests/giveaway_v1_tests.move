// SPDX-License-Identifier: BUSL-1.1
// Copyright (c) 2026 Northlatch Labs LLC
// Built-by: @projectx.sui · Co-authored-by: Claude
/// The invariants the giveaway guarantees.
///
/// The load-bearing one is the last section: **a deposit comes back in full, to the address that
/// placed it, out of every state that is not `OPEN`, and nobody else can ever reach it.** If that
/// stops holding, the deposit is a payment, the giveaway is a sale, and the entire legal and
/// commercial position rests on a false statement. So it is checked against worked numbers, in
/// every terminal state, and from the outside as well — the escrow ends empty because each
/// entrant got their own money, not because the arithmetic happened to net out.
#[test_only]
module projectx_raffle::giveaway_v1_tests;

use projectx_raffle::giveaway_v1::{Self as G, Giveaway, GiveawayCap};
use projectx_raffle::raffle_v1::{Self as R, Platform, PlatformCap};
use std::string;
use std::unit_test::destroy;
use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::random::{Self, Random};
use sui::sui::SUI;
use sui::test_scenario::{Self as ts, Scenario};

/// A coin type that is not SUI, so the tests prove the prize's type and the deposit's type are
/// genuinely independent rather than accidentally the same.
public struct PRIZE has drop {}

const PX: address = @0x9111;      // ProjectX, holds the PlatformCap
const ORG: address = @0x0126;     // the organiser
const ALICE: address = @0xA;
const BOB: address = @0xB;
const CAROL: address = @0xC;
const DAVE: address = @0xD;
const STRANGER: address = @0x57;

/// 0.1 SUI in MIST — the returnable stake.
const DEP: u64 = 100_000_000;
const SEATS: u64 = 4;

const T_CREATE: u64 = 900_000;
const T_OPEN: u64 = 1_000_000;
const T_CLOSE: u64 = 2_000_000;
const T_DRAW: u64 = 2_100_000;
const WINDOW: u64 = 3_600_000;

// === Fixtures ===

fun open_platform(sc: &mut Scenario) {
    sc.next_tx(PX);
    R::init_for_testing(sc.ctx());
    sc.next_tx(PX);
    let mut p = sc.take_shared<Platform>();
    let cap = sc.take_from_sender<PlatformCap>();
    p.set_fee_bps(&cap, 250);
    p.set_paused(&cap, false);
    p.allow_organiser(&cap, ORG);
    ts::return_shared(p);
    sc.return_to_sender(cap);
}

fun clock_at(sc: &mut Scenario, ms: u64): Clock {
    let mut c = clock::create_for_testing(sc.ctx());
    c.set_for_testing(ms);
    c
}

fun money(sc: &mut Scenario, amount: u64): Coin<SUI> {
    coin::mint_for_testing<SUI>(amount, sc.ctx())
}

/// `deposit` of zero makes the sponsored shape; anything else makes the deposit shape.
fun make(sc: &mut Scenario, deposit: u64, seats: u64) {
    sc.next_tx(ORG);
    let p = sc.take_shared<Platform>();
    let c = clock_at(sc, T_CREATE);
    let cap = G::create_giveaway<SUI>(
        &p,
        string::utf8(b"Example Promotions Ltd"),
        string::utf8(b"Launch week giveaway"),
        string::utf8(b"A Steam Deck OLED"),
        deposit, seats,
        T_OPEN, T_CLOSE, T_DRAW, WINDOW,
        &c, sc.ctx(),
    );
    transfer::public_transfer(cap, ORG);
    destroy(c);
    ts::return_shared(p);
}

fun take_free(sc: &mut Scenario, who: address, ms: u64) {
    sc.next_tx(who);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let c = clock_at(sc, ms);
    g.take_free_seat(&c, sc.ctx());
    destroy(c);
    ts::return_shared(g);
}

/// Pay `sent` for a seat and return the change, so a test can assert on it.
fun take_paid(sc: &mut Scenario, who: address, ms: u64, sent: u64): u64 {
    sc.next_tx(who);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let c = clock_at(sc, ms);
    let change = g.take_seat(money(sc, sent), &c, sc.ctx());
    let left = change.value();
    destroy(change);
    destroy(c);
    ts::return_shared(g);
    left
}

fun seal(sc: &mut Scenario, ms: u64) {
    sc.next_tx(STRANGER);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let c = clock_at(sc, ms);
    g.close(&c);
    destroy(c);
    ts::return_shared(g);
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

fun run_draw(sc: &mut Scenario, ms: u64) {
    sc.next_tx(ORG);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let cap = sc.take_from_sender<GiveawayCap>();
    let rnd = sc.take_shared<Random>();
    let c = clock_at(sc, ms);
    g.draw_for_testing(&cap, &rnd, &c, sc.ctx());
    destroy(c);
    ts::return_shared(rnd);
    sc.return_to_sender(cap);
    ts::return_shared(g);
}

/// Withdraw as `who` and return what came back.
fun withdraw(sc: &mut Scenario, who: address): u64 {
    sc.next_tx(who);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let back = g.withdraw_deposit(sc.ctx());
    let v = back.value();
    destroy(back);
    ts::return_shared(g);
    v
}

// === The two shapes ===

#[test]
fun a_sponsored_seat_costs_the_entrant_nothing_and_the_contract_holds_nothing() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);

    take_free(&mut sc, ALICE, T_OPEN);
    take_free(&mut sc, BOB, T_OPEN + 1);

    sc.next_tx(STRANGER);
    let g = sc.take_shared<Giveaway<SUI>>();
    assert!(g.is_sponsored());
    assert!(g.seats_taken() == 2);
    // Not "a small amount" — none. There is no balance to argue about.
    assert!(g.deposits_held() == 0);
    assert!(g.deposit_of(ALICE) == 0);
    ts::return_shared(g);
    sc.end();
}

#[test]
fun a_deposit_seat_locks_the_stated_amount_exactly_and_returns_the_change() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, DEP, SEATS);

    // Sent four times the deposit. The contract takes the deposit and hands back the rest —
    // an over-payment that stuck would make the locked amount and the returnable amount two
    // different numbers.
    let change = take_paid(&mut sc, ALICE, T_OPEN, DEP * 4);
    assert!(change == DEP * 3);

    sc.next_tx(STRANGER);
    let g = sc.take_shared<Giveaway<SUI>>();
    assert!(!g.is_sponsored());
    assert!(g.deposits_held() == DEP);
    assert!(g.deposit_of(ALICE) == DEP);
    ts::return_shared(g);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EWrongEntryKind)]
fun a_free_seat_cannot_be_taken_on_a_giveaway_that_asks_for_a_deposit() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, DEP, SEATS);
    take_free(&mut sc, ALICE, T_OPEN);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EWrongEntryKind)]
fun a_deposit_cannot_be_placed_on_a_sponsored_giveaway() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);
    take_paid(&mut sc, ALICE, T_OPEN, DEP);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EUnderpaid)]
fun a_short_deposit_is_refused_rather_than_part_seated() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, DEP, SEATS);
    take_paid(&mut sc, ALICE, T_OPEN, DEP - 1);
    sc.end();
}

// === One seat per address ===

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EAlreadySeated)]
fun nobody_takes_a_second_seat() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);
    take_free(&mut sc, ALICE, T_OPEN);
    take_free(&mut sc, ALICE, T_OPEN + 1);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EAlreadySeated)]
fun a_second_deposit_does_not_buy_a_second_seat() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, DEP, SEATS);
    take_paid(&mut sc, ALICE, T_OPEN, DEP);
    take_paid(&mut sc, ALICE, T_OPEN + 1, DEP);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EFull)]
fun the_seat_count_is_a_ceiling() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, 2);
    take_free(&mut sc, ALICE, T_OPEN);
    take_free(&mut sc, BOB, T_OPEN + 1);
    take_free(&mut sc, CAROL, T_OPEN + 2);
    sc.end();
}

#[test]
fun every_seat_is_held_by_the_address_that_took_it() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);
    take_free(&mut sc, ALICE, T_OPEN);
    take_free(&mut sc, BOB, T_OPEN + 1);
    take_free(&mut sc, CAROL, T_OPEN + 2);

    sc.next_tx(STRANGER);
    let g = sc.take_shared<Giveaway<SUI>>();
    assert!(g.holder_of_seat(0) == ALICE);
    assert!(g.holder_of_seat(1) == BOB);
    assert!(g.holder_of_seat(2) == CAROL);
    assert!(g.has_seat(ALICE) && !g.has_seat(DAVE));
    ts::return_shared(g);
    sc.end();
}

// === The entry window ===

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EEntryNotOpenYet)]
fun no_seat_is_taken_before_entry_opens() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);
    take_free(&mut sc, ALICE, T_OPEN - 1);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EEntryOver)]
fun no_seat_is_taken_after_entry_closes() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);
    take_free(&mut sc, ALICE, T_CLOSE);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::ENotOpen)]
fun no_seat_is_taken_after_the_list_is_sealed() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);
    take_free(&mut sc, ALICE, T_OPEN);
    seal(&mut sc, T_CLOSE);
    take_free(&mut sc, BOB, T_CLOSE);
    sc.end();
}

// === Sealing ===

#[test]
fun sealing_is_permissionless_and_a_stranger_may_do_it() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);
    take_free(&mut sc, ALICE, T_OPEN);
    // STRANGER holds no cap and no seat. The seal must not wait for the organiser, because the
    // deposits do not unlock until it lands.
    seal(&mut sc, T_CLOSE);

    sc.next_tx(STRANGER);
    let g = sc.take_shared<Giveaway<SUI>>();
    assert!(g.state() == G::state_closed());
    ts::return_shared(g);
    sc.end();
}

#[test]
fun a_full_giveaway_seals_early() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, 2);
    take_free(&mut sc, ALICE, T_OPEN);
    take_free(&mut sc, BOB, T_OPEN + 1);
    // Well before T_CLOSE: there is nothing left to wait for.
    seal(&mut sc, T_OPEN + 2);

    sc.next_tx(STRANGER);
    let g = sc.take_shared<Giveaway<SUI>>();
    assert!(g.state() == G::state_closed());
    ts::return_shared(g);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EEntryNotOver)]
fun sealing_early_is_refused_while_seats_remain() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);
    take_free(&mut sc, ALICE, T_OPEN);
    seal(&mut sc, T_CLOSE - 1);
    sc.end();
}

#[test]
fun a_giveaway_nobody_entered_seals_straight_to_cancelled() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, DEP, SEATS);
    seal(&mut sc, T_CLOSE);

    sc.next_tx(STRANGER);
    let g = sc.take_shared<Giveaway<SUI>>();
    // Not CLOSED. There is no winner to draw, and CLOSED has no other exit — an escrowed prize
    // would be stranded there forever.
    assert!(g.state() == G::state_cancelled());
    ts::return_shared(g);
    sc.end();
}

// === Cancelling ===

#[test]
fun the_organiser_may_call_it_off_while_it_is_open_and_everyone_is_made_whole() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, DEP, SEATS);
    take_paid(&mut sc, ALICE, T_OPEN, DEP);
    take_paid(&mut sc, BOB, T_OPEN + 1, DEP);

    sc.next_tx(ORG);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let cap = sc.take_from_sender<GiveawayCap>();
    g.cancel(&cap);
    sc.return_to_sender(cap);
    ts::return_shared(g);

    assert!(withdraw(&mut sc, ALICE) == DEP);
    assert!(withdraw(&mut sc, BOB) == DEP);

    sc.next_tx(STRANGER);
    let g = sc.take_shared<Giveaway<SUI>>();
    assert!(g.state() == G::state_cancelled());
    assert!(g.deposits_held() == 0);
    ts::return_shared(g);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::ENotOpen)]
fun the_organiser_cannot_call_it_off_once_the_list_is_sealed() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);
    take_free(&mut sc, ALICE, T_OPEN);
    seal(&mut sc, T_CLOSE);

    // The whole guarantee: having seen who entered, the organiser cannot decide not to run it.
    sc.next_tx(ORG);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let cap = sc.take_from_sender<GiveawayCap>();
    g.cancel(&cap);
    sc.return_to_sender(cap);
    ts::return_shared(g);
    sc.end();
}

// === The draw ===

#[test]
fun the_draw_names_one_of_the_entrants_and_moves_no_money() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, DEP, SEATS);
    take_paid(&mut sc, ALICE, T_OPEN, DEP);
    take_paid(&mut sc, BOB, T_OPEN + 1, DEP);
    take_paid(&mut sc, CAROL, T_OPEN + 2, DEP);
    seal(&mut sc, T_CLOSE);
    arm_randomness(&mut sc);
    run_draw(&mut sc, T_DRAW);

    sc.next_tx(STRANGER);
    let g = sc.take_shared<Giveaway<SUI>>();
    assert!(g.state() == G::state_drawn());
    let w = *g.winner().borrow();
    assert!(w == ALICE || w == BOB || w == CAROL);
    let slot = *g.winning_seat().borrow();
    assert!(slot < 3);
    assert!(g.holder_of_seat(slot) == w);
    // Every penny is still exactly where it was. The draw records a result; it pays nobody.
    assert!(g.deposits_held() == DEP * 3);
    ts::return_shared(g);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::ENotClosed)]
fun the_draw_runs_exactly_once() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);
    take_free(&mut sc, ALICE, T_OPEN);
    take_free(&mut sc, BOB, T_OPEN + 1);
    seal(&mut sc, T_CLOSE);
    arm_randomness(&mut sc);
    run_draw(&mut sc, T_DRAW);
    // A second draw would be a second answer to a question already answered.
    run_draw(&mut sc, T_DRAW + 1);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EDrawTooEarly)]
fun the_operator_cannot_draw_before_the_published_time() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);
    take_free(&mut sc, ALICE, T_OPEN);
    seal(&mut sc, T_CLOSE);
    arm_randomness(&mut sc);
    run_draw(&mut sc, T_DRAW - 1);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EOperatorWindowOpen)]
fun a_stranger_cannot_draw_inside_the_operators_window() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);
    take_free(&mut sc, ALICE, T_OPEN);
    seal(&mut sc, T_CLOSE);
    arm_randomness(&mut sc);

    sc.next_tx(STRANGER);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let rnd = sc.take_shared<Random>();
    let c = clock_at(&mut sc, T_DRAW + WINDOW - 1);
    g.draw_permissionless_for_testing(&rnd, &c, sc.ctx());
    destroy(c);
    ts::return_shared(rnd);
    ts::return_shared(g);
    sc.end();
}

#[test]
fun an_absent_organiser_delays_the_result_and_cannot_withhold_it() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, DEP, SEATS);
    take_paid(&mut sc, ALICE, T_OPEN, DEP);
    take_paid(&mut sc, BOB, T_OPEN + 1, DEP);
    seal(&mut sc, T_CLOSE);
    arm_randomness(&mut sc);

    // ORG never draws. Past the window, anyone may — including an entrant with a stake in it.
    sc.next_tx(CAROL);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let rnd = sc.take_shared<Random>();
    let c = clock_at(&mut sc, T_DRAW + WINDOW);
    g.draw_permissionless_for_testing(&rnd, &c, sc.ctx());
    destroy(c);
    ts::return_shared(rnd);
    assert!(g.state() == G::state_drawn());
    ts::return_shared(g);
    sc.end();
}

// === The invariant: a deposit is the entrant's, in every state ===

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EStillLocked)]
fun a_deposit_cannot_be_taken_back_while_entry_is_still_open() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, DEP, SEATS);
    take_paid(&mut sc, ALICE, T_OPEN, DEP);
    // Withdrawing here would keep the seat and release the stake, which is the sybil discount
    // the deposit exists to remove.
    withdraw(&mut sc, ALICE);
    sc.end();
}

#[test]
fun every_deposit_comes_back_in_full_at_the_seal_and_the_escrow_ends_empty() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, DEP, SEATS);
    take_paid(&mut sc, ALICE, T_OPEN, DEP);
    take_paid(&mut sc, BOB, T_OPEN + 1, DEP);
    take_paid(&mut sc, CAROL, T_OPEN + 2, DEP);
    take_paid(&mut sc, DAVE, T_OPEN + 3, DEP);
    seal(&mut sc, T_CLOSE);

    // Worked numbers, not "greater than zero": 0.1 SUI in, 0.1 SUI out, four times over. No fee
    // has been taken because there is no code that could take one.
    assert!(withdraw(&mut sc, ALICE) == DEP);
    assert!(withdraw(&mut sc, BOB) == DEP);
    assert!(withdraw(&mut sc, CAROL) == DEP);
    assert!(withdraw(&mut sc, DAVE) == DEP);

    sc.next_tx(STRANGER);
    let g = sc.take_shared<Giveaway<SUI>>();
    assert!(g.deposits_held() == 0);
    assert!(g.has_withdrawn(ALICE) && g.has_withdrawn(DAVE));
    ts::return_shared(g);
    sc.end();
}

#[test]
fun the_loser_and_the_winner_get_the_same_deposit_back() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, DEP, SEATS);
    take_paid(&mut sc, ALICE, T_OPEN, DEP);
    take_paid(&mut sc, BOB, T_OPEN + 1, DEP);
    seal(&mut sc, T_CLOSE);
    arm_randomness(&mut sc);
    run_draw(&mut sc, T_DRAW);

    // Winning is worth the prize. It is not worth more of your own money back, and losing is
    // not worth less.
    assert!(withdraw(&mut sc, ALICE) == DEP);
    assert!(withdraw(&mut sc, BOB) == DEP);

    sc.next_tx(STRANGER);
    let g = sc.take_shared<Giveaway<SUI>>();
    assert!(g.deposits_held() == 0);
    ts::return_shared(g);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EAlreadyWithdrawn)]
fun a_deposit_comes_back_once() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, DEP, SEATS);
    take_paid(&mut sc, ALICE, T_OPEN, DEP);
    take_paid(&mut sc, BOB, T_OPEN + 1, DEP);
    seal(&mut sc, T_CLOSE);
    withdraw(&mut sc, ALICE);
    withdraw(&mut sc, ALICE);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::ENothingToWithdraw)]
fun there_is_nothing_to_take_back_from_a_sponsored_giveaway() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);
    take_free(&mut sc, ALICE, T_OPEN);
    seal(&mut sc, T_CLOSE);
    withdraw(&mut sc, ALICE);
    sc.end();
}

#[test]
#[expected_failure]
fun somebody_who_never_entered_has_nothing_to_withdraw() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, DEP, SEATS);
    take_paid(&mut sc, ALICE, T_OPEN, DEP);
    seal(&mut sc, T_CLOSE);
    // No seat, so no row to borrow. The table refuses before any balance is touched.
    withdraw(&mut sc, STRANGER);
    sc.end();
}

// === The prize ===

#[test]
fun an_escrowed_prize_is_visible_before_anyone_enters_and_goes_only_to_the_winner() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);

    sc.next_tx(ORG);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let cap = sc.take_from_sender<GiveawayCap>();
    g.fund_prize(&cap, coin::mint_for_testing<PRIZE>(5_000, sc.ctx()));
    // Twice, because a top-up must add rather than replace.
    g.fund_prize(&cap, coin::mint_for_testing<PRIZE>(1_500, sc.ctx()));
    assert!(g.prize_pot<SUI, PRIZE>() == 6_500);
    sc.return_to_sender(cap);
    ts::return_shared(g);

    take_free(&mut sc, ALICE, T_OPEN);
    seal(&mut sc, T_CLOSE);
    arm_randomness(&mut sc);
    run_draw(&mut sc, T_DRAW);

    // One entrant, so the winner is known and the claim can be asserted exactly.
    sc.next_tx(ALICE);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    assert!(*g.winner().borrow() == ALICE);
    let won = g.claim_prize<SUI, PRIZE>(sc.ctx());
    assert!(won.value() == 6_500);
    destroy(won);
    assert!(g.prize_claimed());
    assert!(g.prize_pot<SUI, PRIZE>() == 0);
    ts::return_shared(g);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::ENotTheWinner)]
fun a_losing_entrant_cannot_take_the_prize() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);

    sc.next_tx(ORG);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let cap = sc.take_from_sender<GiveawayCap>();
    g.fund_prize(&cap, coin::mint_for_testing<PRIZE>(5_000, sc.ctx()));
    sc.return_to_sender(cap);
    ts::return_shared(g);

    take_free(&mut sc, ALICE, T_OPEN);
    seal(&mut sc, T_CLOSE);
    arm_randomness(&mut sc);
    run_draw(&mut sc, T_DRAW);

    sc.next_tx(BOB);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let won = g.claim_prize<SUI, PRIZE>(sc.ctx());
    destroy(won);
    ts::return_shared(g);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::ENotOpen)]
fun the_prize_cannot_be_topped_up_after_the_list_is_sealed() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);
    take_free(&mut sc, ALICE, T_OPEN);
    seal(&mut sc, T_CLOSE);

    // What an entrant saw when they decided to enter is what the winner gets.
    sc.next_tx(ORG);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let cap = sc.take_from_sender<GiveawayCap>();
    g.fund_prize(&cap, coin::mint_for_testing<PRIZE>(5_000, sc.ctx()));
    sc.return_to_sender(cap);
    ts::return_shared(g);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::ENotCancelled)]
fun the_organiser_cannot_take_the_prize_back_once_it_has_been_drawn() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);

    sc.next_tx(ORG);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let cap = sc.take_from_sender<GiveawayCap>();
    g.fund_prize(&cap, coin::mint_for_testing<PRIZE>(5_000, sc.ctx()));
    sc.return_to_sender(cap);
    ts::return_shared(g);

    take_free(&mut sc, ALICE, T_OPEN);
    seal(&mut sc, T_CLOSE);
    arm_randomness(&mut sc);
    run_draw(&mut sc, T_DRAW);

    sc.next_tx(ORG);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let cap = sc.take_from_sender<GiveawayCap>();
    let back = g.reclaim_prize<SUI, PRIZE>(&cap, sc.ctx());
    destroy(back);
    sc.return_to_sender(cap);
    ts::return_shared(g);
    sc.end();
}

#[test]
fun a_prize_on_a_giveaway_nobody_entered_goes_back_to_the_organiser() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);

    sc.next_tx(ORG);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let cap = sc.take_from_sender<GiveawayCap>();
    g.fund_prize(&cap, coin::mint_for_testing<PRIZE>(5_000, sc.ctx()));
    sc.return_to_sender(cap);
    ts::return_shared(g);

    seal(&mut sc, T_CLOSE);

    sc.next_tx(ORG);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    let cap = sc.take_from_sender<GiveawayCap>();
    assert!(g.state() == G::state_cancelled());
    let back = g.reclaim_prize<SUI, PRIZE>(&cap, sc.ctx());
    assert!(back.value() == 5_000);
    destroy(back);
    sc.return_to_sender(cap);
    ts::return_shared(g);
    sc.end();
}

// === Admission ===

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EOrganiserNotAllowed)]
fun an_unvetted_address_cannot_create_a_giveaway() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);

    sc.next_tx(STRANGER);
    let p = sc.take_shared<Platform>();
    let c = clock_at(&mut sc, T_CREATE);
    let cap = G::create_giveaway<SUI>(
        &p,
        string::utf8(b"Not Vetted Ltd"),
        string::utf8(b"t"), string::utf8(b"p"),
        0, SEATS, T_OPEN, T_CLOSE, T_DRAW, WINDOW,
        &c, sc.ctx(),
    );
    destroy(cap);
    destroy(c);
    ts::return_shared(p);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EPlatformPaused)]
fun no_giveaway_is_created_while_the_platform_is_paused() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);

    sc.next_tx(PX);
    let mut p = sc.take_shared<Platform>();
    let pcap = sc.take_from_sender<PlatformCap>();
    p.set_paused(&pcap, true);
    sc.return_to_sender(pcap);
    ts::return_shared(p);

    make(&mut sc, 0, SEATS);
    sc.end();
}

#[test]
fun a_giveaway_knows_which_platform_admitted_it() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);

    sc.next_tx(STRANGER);
    let p = sc.take_shared<Platform>();
    let g = sc.take_shared<Giveaway<SUI>>();
    assert!(g.belongs_to(&p));
    g.assert_belongs_to(&p);
    assert!(g.platform_of() == object::id(&p));
    assert!(g.operator() == ORG);
    ts::return_shared(g);
    ts::return_shared(p);
    sc.end();
}

// === Schedule ===

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EScheduleInPast)]
fun a_giveaway_cannot_be_born_closed() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);

    sc.next_tx(ORG);
    let p = sc.take_shared<Platform>();
    let c = clock_at(&mut sc, T_CLOSE);
    let cap = G::create_giveaway<SUI>(
        &p, string::utf8(b"Example Promotions Ltd"),
        string::utf8(b"t"), string::utf8(b"p"),
        0, SEATS, T_OPEN, T_CLOSE, T_DRAW, WINDOW,
        &c, sc.ctx(),
    );
    destroy(cap);
    destroy(c);
    ts::return_shared(p);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EOperatorWindowOutOfRange)]
fun an_unbounded_operator_window_is_refused() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);

    sc.next_tx(ORG);
    let p = sc.take_shared<Platform>();
    let c = clock_at(&mut sc, T_CREATE);
    // A window nobody outlives would remove the liveness guarantee silently, and the deposits
    // have no other way out once the list is sealed.
    let cap = G::create_giveaway<SUI>(
        &p, string::utf8(b"Example Promotions Ltd"),
        string::utf8(b"t"), string::utf8(b"p"),
        0, SEATS, T_OPEN, T_CLOSE, T_DRAW, 365 * 24 * 60 * 60 * 1000,
        &c, sc.ctx(),
    );
    destroy(cap);
    destroy(c);
    ts::return_shared(p);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EBadSeatCount)]
fun a_giveaway_with_no_seats_is_refused() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, 0);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EEmptyText)]
fun a_giveaway_without_a_named_promoter_is_refused() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);

    sc.next_tx(ORG);
    let p = sc.take_shared<Platform>();
    let c = clock_at(&mut sc, T_CREATE);
    let cap = G::create_giveaway<SUI>(
        &p, string::utf8(b""), string::utf8(b"t"), string::utf8(b"p"),
        0, SEATS, T_OPEN, T_CLOSE, T_DRAW, WINDOW,
        &c, sc.ctx(),
    );
    destroy(cap);
    destroy(c);
    ts::return_shared(p);
    sc.end();
}

// === Version gate ===

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EWrongVersion)]
fun a_giveaway_from_a_future_version_refuses_entry() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);

    sc.next_tx(ORG);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    g.set_version_for_testing(2);
    ts::return_shared(g);

    take_free(&mut sc, ALICE, T_OPEN);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EWrongVersion)]
fun a_giveaway_from_a_future_version_refuses_a_withdrawal() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, DEP, SEATS);
    take_paid(&mut sc, ALICE, T_OPEN, DEP);
    seal(&mut sc, T_CLOSE);

    sc.next_tx(ORG);
    let mut g = sc.take_shared<Giveaway<SUI>>();
    g.set_version_for_testing(2);
    ts::return_shared(g);

    withdraw(&mut sc, ALICE);
    sc.end();
}

// === The cap ===

#[test]
#[expected_failure(abort_code = projectx_raffle::giveaway_v1::EWrongGiveaway)]
fun a_cap_from_one_giveaway_has_no_authority_over_another() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make(&mut sc, 0, SEATS);

    sc.next_tx(ORG);
    let first = sc.take_from_sender<GiveawayCap>();

    make(&mut sc, 0, SEATS);
    sc.next_tx(ORG);
    let mut second = sc.take_shared<Giveaway<SUI>>();
    assert!(first.giveaway_of() != object::id(&second));
    second.cancel(&first);
    ts::return_shared(second);
    sc.return_to_sender(first);
    sc.end();
}
