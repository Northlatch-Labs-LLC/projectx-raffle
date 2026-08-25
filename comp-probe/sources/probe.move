// SPDX-License-Identifier: BUSL-1.1
// Copyright (c) 2026 Northlatch Labs LLC
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
module comp_probe::probe;

use sui::random::{Self, Random};

public struct Roll has key, store { id: UID, value: u64 }

// Same shape as raffle_v1::draw — entry, not public, consumes &Random.
entry fun roll(r: &Random, ctx: &mut TxContext) {
    let mut g = random::new_generator(r, ctx);
    let value = random::generate_u64_in_range(&mut g, 0, 99);
    transfer::public_transfer(Roll { id: object::new(ctx), value }, ctx.sender());
}

// The attacker's second command. If a programmable transaction may place this after a
// randomness-consuming call, the whole transaction reverts on an unfavourable roll and can be
// retried for the price of gas.
public fun always_abort() {
    abort 42
}
