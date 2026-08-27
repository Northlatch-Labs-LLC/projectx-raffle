// SPDX-License-Identifier: BUSL-1.1
// Copyright (c) 2026 Northlatch Labs LLC
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/// The version gates, and both sides of every clock boundary.
///
/// Version gates: every lifecycle entry point asserts `version == VERSION`, but the public API
/// mints only current-version objects, so the gates were unreachable until the test hooks
/// existed. Each test here stales an object and proves the gate fires.
///
/// Clock boundaries: an off-by-one at a time comparison sells a ticket into a sealed list or
/// draws a winner early, so each boundary is tested on both sides — the last instant that must
/// work and the first instant that must not.
#[test_only]
module projectx_raffle::boundary_and_version_tests;

use projectx_raffle::raffle_v1::{Self as R, Platform, PlatformCap, Raffle, OperatorCap};
use std::string;
use std::unit_test::destroy;
use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::random::{Self, Random};
use sui::sui::SUI;
use sui::test_scenario::{Self as ts, Scenario};

const PX: address = @0x9111;
const ORG: address = @0x0126;
const ALICE: address = @0xA;

const PRICE: u64 = 2_400;
const TOTAL: u64 = 1_000;
const MIN: u64 = 100;
const CAP: u64 = 500;
const FEE_BPS: u64 = 250;

const T_CREATE: u64 = 900_000;
const T_OPEN: u64 = 1_000_000;
const T_CLOSE: u64 = 2_000_000;
const T_DRAW: u64 = 2_100_000;
const WINDOW: u64 = 3_600_000;

// === Fixtures (mirrored from security_v2_tests) ===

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

fun buy_at(sc: &mut Scenario, who: address, n: u64, ms: u64) {
    sc.next_tx(who);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let c = clock_at(sc, ms);
    let change = r.buy_tickets(money(sc, PRICE * n), n, &c, sc.ctx());
    destroy(change);
    destroy(c);
    ts::return_shared(r);
}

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

fun close_at(sc: &mut Scenario, ms: u64) {
    sc.next_tx(PX);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let c = clock_at(sc, ms);
    r.close(&c);
    destroy(c);
    ts::return_shared(r);
}

/// Stale the shared raffle to version zero — the object an upgrade leaves behind.
fun stale_the_raffle(sc: &mut Scenario) {
    sc.next_tx(PX);
    let mut r = sc.take_shared<Raffle<SUI>>();
    R::set_version_for_testing(&mut r, 0);
    ts::return_shared(r);
}

// === Version gates ===

#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::EWrongVersion)]
fun a_stale_raffle_sells_nothing() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    stale_the_raffle(&mut sc);
    buy_at(&mut sc, ALICE, 1, T_OPEN + 1);          // must abort
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::EWrongVersion)]
fun a_stale_raffle_cannot_close() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy_at(&mut sc, ALICE, 200, T_OPEN + 1);
    stale_the_raffle(&mut sc);
    close_at(&mut sc, T_CLOSE + 1);                 // must abort
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::EWrongVersion)]
fun a_stale_raffle_cannot_be_cancelled_before_close() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    stale_the_raffle(&mut sc);
    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let c = clock_at(&mut sc, T_OPEN + 1);
    r.cancel_before_close(&cap, &c);                // must abort
    destroy(c);
    sc.return_to_sender(cap);
    ts::return_shared(r);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::EWrongVersion)]
fun a_stale_raffle_pays_no_proceeds() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    arm_randomness(&mut sc);
    buy_at(&mut sc, ALICE, 200, T_OPEN + 1);
    close_at(&mut sc, T_CLOSE + 1);
    sc.next_tx(ORG);
    {
        let mut r = sc.take_shared<Raffle<SUI>>();
        let cap = sc.take_from_sender<OperatorCap>();
        let rnd = sc.take_shared<Random>();
        let c = clock_at(&mut sc, T_DRAW + 1);
        r.draw_for_testing(&cap, &rnd, &c, sc.ctx());
        destroy(c);
        ts::return_shared(rnd);
        sc.return_to_sender(cap);
        ts::return_shared(r);
    };
    stale_the_raffle(&mut sc);
    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let take = r.claim_operator_proceeds(&cap, sc.ctx());   // must abort
    destroy(take);
    sc.return_to_sender(cap);
    ts::return_shared(r);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::EWrongVersion)]
fun a_stale_raffle_pays_no_fee() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    stale_the_raffle(&mut sc);
    sc.next_tx(PX);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let p = sc.take_shared<Platform>();
    let cap = sc.take_from_sender<PlatformCap>();
    let fee = r.claim_platform_fee(&p, &cap, sc.ctx());     // must abort
    destroy(fee);
    sc.return_to_sender(cap);
    ts::return_shared(p);
    ts::return_shared(r);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::EWrongVersion)]
fun a_stale_raffle_pays_no_refunds() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy_at(&mut sc, ALICE, 10, T_OPEN + 1);         // under the minimum
    close_at(&mut sc, T_CLOSE + 1);                 // REFUNDING
    stale_the_raffle(&mut sc);
    sc.next_tx(ALICE);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let refund = r.claim_refund(sc.ctx());          // must abort
    destroy(refund);
    ts::return_shared(r);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::EWrongVersion)]
