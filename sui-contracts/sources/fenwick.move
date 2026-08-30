// SPDX-License-Identifier: BUSL-1.1
// Copyright (c) 2026 Northlatch Labs LLC
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/// A Fenwick tree over entrant weights, stored in dynamic fields.
///
/// # Why not a vector
///
/// `V1.1.1`'s `weight_index` holds its tree in a `vector<u128>` inside the shared object. That is
/// faster and cheaper, and it caps the raffle at roughly 16,000 entrants: Sui bounds an object at
/// 256,000 bytes (measured, mainnet v130 and testnet v132) and a `u128` costs 16 of them
/// (measured — 4,000 entries read back as 64,034 BCS bytes).
///
/// Sixteen thousand is not enough. A 59,900-ticket competition at three or four tickets a head is
/// 15,000–20,000 entrants, so a raffle that size would sit exactly on the cap — and the failure
/// mode is the worst one available: entrant 16,001 simply cannot enter, mid-sale, with no
/// recovery that is not a new raffle. A `Table` has no such ceiling.
///
/// The cost is `O(log n)` dynamic-field reads instead of vector indexing: about 15 at 32,768
/// entrants, against a measured per-transaction limit of 1,000 field accesses. Two orders of
/// magnitude of headroom.
///
/// # Why u128
///
/// Weights are ticket counts, which are `u64`. Their sum across entrants would overflow `u64`,
/// and an overflow here is not a wrong number — it is a draw that selects the wrong winner while
/// looking entirely healthy. The tree stores `u128` and the arithmetic never narrows.
///
/// # Sparseness
///
/// Nodes that were never written do not exist, and read as zero. That is correct for a Fenwick
/// tree — an absent node covers a range whose weights are all zero — and it means an entrant pays
/// storage only for the nodes their own entry touches.
module projectx_raffle::fenwick;

use sui::table::{Self, Table};

const EIndexOutOfBounds: u64 = 1;
const ETargetOutOfRange: u64 = 2;

public struct Fenwick has store {
    /// One-based positions to partial sums. Sparse: a missing position is zero.
    nodes: Table<u64, u128>,
    size: u64,
    total: u128,
}

public(package) fun new(ctx: &mut TxContext): Fenwick {
    Fenwick { nodes: table::new(ctx), size: 0, total: 0 }
}

/// Append a slot with zero weight, returning its index.
///
/// The new node is NOT zero, and assuming it was is a bug that hides until the tree is large.
/// Node `p` in a Fenwick tree holds the sum of the `lowbit(p)` slots ending at `p`, and by the
/// time a raffle's tenth entrant arrives, the nine before them already carry weight. So the node
/// is seeded with the sum of the range it covers.
///
/// Caught by `the_tree_stays_correct_across_many_slots`: with three entrants every node happens
/// to span one slot and the omission is invisible; at 64 it selects the wrong winner.
public(package) fun push_slot(f: &mut Fenwick): u64 {
    let slot = f.size;
    let position = f.size + 1; // one-based position of the new node
    f.size = f.size + 1;

    let span = lowest_set_bit(position);
    let inside = prefix_sum(f, position - 1) - prefix_sum(f, position - span);
    if (inside > 0) {
        f.nodes.add(position, inside);
    };
    slot
}

fun node_at(f: &Fenwick, position: u64): u128 {
    if (f.nodes.contains(position)) *f.nodes.borrow(position) else 0
}

/// Add `delta` to one slot's weight. O(log n).
public(package) fun add(f: &mut Fenwick, slot: u64, delta: u128) {
    assert!(slot < f.size, EIndexOutOfBounds);
    if (delta == 0) return;

    let mut i = slot + 1; // to one-based
    while (i <= f.size) {
        let current = node_at(f, i);
        if (f.nodes.contains(i)) {
            *f.nodes.borrow_mut(i) = current + delta;
        } else {
            f.nodes.add(i, delta);
        };
        i = i + lowest_set_bit(i);
    };
    f.total = f.total + delta;
}

/// Given `target` in `[0, total)`, the slot whose cumulative range contains it. O(log n).
///
/// This is the draw. `target` is the random number reduced into range; the slot returned is the
/// winner, and the mapping is deterministic — anyone holding the same tree and the same target
/// computes the same answer, which is the whole basis of the verification claim.
public(package) fun find(f: &Fenwick, target: u128): u64 {
    assert!(f.total > 0, ETargetOutOfRange);
    assert!(target < f.total, ETargetOutOfRange);

    let mut position = 0u64;
    let mut remaining = target;
    let mut step = highest_power_of_two_at_most(f.size);

    while (step > 0) {
        let next = position + step;
        if (next <= f.size) {
            let weight = node_at(f, next);
            if (weight <= remaining) {
                position = next;
                remaining = remaining - weight;
            };
        };
        step = step / 2;
    };
    // `position` is the count of slots fully consumed, which is the zero-based index of the
    // slot the target falls inside.
    position
}

public(package) fun total(f: &Fenwick): u128 { f.total }

public(package) fun size(f: &Fenwick): u64 { f.size }

/// Weight of a single slot, by difference of prefix sums. O(log n). Used by tests and readers,
/// never by the draw.
public(package) fun weight_at(f: &Fenwick, slot: u64): u128 {
    assert!(slot < f.size, EIndexOutOfBounds);
    prefix_sum(f, slot + 1) - prefix_sum(f, slot)
}

/// Sum of the first `count` slots. O(log n).
public(package) fun prefix_sum(f: &Fenwick, count: u64): u128 {
    assert!(count <= f.size, EIndexOutOfBounds);
    let mut i = count;
    let mut sum = 0u128;
    while (i > 0) {
        sum = sum + node_at(f, i);
        i = i - lowest_set_bit(i);
    };
    sum
}

/// A tree is only destroyable once empty, which `Table` enforces for us. Kept so a raffle object
/// can be torn down in tests without leaking a dynamic field collection.
public(package) fun destroy_empty(f: Fenwick) {
    let Fenwick { nodes, size: _, total: _ } = f;
    nodes.drop();
}

// === Bit helpers =========================================================================

/// Isolates the lowest set bit — `i & (-i)` in two's complement, written without negation
/// because Move has no signed integers.
fun lowest_set_bit(i: u64): u64 {
    i & ((i ^ (i - 1)) + 1) / 2
}

fun highest_power_of_two_at_most(n: u64): u64 {
    if (n == 0) return 0;
    let mut p = 1u64;
    while (p * 2 <= n) { p = p * 2; };
    p
}

// === Test support ========================================================================

#[test_only]
public fun new_for_testing(ctx: &mut TxContext): Fenwick { new(ctx) }
#[test_only]
public fun push_slot_for_testing(f: &mut Fenwick): u64 { push_slot(f) }
#[test_only]
public fun add_for_testing(f: &mut Fenwick, slot: u64, delta: u128) { add(f, slot, delta) }
#[test_only]
public fun find_for_testing(f: &Fenwick, target: u128): u64 { find(f, target) }
#[test_only]
public fun total_for_testing(f: &Fenwick): u128 { total(f) }
#[test_only]
public fun weight_at_for_testing(f: &Fenwick, slot: u64): u128 { weight_at(f, slot) }
#[test_only]
public fun prefix_sum_for_testing(f: &Fenwick, count: u64): u128 { prefix_sum(f, count) }
#[test_only]
public fun destroy_for_testing(f: Fenwick) {
    let Fenwick { nodes, size: _, total: _ } = f;
    nodes.drop();
}
