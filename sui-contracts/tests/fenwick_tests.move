// SPDX-License-Identifier: BUSL-1.1
// Copyright (c) 2026 Northlatch Labs LLC
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/// The tree the draw rests on.
///
/// A Fenwick tree that is subtly wrong does not crash — it returns a plausible slot, and the
/// raffle picks the wrong winner while every other number on the page looks right. So these
/// tests check `find` against ranges worked out by hand, not against whatever the implementation
/// happens to produce.
#[test_only]
module projectx_raffle::fenwick_tests;

use projectx_raffle::fenwick;
use sui::test_scenario as ts;

const ALICE: address = @0xA;

#[test]
fun an_empty_tree_has_no_weight() {
    let mut sc = ts::begin(ALICE);
    let f = fenwick::new_for_testing(sc.ctx());
    assert!(f.total_for_testing() == 0);
    f.destroy_for_testing();
    sc.end();
}

#[test]
fun weights_land_where_they_are_put() {
    let mut sc = ts::begin(ALICE);
    let mut f = fenwick::new_for_testing(sc.ctx());
    let a = f.push_slot_for_testing();
    let b = f.push_slot_for_testing();
    let c = f.push_slot_for_testing();

    f.add_for_testing(a, 5);
    f.add_for_testing(b, 10);
    f.add_for_testing(c, 1);

    assert!(f.weight_at_for_testing(a) == 5);
    assert!(f.weight_at_for_testing(b) == 10);
    assert!(f.weight_at_for_testing(c) == 1);
    assert!(f.total_for_testing() == 16);

    f.destroy_for_testing();
    sc.end();
}

#[test]
fun adding_to_the_same_slot_accumulates() {
    // An entrant who buys twice must end up with one slot holding both purchases, not two
    // slots — otherwise the per-entrant cap means nothing.
    let mut sc = ts::begin(ALICE);
    let mut f = fenwick::new_for_testing(sc.ctx());
    let a = f.push_slot_for_testing();
    f.add_for_testing(a, 7);
    f.add_for_testing(a, 3);
    assert!(f.weight_at_for_testing(a) == 10);
    assert!(f.total_for_testing() == 10);
    f.destroy_for_testing();
    sc.end();
}

#[test]
fun find_maps_every_target_to_the_hand_computed_slot() {
    // Three entrants: 5, 10, 1 tickets. The ranges are therefore
    //   slot 0 -> [0, 5)    slot 1 -> [5, 15)    slot 2 -> [15, 16)
    // Every boundary is checked, because an off-by-one here is a wrong winner, not a crash.
    let mut sc = ts::begin(ALICE);
    let mut f = fenwick::new_for_testing(sc.ctx());
    let a = f.push_slot_for_testing();
    let b = f.push_slot_for_testing();
    let c = f.push_slot_for_testing();
    f.add_for_testing(a, 5);
    f.add_for_testing(b, 10);
    f.add_for_testing(c, 1);

    let mut t = 0u128;
    while (t < 5) { assert!(f.find_for_testing(t) == a); t = t + 1; };
    while (t < 15) { assert!(f.find_for_testing(t) == b); t = t + 1; };
    while (t < 16) { assert!(f.find_for_testing(t) == c); t = t + 1; };

    f.destroy_for_testing();
    sc.end();
}

#[test]
fun a_zero_weight_slot_can_never_be_drawn() {
    // Someone who was allocated a slot but holds no tickets — a free-entry record created before
    // the entry is confirmed, say — must be unreachable by the draw.
    let mut sc = ts::begin(ALICE);
    let mut f = fenwick::new_for_testing(sc.ctx());
    let a = f.push_slot_for_testing();
    let _empty = f.push_slot_for_testing();
    let c = f.push_slot_for_testing();
    f.add_for_testing(a, 3);
    f.add_for_testing(c, 2);

    let mut t = 0u128;
    let mut seen_a = false;
    let mut seen_c = false;
    while (t < 5) {
        let s = f.find_for_testing(t);
        assert!(s != _empty);
        if (s == a) seen_a = true;
        if (s == c) seen_c = true;
        t = t + 1;
    };
    assert!(seen_a && seen_c);

    f.destroy_for_testing();
    sc.end();
}

#[test]
fun the_tree_stays_correct_across_many_slots() {
    // 64 entrants with increasing weights, checked by walking every boundary. Exercises the
    // binary lifting across several powers of two, which is where an incorrect step size hides.
    let mut sc = ts::begin(ALICE);
    let mut f = fenwick::new_for_testing(sc.ctx());

    let mut i = 0u64;
    while (i < 64) {
        let s = f.push_slot_for_testing();
        f.add_for_testing(s, ((i + 1) as u128));
        i = i + 1;
    };
    // 1 + 2 + … + 64
    assert!(f.total_for_testing() == 2080);

    // Boundary of every slot: the first target of slot k, and the last.
    let mut slot = 0u64;
    let mut cumulative = 0u128;
    while (slot < 64) {
        let w = ((slot + 1) as u128);
        assert!(f.find_for_testing(cumulative) == slot);
        assert!(f.find_for_testing(cumulative + w - 1) == slot);
        cumulative = cumulative + w;
        slot = slot + 1;
    };

    f.destroy_for_testing();
    sc.end();
}

