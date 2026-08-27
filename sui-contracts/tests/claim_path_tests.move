// SPDX-License-Identifier: BUSL-1.1
// Copyright (c) 2026 Northlatch Labs LLC
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/// Tests for the survivors of the August 2026 mutation run.
///
/// The harness deleted each of these guards in turn and the suite stayed green — so the guards
/// existed in the source but nothing proved them. Each test here is the proof that was missing:
/// re-run the harness and the corresponding mutation must flip from SURVIVED to killed.
///
/// One survivor stays unprovable by design: the version gate inside `close` needs an
/// old-version `Raffle` object, and no test hook can construct one. It becomes testable the
/// first time an upgrade actually bumps VERSION.
#[test_only]
module projectx_raffle::claim_path_tests;

use projectx_raffle::raffle_v1::{Self as R, Platform, PlatformCap, Raffle, OperatorCap};
use std::string;
use std::unit_test::destroy;
use sui::clock::{Self, Clock};
use sui::coin::{Self, Coin};
use sui::random::{Self, Random};
use sui::sui::SUI;
use sui::test_scenario::{Self as ts, Scenario};

const PX: address = @0x9111;
/// A second, unrelated platform operator. Their cap must open none of ours.
const PX2: address = @0x9222;
const ORG: address = @0x0126;
const ALICE: address = @0xA;
const BOB: address = @0xB;
/// An address the organiser controls, holding free entries only.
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

/// Sell enough, seal the list, and draw the winner — the state every claim test starts from.
fun sell_close_draw(sc: &mut Scenario) {
    arm_randomness(sc);
    buy(sc, ALICE, 200, T_OPEN + 1);
    close_at(sc, T_CLOSE + 1);
    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let rnd = sc.take_shared<Random>();
    let c = clock_at(sc, T_DRAW + 1);
    r.draw_for_testing(&cap, &rnd, &c, sc.ctx());
    destroy(c);
    ts::return_shared(rnd);
    sc.return_to_sender(cap);
    ts::return_shared(r);
}

// === The claim-path guards (the four critical survivors) ===

/// The platform fee is paid once. A second claim with the same, perfectly valid cap must abort —
/// this is the guard between ProjectX and paying itself out of entrant refund money.
#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::EAlreadyClaimed)]
fun the_platform_fee_cannot_be_claimed_twice() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    sell_close_draw(&mut sc);

    sc.next_tx(PX);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let p = sc.take_shared<Platform>();
    let cap = sc.take_from_sender<PlatformCap>();
    let fee = r.claim_platform_fee(&p, &cap, sc.ctx());
    destroy(fee);
    let again = r.claim_platform_fee(&p, &cap, sc.ctx());   // must abort
    destroy(again);
    sc.return_to_sender(cap);
    ts::return_shared(p);
    ts::return_shared(r);
    sc.end();
}

/// The organiser's proceeds are paid once, for the same reason on the other side of the split.
#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::EAlreadyClaimed)]
fun operator_proceeds_cannot_be_claimed_twice() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    sell_close_draw(&mut sc);

    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let take = r.claim_operator_proceeds(&cap, sc.ctx());
    destroy(take);
    let again = r.claim_operator_proceeds(&cap, sc.ctx());  // must abort
    destroy(again);
    sc.return_to_sender(cap);
    ts::return_shared(r);
    sc.end();
}

/// A cap-and-platform pair from a different deployment cannot claim this raffle's fee. The cap
/// matches its own platform, so the pair is internally honest — it is simply not *our* platform.
#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::EWrongPlatform)]
fun a_foreign_platform_cannot_claim_the_fee() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    sell_close_draw(&mut sc);

    // A second, unrelated platform, sharing nothing with the first but the module.
    sc.next_tx(PX2);
    R::init_for_testing(sc.ctx());

    sc.next_tx(PX2);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let foreign_p = sc.take_shared<Platform>();             // most recent shared: PX2's platform
    let foreign_cap = sc.take_from_sender<PlatformCap>();
    let fee = r.claim_platform_fee(&foreign_p, &foreign_cap, sc.ctx());   // must abort
    destroy(fee);
    sc.return_to_sender(foreign_cap);
    ts::return_shared(foreign_p);
    ts::return_shared(r);
    sc.end();
}

/// The fee exists only after the draw. Sealed-but-undrawn escrow still belongs entirely to the
/// entrants' outcome and none of it is claimable.
#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::ENotDrawn)]
fun the_platform_fee_waits_for_the_draw() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 200, T_OPEN + 1);
    close_at(&mut sc, T_CLOSE + 1);                         // CLOSED, not DRAWN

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

