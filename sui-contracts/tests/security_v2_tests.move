// SPDX-License-Identifier: BUSL-1.1
// Copyright (c) 2026 Northlatch Labs LLC
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/// Regression tests for the three defects found in the August 2026 audit.
///
/// Each one is written against the guarantee a buyer or the platform is *told* holds, not against
/// what the implementation currently does — so each fails on the unpatched module. That is the
/// point: a regression test that passes before the fix is measuring nothing.
#[test_only]
module projectx_raffle::security_v2_tests;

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
/// An address the organiser controls. The whole point of finding 3.
const SOCK: address = @0x5000;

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

// === Fixtures (mirrored from raffle_v1_tests) ===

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

fun buy(sc: &mut Scenario, who: address, n: u64, ms: u64) {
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

/// Free entries granted by the organiser, to an address the organiser controls.
fun grant_free(sc: &mut Scenario, to: address, entries: u64, ms: u64) {
    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let c = clock_at(sc, ms);
    r.record_free_entry(&cap, to, entries, &c);
    destroy(c);
    sc.return_to_sender(cap);
    ts::return_shared(r);
}

fun close_at(sc: &mut Scenario, ms: u64) {
    sc.next_tx(PX);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let c = clock_at(sc, ms);
    r.close(&c);
    destroy(c);
    ts::return_shared(r);
}

// === The tests ===

/// FINDING 3 — the `min_tickets` refund guarantee protects *buyers*, so only tickets somebody
/// paid for may satisfy it. Free entries carry draw weight; they must not carry the threshold.
///
/// Without the fix the organiser converts a refund into a payout by granting themselves entries.
#[test]
fun free_entries_do_not_satisfy_the_minimum() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);

    // Ten real buyers' worth of sales. The minimum is 100 — these people are owed a refund.
    buy(&mut sc, ALICE, 10, T_OPEN + 1);
    // The organiser grants themselves 95, pushing `sold` to 105.
    grant_free(&mut sc, SOCK, 95, T_OPEN + 2);

    close_at(&mut sc, T_CLOSE + 1);

    sc.next_tx(PX);
    let r = sc.take_shared<Raffle<SUI>>();
    assert!(r.sold() == 105, 0);                       // the counter did move
    assert!(r.state() == R::state_refunding(), 1);     // but the guarantee still holds
    ts::return_shared(r);
    sc.end();
}

/// FINDING 6 — the platform fee must not be hostage to the organiser. An organiser who never
/// claims, or who loses their cap, must not be able to strand ProjectX's fee forever.
#[test]
fun the_platform_fee_does_not_wait_on_the_organiser() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    arm_randomness(&mut sc);

    buy(&mut sc, ALICE, 200, T_OPEN + 1);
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

    // ProjectX claims FIRST. The organiser has done nothing and may never do anything.
    sc.next_tx(PX);
    {
        let mut r = sc.take_shared<Raffle<SUI>>();
        let p = sc.take_shared<Platform>();
        let cap = sc.take_from_sender<PlatformCap>();
        let gross = PRICE * 200;
        let fee = r.claim_platform_fee(&p, &cap, sc.ctx());
        assert!(fee.value() == gross * FEE_BPS / 10_000, 0);
        destroy(fee);
        sc.return_to_sender(cap);
        ts::return_shared(p);
        ts::return_shared(r);
    };

    // And the organiser can still take exactly the remainder afterwards.
    sc.next_tx(ORG);
    {
        let mut r = sc.take_shared<Raffle<SUI>>();
        let cap = sc.take_from_sender<OperatorCap>();
        let gross = PRICE * 200;
        let take = r.claim_operator_proceeds(&cap, sc.ctx());
        assert!(take.value() == gross - (gross * FEE_BPS / 10_000), 1);
        assert!(r.escrow_value() == 0, 2);             // nothing stranded
        destroy(take);
        sc.return_to_sender(cap);
        ts::return_shared(r);
    };
    sc.end();
}

/// FINDING 7 — cancellation is for a raffle that has not found its audience, not a free option
/// the organiser holds over a sold-out one after reading the entrant list.
#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::ECannotCancelSoldOut)]
fun a_sold_out_raffle_cannot_be_cancelled() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);

    // Sold out: every ticket gone.
    buy(&mut sc, ALICE, CAP, T_OPEN + 1);
    buy(&mut sc, @0xB, CAP, T_OPEN + 2);

    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    assert!(r.sold() == TOTAL, 0);
    r.cancel(&cap);                                     // must abort
    sc.return_to_sender(cap);
    ts::return_shared(r);
    sc.end();
}

/// FINDING 7, the half `cancel` cannot cover — cancellation after sales have closed.
///
/// `cancel` is `public`, so a `&Clock` cannot be added to it without breaking every organiser
/// integration already calling it. `cancel_before_close` is the same operation with the check
/// that was missing.
#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::ESalesOver)]
fun cancelling_after_sales_close_is_refused() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 10, T_OPEN + 1);

    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let c = clock_at(&mut sc, T_CLOSE + 1);   // sales are over; nobody has called close yet
    r.cancel_before_close(&cap, &c);          // must abort
    destroy(c);
    sc.return_to_sender(cap);
    ts::return_shared(r);
    sc.end();
}

/// The same call while sales are genuinely still running is the legitimate path.
#[test]
fun cancelling_while_sales_run_is_allowed() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 10, T_OPEN + 1);

    sc.next_tx(ORG);
    {
        let mut r = sc.take_shared<Raffle<SUI>>();
        let cap = sc.take_from_sender<OperatorCap>();
        let c = clock_at(&mut sc, T_OPEN + 2);
        r.cancel_before_close(&cap, &c);
        assert!(r.state() == R::state_refunding(), 0);
        destroy(c);
        sc.return_to_sender(cap);
        ts::return_shared(r);
    };
    sc.end();
}