#[test]
fun sums_beyond_u64_do_not_narrow() {
    // Two entrants whose ticket counts each fit a u64 but whose sum does not. If the arithmetic
    // narrowed, the total would wrap and the draw would sample a range that does not exist.
    let mut sc = ts::begin(ALICE);
    let mut f = fenwick::new_for_testing(sc.ctx());
    let a = f.push_slot_for_testing();
    let b = f.push_slot_for_testing();

    let huge = 18_000_000_000_000_000_000u128; // just under u64::MAX
    f.add_for_testing(a, huge);
    f.add_for_testing(b, huge);

    assert!(f.total_for_testing() == huge * 2);
    assert!(f.find_for_testing(huge - 1) == a);
    assert!(f.find_for_testing(huge) == b);

    f.destroy_for_testing();
    sc.end();
}

#[test]
fun find_is_exact_when_the_entrant_count_is_not_a_power_of_two() {
    // Every other test here builds a tree of 1, 2, 3 or 64 slots, and that choice hides an entire
    // class of defect. The descent begins at the highest power of two no greater than the size and
    // halves from there; when the size is itself a power of two those steps land squarely inside
    // the tree and the walk never comes near the end of it. Real entrant counts almost never
    // oblige.
    //
    // The property being guarded is the coupling between sparseness and the descent. A node nobody
    // has written does not exist and reads as zero, and a zero-weight node always satisfies the
    // descent's "does this node fit inside what remains" question — so the walk will consume any
    // position it is allowed to look at, including positions beyond the last entrant. The end
    // bound is the only thing that stops it. Admit one position too many and `find` returns a slot
    // number no entrant occupies; the draw then aborts reading that slot's owner instead of naming
    // a winner, and it does so only for entrant counts that are not powers of two — which is to
    // say, for almost every raffle, while every size-3 and size-64 check still passes.
    //
    // Ranges are accumulated here rather than read back out of the tree, so the tree is never
    // asked to confirm its own arithmetic.
    let mut sc = ts::begin(ALICE);

    let mut size = 4u64;
    while (size <= 12) {
        let mut f = fenwick::new_for_testing(sc.ctx());

        let mut i = 0u64;
        while (i < size) {
            let s = f.push_slot_for_testing();
            f.add_for_testing(s, ((1 + (i % 4)) as u128));
            i = i + 1;
        };

        let mut slot = 0u64;
        let mut cumulative = 0u128;
        while (slot < size) {
            let w = ((1 + (slot % 4)) as u128);
            assert!(f.find_for_testing(cumulative) == slot);
            assert!(f.find_for_testing(cumulative + w - 1) == slot);
            cumulative = cumulative + w;
            slot = slot + 1;
        };
        assert!(f.total_for_testing() == cumulative);

        f.destroy_for_testing();
        size = size + 1;
    };

    sc.end();
}

#[test]
#[expected_failure(abort_code = fenwick::EIndexOutOfBounds)]
fun a_prefix_past_the_end_of_the_tree_aborts() {
    // Asking for a prefix longer than the tree has to fail loudly, because the alternative is not
    // a wrong answer that looks wrong. Positions past the end are absent, absent nodes read as
    // zero, and a walk over nothing but absent nodes sums to zero — so the caller is quietly told
    // the raffle holds no tickets at all. Every subsequent decision made on that figure is made on
    // a number that was never in the tree.
    let mut sc = ts::begin(ALICE);
    let mut f = fenwick::new_for_testing(sc.ctx());
    let a = f.push_slot_for_testing();
    f.add_for_testing(a, 9);
    f.prefix_sum_for_testing(2); // the tree holds one slot
    abort
}

#[test]
#[expected_failure(abort_code = fenwick::ETargetOutOfRange)]
fun drawing_from_an_empty_tree_aborts() {
    let mut sc = ts::begin(ALICE);
    let f = fenwick::new_for_testing(sc.ctx());
    f.find_for_testing(0);
    abort
}

#[test]
#[expected_failure(abort_code = fenwick::ETargetOutOfRange)]
fun a_target_at_or_past_total_aborts() {
    let mut sc = ts::begin(ALICE);
    let mut f = fenwick::new_for_testing(sc.ctx());
    let a = f.push_slot_for_testing();
    f.add_for_testing(a, 4);
    f.find_for_testing(4); // valid targets are 0..3
    abort
}

#[test]
#[expected_failure(abort_code = fenwick::EIndexOutOfBounds)]
fun adding_to_a_slot_that_does_not_exist_aborts() {
    let mut sc = ts::begin(ALICE);
    let mut f = fenwick::new_for_testing(sc.ctx());
    f.add_for_testing(0, 1);
    abort
}
