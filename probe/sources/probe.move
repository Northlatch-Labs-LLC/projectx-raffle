// SPDX-License-Identifier: BUSL-1.1
// Copyright (c) 2026 Northlatch Labs LLC
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/// Measures the real ceiling on a `vector<u128>` held inside a shared object.
module size_probe::probe;

public struct Probe has key {
    id: UID,
    /// Stands in for weight_index's Fenwick tree: one u128 per entrant slot.
    tree: vector<u128>,
}

fun init(ctx: &mut TxContext) {
    transfer::share_object(Probe { id: object::new(ctx), tree: vector[] });
}

/// Append `n` entries. Called repeatedly until the transaction is rejected for object size.
public fun grow(p: &mut Probe, n: u64) {
    let mut i = 0;
    while (i < n) {
        p.tree.push_back(1);
        i = i + 1;
    }
}

public fun len(p: &Probe): u64 { p.tree.length() }