// === The remaining survivors ===

/// An entrant who paid nothing refunds nothing. Free entries carry draw weight, never money.
#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::ENothingToRefund)]
fun a_free_only_entrant_refunds_nothing() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 10, T_OPEN + 1);                    // under the minimum of 100
    grant_free(&mut sc, SOCK, 5, T_OPEN + 2);
    close_at(&mut sc, T_CLOSE + 1);                         // REFUNDING

    sc.next_tx(SOCK);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let refund = r.claim_refund(sc.ctx());                  // must abort
    destroy(refund);
    ts::return_shared(r);
    sc.end();
}

/// Refunds exist only in REFUNDING. A buyer in a live raffle cannot pull their stake back out
/// of the escrow mid-sale.
#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::ENotRefunding)]
fun a_live_raffle_pays_no_refunds() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, 10, T_OPEN + 1);

    sc.next_tx(ALICE);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let refund = r.claim_refund(sc.ctx());                  // must abort: still OPEN
    destroy(refund);
    ts::return_shared(r);
    sc.end();
}

/// `cancel` refuses a sold-out raffle; `cancel_before_close` must refuse it identically, or the
/// clocked path is a hole in the same wall.
#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::ECannotCancelSoldOut)]
fun a_sold_out_raffle_cannot_be_cancelled_before_close_either() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);
    make_raffle(&mut sc);
    buy(&mut sc, ALICE, CAP, T_OPEN + 1);
    buy(&mut sc, BOB, CAP, T_OPEN + 2);                     // sold out

    sc.next_tx(ORG);
    let mut r = sc.take_shared<Raffle<SUI>>();
    let cap = sc.take_from_sender<OperatorCap>();
    let c = clock_at(&mut sc, T_OPEN + 3);                  // sales window still open
    r.cancel_before_close(&cap, &c);                        // must abort
    destroy(c);
    sc.return_to_sender(cap);
    ts::return_shared(r);
    sc.end();
}

/// The treasury round trip: a deposit is readable, a withdrawal returns exactly what was asked,
/// and the balance accounts for both. Kills the deposit, withdraw and sufficiency mutations at
/// once — the paths the harness reported as dead code.
#[test]
fun the_treasury_round_trip_accounts_for_every_mist() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);

    sc.next_tx(PX);
    let mut p = sc.take_shared<Platform>();
    let cap = sc.take_from_sender<PlatformCap>();
    assert!(p.platform_treasury() == 0, 0);
    p.deposit_to_treasury(&cap, money(&mut sc, 1_000));
    assert!(p.platform_treasury() == 1_000, 1);
    let out = p.withdraw_platform(&cap, 600, sc.ctx());
    assert!(out.value() == 600, 2);
    assert!(p.platform_treasury() == 400, 3);
    destroy(out);
    sc.return_to_sender(cap);
    ts::return_shared(p);
    sc.end();
}

/// A foreign platform's cap cannot withdraw our treasury. Created in the reverse order so the
/// most-recent shared `Platform` is ours and the sender's cap is theirs.
#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::EWrongPlatform)]
fun a_foreign_platform_cap_cannot_withdraw_the_treasury() {
    let mut sc = ts::begin(PX2);
    sc.next_tx(PX2);
    R::init_for_testing(sc.ctx());                          // the foreign platform, first
    open_platform(&mut sc);                                 // ours, second — most recent shared

    sc.next_tx(PX2);
    let mut ours = sc.take_shared<Platform>();
    let foreign_cap = sc.take_from_sender<PlatformCap>();
    let out = ours.withdraw_platform(&foreign_cap, 0, sc.ctx());   // must abort
    destroy(out);
    sc.return_to_sender(foreign_cap);
    ts::return_shared(ours);
    sc.end();
}

/// `migrate` moves an object forward, never in place: a current-version platform is refused, so
/// the call cannot be replayed as a no-op that still emits state changes.
#[test]
#[expected_failure(abort_code = projectx_raffle::raffle_v1::EWrongVersion)]
fun migrate_refuses_a_current_version_platform() {
    let mut sc = ts::begin(PX);
    open_platform(&mut sc);

    sc.next_tx(PX);
    let mut p = sc.take_shared<Platform>();
    let cap = sc.take_from_sender<PlatformCap>();
    p.migrate(&cap);                                        // must abort: already at VERSION
    sc.return_to_sender(cap);
    ts::return_shared(p);
    sc.end();
}
