// SPDX-License-Identifier: BUSL-1.1
// Copyright (c) 2026 Northlatch Labs LLC
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/// The fenwick tree beyond hand-worked sizes.
///
/// The unit suite proves the tree at dozens of slots with hand-worked numbers; a mainnet raffle
/// sells tens of thousands. The unit-test runner interprets bytecode under a fixed per-test
/// budget, and 500 slots is the measured ceiling (1,000 already times out) — so this layer
/// proves *structure*: an LCG-driven invariant sweep at 500 slots with zero-weight gaps, and
/// the 512 power-of-two boundary, which is where Fenwick trees fail structurally when they
/// fail at all. Full production scale (60,000 slots, real gas) runs in the localnet
/// integration suite, where execution is compiled rather than interpreted.
#[test_only]
module projectx_raffle::fenwick_stress_tests;

use projectx_raffle::fenwick;
use sui::test_scenario as ts;

/// Measured ceiling for the interpreted unit-test runner — see the module doc.
const SLOTS: u64 = 500;
const TWO_POW_64: u128 = 18_446_744_073_709_551_616;

fun next(s: u64): u64 {
    ((((s as u128) * 6364136223846793005 + 1442695040888963407) % TWO_POW_64) as u64)
}

#[test]
fun the_tree_holds_under_an_adversarial_sweep() {
    let mut sc = ts::begin(@0xA);
    let mut f = fenwick::new_for_testing(sc.ctx());

    // Build: weights 0..=9 from the LCG — roughly one slot in ten is zero-weight, the shape a
    // raffle with refunded and revoked entrants actually has.
    let mut expected_total = 0u128;
    let mut s = 7u64;
    let mut i = 0u64;
    while (i < SLOTS) {
        let slot = fenwick::push_slot_for_testing(&mut f);
        assert!(slot == i, 0);
        s = next(s);
        let w = ((s % 10) as u128);
        if (w > 0) {
            fenwick::add_for_testing(&mut f, slot, w);
            expected_total = expected_total + w;
        };
        i = i + 1;
    };

    // The running total survived every addition exactly.
    assert!(fenwick::total_for_testing(&f) == expected_total, 1);
    assert!(fenwick::prefix_sum_for_testing(&f, SLOTS) == expected_total, 2);

    // The draw invariant at sampled targets across the whole range, including both edges.
    // For each target: `prefix_sum(found) <= target < prefix_sum(found + 1)` — the exact
    // statement "this target belongs to this slot" the verifiable-draw claim rests on — and
    // the found slot must carry weight, because a target can never land in an empty range.
    let mut k = 0u64;
    while (k < 200) {
        let target = if (k == 0) { 0 }
            else if (k == 1) { expected_total - 1 }
            else {
                s = next(s);
                ((s as u128) % expected_total)
            };
        let found = fenwick::find_for_testing(&f, target);
        assert!(found < SLOTS, 3);
        let before = fenwick::prefix_sum_for_testing(&f, found);
        let after = fenwick::prefix_sum_for_testing(&f, found + 1);
        assert!(before <= target && target < after, 4);
        assert!(fenwick::weight_at_for_testing(&f, found) > 0, 5);
        k = k + 1;
    };

    // Late mutation: add weight to a low slot and the far edge, and the invariant holds
    // around both.
    fenwick::add_for_testing(&mut f, 3, 1_000_000);
    fenwick::add_for_testing(&mut f, SLOTS - 1, 1_000_000);
    let grown = expected_total + 2_000_000;
    assert!(fenwick::total_for_testing(&f) == grown, 6);
    let hit_high = fenwick::find_for_testing(&f, grown - 1);
    assert!(hit_high == SLOTS - 1, 7);

    fenwick::destroy_for_testing(f);
    sc.end();
}

#[test]
/// Node 512 spans the whole first 512 slots — the structural boundary where a wrong
/// `push_slot` seeding or `find` descent shows up. Uniform weight makes target == slot, so
/// every position around the boundary is checkable by identity.
fun the_tree_survives_the_power_of_two_boundary() {
    let mut sc = ts::begin(@0xA);
    let mut f = fenwick::new_for_testing(sc.ctx());
    let mut i = 0u64;
    while (i < 513) {
        let slot = fenwick::push_slot_for_testing(&mut f);
        fenwick::add_for_testing(&mut f, slot, 1);
        i = i + 1;
    };

    assert!(fenwick::total_for_testing(&f) == 513, 0);
    assert!(fenwick::prefix_sum_for_testing(&f, 512) == 512, 1);
    assert!(fenwick::find_for_testing(&f, 510) == 510, 2);
    assert!(fenwick::find_for_testing(&f, 511) == 511, 3);   // last slot inside node 512's span
    assert!(fenwick::find_for_testing(&f, 512) == 512, 4);   // first slot beyond it

    fenwick::destroy_for_testing(f);
    sc.end();
}