fun a_stale_platform_creates_nothing() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    sc.next_tx(PX);
    {
        let mut p = sc.take_shared<Platform>();
        R::set_platform_version_for_testing(&mut p, 0);
        ts::return_shared(p);
    };
    make_raffle(&mut sc);                            // must abort
    sc.end();
}

#[test]
/// `migrate` is the door back into service: a stale platform refuses to create, migrate
/// advances it, and creation works again.
fun migrate_returns_a_stale_platform_to_service() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    sc.next_tx(PX);
    {
        let mut p = sc.take_shared<Platform>();
        R::set_platform_version_for_testing(&mut p, 0);
        let cap = sc.take_from_sender<PlatformCap>();
        p.migrate(&cap);
        assert!(R::platform_version_for_testing(&p) > 0, 0);
        sc.return_to_sender(cap);
        ts::return_shared(p);
    };
    make_raffle(&mut sc);                            // works again
    sc.end();
}

// === Clock boundaries, both sides ===

#[test]
fun the_last_millisecond_still_sells() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy_at(&mut sc, ALICE, 1, T_CLOSE - 1);
    sc.next_tx(PX);
    let r = sc.take_shared<Raffle<SUI>>();
    assert!(r.sold() == 1, 0);
    ts::return_shared(r);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::ESalesOver)]
fun the_close_instant_sells_nothing() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy_at(&mut sc, ALICE, 1, T_CLOSE);              // must abort
    sc.end();
}

#[test]
fun close_fires_at_the_exact_close_instant() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy_at(&mut sc, ALICE, 200, T_OPEN + 1);         // minimum met
    close_at(&mut sc, T_CLOSE);                      // >= is inclusive: legal at the instant
    sc.next_tx(PX);
    let r = sc.take_shared<Raffle<SUI>>();
    assert!(r.state() == R::state_closed(), 0);
    ts::return_shared(r);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::ESalesNotOver)]
fun close_before_the_instant_needs_a_sellout() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy_at(&mut sc, ALICE, 200, T_OPEN + 1);         // sold, but not out
    close_at(&mut sc, T_CLOSE - 1);                  // must abort
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::ESalesOver)]
fun cancel_before_close_dies_at_the_close_instant() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy_at(&mut sc, ALICE, 10, T_OPEN + 1);
    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let c = clock_at(&mut sc, T_CLOSE);              // the instant itself is too late
    r.cancel_before_close(&cap, &c);                 // must abort
    destroy(c);
    sc.return_to_sender(cap);
    ts::return_shared(r);
    sc.end();
}

fun draw_at_ms(sc: &mut Scenario, ms: u64) {
    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let rnd = sc.take_shared<Random>();
    let c = clock_at(sc, ms);
    r.draw_for_testing(&cap, &rnd, &c, sc.ctx());
    destroy(c);
    ts::return_shared(rnd);
    sc.return_to_sender(cap);
    ts::return_shared(r);
}

#[test]
fun the_draw_fires_at_exactly_draw_at() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    arm_randomness(&mut sc);
    buy_at(&mut sc, ALICE, 200, T_OPEN + 1);
    close_at(&mut sc, T_CLOSE + 1);
    draw_at_ms(&mut sc, T_DRAW);                     // >= is inclusive: legal at the instant
    sc.next_tx(PX);
    let r = sc.take_shared<Raffle<SUI>>();
    assert!(r.winner().is_some(), 0);
    ts::return_shared(r);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::EDrawTooEarly)]
fun the_draw_refuses_the_millisecond_before() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    arm_randomness(&mut sc);
    buy_at(&mut sc, ALICE, 200, T_OPEN + 1);
    close_at(&mut sc, T_CLOSE + 1);
    draw_at_ms(&mut sc, T_DRAW - 1);                 // must abort
    sc.end();
}

fun draw_permissionless_at(sc: &mut Scenario, ms: u64) {
    sc.next_tx(ALICE);                               // anyone — that is the point
    let mut r = sc.take_shared<Raffle<SUI>>();
    let rnd = sc.take_shared<Random>();
    let c = clock_at(sc, ms);
    r.draw_permissionless_for_testing(&rnd, &c, sc.ctx());
    destroy(c);
    ts::return_shared(rnd);
    ts::return_shared(r);
}

#[test]
fun the_permissionless_draw_opens_at_exactly_the_window_end() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    arm_randomness(&mut sc);
    buy_at(&mut sc, ALICE, 200, T_OPEN + 1);
    close_at(&mut sc, T_CLOSE + 1);
    draw_permissionless_at(&mut sc, T_DRAW + WINDOW); // >= is inclusive
    sc.next_tx(PX);
    let r = sc.take_shared<Raffle<SUI>>();
    assert!(r.winner().is_some(), 0);
    ts::return_shared(r);
    sc.end();
}

#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::EOperatorWindowOpen)]
fun the_permissionless_draw_waits_out_the_window() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    arm_randomness(&mut sc);
    buy_at(&mut sc, ALICE, 200, T_OPEN + 1);
    close_at(&mut sc, T_CLOSE + 1);
    draw_permissionless_at(&mut sc, T_DRAW + WINDOW - 1); // must abort
    sc.end();
}
