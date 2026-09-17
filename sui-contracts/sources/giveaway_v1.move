// SPDX-License-Identifier: BUSL-1.1
// Copyright (c) 2026 Northlatch Labs LLC
// Built-by: @projectx.sui · Co-authored-by: Claude
/// A giveaway: one seat per address, a sealed list, one winner chosen uniformly by the chain.
///
/// This is the sibling of `raffle_v1`, and the difference between them is not cosmetic. A raffle
/// sells tickets: money changes hands, the organiser keeps it, ProjectX takes a fee, and the
/// whole thing is a regulated prize competition run by a licensed promoter. A giveaway sells
/// nothing. Nobody is ever paid, by anybody, for anything.
///
/// # The invariant this module exists to hold
///
/// **Every coin that enters `deposits` leaves to the address that placed it, and to no other
/// address, in every reachable state.** There is no fee on a deposit, no operator claim on a
/// deposit, no sweep, no forfeiture, no expiry. The organiser cannot reach it, ProjectX cannot
/// reach it, and the entrant does not need anyone's cooperation to get it back. Grep this file
/// for `deposits.split` — it appears once, in `withdraw_deposit`, and pays `ctx.sender()`.
///
/// That is the whole design. A deposit which is certain to come back is not consideration; it is
/// a returnable stake, closer to a refundable booking hold than to a ticket price. Whether any
/// particular jurisdiction agrees is a question for the organiser and their counsel, not for this
/// file — but if the answer is ever argued, this contract is the evidence, and the invariant
/// above is what it says. A contract that *could* keep the money would be no evidence at all.
///
/// # Two shapes, one module
///
/// **Sponsored** (`deposit_amount == 0`). The entrant signs `take_free_seat` and pays nothing —
/// not a deposit, and not gas either, because the organiser sponsors the transaction. With
/// zkLogin the entrant never sees a wallet, a seed phrase or an exchange: they sign in with
/// Google, a real Sui address is derived for them, and the organiser's sponsor pays for the
/// block space. The contract needs no special support for either of those; a zkLogin address is
/// an ordinary address and a sponsored transaction is an ordinary transaction. What the contract
/// must do is not require a coin, and that is what `take_free_seat` is for.
///
/// **Deposit** (`deposit_amount > 0`). The entrant locks a small, fixed, fully returnable amount
/// to take their seat and withdraws it once the list is sealed.
///
/// The second exists because of the cost of the first. An entry that costs an entrant nothing
/// costs an attacker nothing, and one seat per address is only a real limit if addresses are
/// scarce. They are not: addresses are free and unlimited. A returnable deposit does not make
/// them scarce either — it makes them *expensive to hold*, which is the same thing for the
/// duration that matters. Ten thousand seats at 0.1 SUI is a thousand SUI locked until the seal.
/// The honest entrant is out nothing; the sybil is out the use of their capital, which is the
/// only cost that scales.
///
/// # Why the deposit unlocks at the seal and not before
///
/// A withdrawal path open during entry would hand the sybil their capital straight back and leave
/// the deterrent as theatre. So the lock lasts exactly as long as it is doing work — from the
/// seat to the seal — and the seal is permissionless and time-based (`close`), so it cannot be
/// delayed by an organiser who would rather keep people's money locked. There is deliberately no
/// way to give up a seat and take the deposit early: the list must be append-only for sealing it
/// to mean anything, and the alternative is a hole in the slot table for one entrant's
/// convenience.
///
/// # What is inherited from `raffle_v1`, and why
///
/// Admission, the pause switch, and the identity of the platform. A giveaway may only be created
/// by an address already vetted to create raffles, and only while the platform is unpaused.
/// There is no second allowlist to keep in step with the first and no second admin object to
/// lose. Nothing else crosses: this module holds no treasury and charges no fee, so it never
/// needs the `PlatformCap` and can take the `Platform` immutably.
///
/// # The same three attacks
///
/// **Composition.** Both draw entry points are `entry` and deliberately not `public`, for exactly
/// the reason set out at the top of `raffle_v1`: a `public` function taking `&Random` can be
/// composed into a caller's own programmable transaction which aborts when the result is
/// unfavourable.
///
/// **Outcome-dependent aborts.** The draw moves no money. It records a winner and stops. The
/// prize and the deposits are separate claims afterwards.
///
/// **Entering a sealed draw.** Both seat functions require `OPEN`, and `close` is time-based and
/// permissionless.
module projectx_raffle::giveaway_v1;

use projectx_raffle::raffle_v1::{Self, Platform};
use std::string::String;
use sui::balance::{Self, Balance};
use sui::clock::Clock;
use sui::coin::{Self, Coin};
use sui::dynamic_field as df;
use sui::event;
use sui::random::{Self, Random};
use sui::table::{Self, Table};

const VERSION: u64 = 1;

/// Entry must still have time to run, or a giveaway can be born closed.
const MIN_ENTRY_WINDOW_MS: u64 = 60 * 1000;
/// `close` is permissionless but somebody still has to call it, so the draw cannot be
/// simultaneous with the seal.
const MIN_DRAW_GAP_MS: u64 = 60 * 1000;
/// A typo'd draw year would lock every deposit in `OPEN` until it arrived. Deposits only unlock
/// at the seal, so the seal has to be reachable.
const MAX_DRAW_HORIZON_MS: u64 = 365 * 24 * 60 * 60 * 1000;
const MIN_OPERATOR_WINDOW_MS: u64 = 60 * 1000;
/// After this, anyone may draw. An organiser who disappears delays a result; they cannot
/// withhold one, and they cannot strand a prize.
const MAX_OPERATOR_WINDOW_MS: u64 = 7 * 24 * 60 * 60 * 1000;
/// Bounds the seat tables, so the cost of a draw is bounded before anyone enters.
const MAX_SEATS_CEILING: u64 = 1_000_000;

const OPEN: u8 = 0;
const CLOSED: u8 = 1;
const DRAWN: u8 = 2;
/// Terminal, and reachable two ways: the organiser withdrew it while it was still open, or it
/// sealed with nobody in it. Deposits and prize both come back out of this state.
const CANCELLED: u8 = 3;

const EWrongVersion: u64 = 1;
const EPlatformPaused: u64 = 2;
const EWrongPlatform: u64 = 3;
const EWrongGiveaway: u64 = 4;
const ENotOpen: u64 = 5;
const ENotClosed: u64 = 6;
const ENotDrawn: u64 = 7;
const ENotCancelled: u64 = 8;
const EEntryNotOpenYet: u64 = 9;
const EEntryOver: u64 = 10;
const EEntryNotOver: u64 = 11;
const EDrawTooEarly: u64 = 12;
const EOperatorWindowOpen: u64 = 13;
const EOperatorWindowOutOfRange: u64 = 14;
const EBadSchedule: u64 = 15;
const EScheduleInPast: u64 = 16;
const EDrawHorizonExceeded: u64 = 17;
const EBadSeatCount: u64 = 18;
const EEmptyText: u64 = 19;
const EOrganiserNotAllowed: u64 = 20;
const EFull: u64 = 21;
const EAlreadySeated: u64 = 22;
/// `take_free_seat` on a giveaway that takes a deposit, or `take_seat` on one that does not.
/// Two entry points rather than one that sometimes ignores its coin argument.
const EWrongEntryKind: u64 = 23;
const EUnderpaid: u64 = 24;
const ENoSeats: u64 = 25;
const EAlreadyWithdrawn: u64 = 26;
const ENothingToWithdraw: u64 = 27;
const ENotTheWinner: u64 = 28;
const ENoPrizeEscrowed: u64 = 29;
const EStillLocked: u64 = 30;
const EPrizeAlreadyClaimed: u64 = 31;

// === Objects ===

/// The organiser's authority over exactly one giveaway.
public struct GiveawayCap has key, store { id: UID, giveaway: ID }

/// What one entrant holds. One per address, ever.
public struct Seat has store {
    slot: u64,
    /// In `T`'s minor units. Zero on a sponsored giveaway.
    deposit: u64,
    withdrawn: bool,
}

public struct Giveaway<phantom T> has key {
    id: UID,
    version: u64,
    platform: ID,
    operator: address,

    /// The legal entity running this promotion. Regulatory, not decorative — a giveaway still
    /// needs a promoter who can be identified in its own terms and conditions.
    organiser_legal_name: String,
    title: String,
    prize: String,

    /// Zero means sponsored. Otherwise the exact amount each seat locks — the same for everyone,
    /// because a giveaway where some entrants lock more than others is a raffle wearing a hat.
    deposit_amount: u64,
    max_seats: u64,

    opens_at_ms: u64,
    closes_at_ms: u64,
    draw_at_ms: u64,
    operator_window_ms: u64,

    state: u8,
    seats_taken: u64,

    /// Entrants' money, in full, at all times. See the invariant at the top of this file.
    deposits: Balance<T>,

    seat_of: Table<address, Seat>,
    /// Slot to address, so the draw can name a winner from an index. One seat per address makes
    /// every slot weigh exactly one, which is why there is no Fenwick tree here: selecting
    /// uniformly from `[0, seats_taken)` needs no prefix sums, and the tree `raffle_v1` needs for
    /// weighted tickets would be a data structure maintained to answer a question nobody asks.
    holder_of: Table<u64, address>,

    winner: Option<address>,
    winning_seat: Option<u64>,
}

/// Dynamic-field key for an escrowed prize, held as `Balance<P>`.
///
/// A dynamic field rather than a struct field because the prize is optional and its coin type is
/// independent of the deposit's. Most giveaways are for something physical — a console, a car,
/// a box of merch — which no contract can hold; those name it in `prize` and hand it over off
/// chain, exactly as `raffle_v1` does. When the prize *is* on chain, escrowing it converts "the
/// organiser says there is a prize" into "the prize is already in the contract, go and look",
/// which is the single biggest thing a giveaway bot in a chat server cannot offer.
public struct PrizePot has copy, drop, store {}

/// Marks an escrowed prize as taken. The pot itself is removed on claim; this survives it, so a
/// second claim is refused with the right error rather than a missing-field abort.
public struct PrizeClaimed has copy, drop, store {}

// === Events ===

public struct GiveawayCreated has copy, drop {
    giveaway: ID,
    operator: address,
    organiser_legal_name: String,
    deposit_amount: u64,
    max_seats: u64,
    opens_at_ms: u64,
    closes_at_ms: u64,
    draw_at_ms: u64,
}
public struct SeatTaken has copy, drop {
    giveaway: ID, entrant: address, slot: u64, deposit: u64, seats_after: u64,
}
public struct GiveawaySealed has copy, drop { giveaway: ID, seats: u64 }
public struct GiveawayCancelled has copy, drop { giveaway: ID, seats: u64, by_operator: bool }
public struct WinnerDrawn has copy, drop {
    giveaway: ID, winner: address, winning_seat: u64, seats_in_draw: u64,
}
public struct PrizeFunded has copy, drop { giveaway: ID, amount: u64 }
/// `kind`: 0 deposit returned, 1 prize claimed, 2 prize reclaimed by the organiser.
public struct Paid has copy, drop { giveaway: ID, who: address, amount: u64, kind: u8 }

// === Creating ===

/// Create a giveaway, with the schedule checked against the chain's clock.
///
/// `deposit_amount` is the switch between the two shapes: zero for sponsored, non-zero for a
/// returnable deposit. It is fixed at creation and there is no setter — an organiser who could
/// raise it after people had entered would be charging for a seat somebody already holds.
#[allow(lint(share_owned))]
public fun create_giveaway<T>(
    platform: &Platform,
    organiser_legal_name: String,
    title: String,
    prize: String,
    deposit_amount: u64,
    max_seats: u64,
    opens_at_ms: u64,
    closes_at_ms: u64,
    draw_at_ms: u64,
    operator_window_ms: u64,
    clock: &Clock,
    ctx: &mut TxContext,
): GiveawayCap {
    assert!(!raffle_v1::platform_paused(platform), EPlatformPaused);
    // The same vetted addresses, from the same allowlist. See the module header.
    assert!(raffle_v1::is_organiser_allowed(platform, ctx.sender()), EOrganiserNotAllowed);

    let now = clock.timestamp_ms();
    assert!(closes_at_ms >= now + MIN_ENTRY_WINDOW_MS, EScheduleInPast);
    assert!(opens_at_ms < closes_at_ms, EBadSchedule);
    assert!(draw_at_ms >= closes_at_ms + MIN_DRAW_GAP_MS, EBadSchedule);
    assert!(draw_at_ms <= closes_at_ms + MAX_DRAW_HORIZON_MS, EDrawHorizonExceeded);
    assert!(
        operator_window_ms >= MIN_OPERATOR_WINDOW_MS
            && operator_window_ms <= MAX_OPERATOR_WINDOW_MS,
        EOperatorWindowOutOfRange,
    );

    assert!(max_seats > 0 && max_seats <= MAX_SEATS_CEILING, EBadSeatCount);
    assert!(organiser_legal_name.length() > 0, EEmptyText);
    assert!(title.length() > 0, EEmptyText);
    assert!(prize.length() > 0, EEmptyText);

    let giveaway = Giveaway<T> {
        id: object::new(ctx),
        version: VERSION,
        platform: object::id(platform),
        operator: ctx.sender(),
        organiser_legal_name,
        title,
        prize,
        deposit_amount,
        max_seats,
        opens_at_ms,
        closes_at_ms,
        draw_at_ms,
        operator_window_ms,
        state: OPEN,
        seats_taken: 0,
        deposits: balance::zero(),
        seat_of: table::new(ctx),
        holder_of: table::new(ctx),
        winner: option::none(),
        winning_seat: option::none(),
    };
    let giveaway_id = giveaway.id.to_inner();

    event::emit(GiveawayCreated {
        giveaway: giveaway_id,
        operator: ctx.sender(),
        organiser_legal_name: giveaway.organiser_legal_name,
        deposit_amount,
        max_seats,
        opens_at_ms,
        closes_at_ms,
        draw_at_ms,
    });

    transfer::share_object(giveaway);
    GiveawayCap { id: object::new(ctx), giveaway: giveaway_id }
}

/// Escrow an on-chain prize. May be called more than once; the amounts add.
///
/// Only while `OPEN`, so that what an entrant sees when they decide to enter is what the winner
/// will be able to claim. Once sealed, the pot is fixed.
public fun fund_prize<T, P>(
    giveaway: &mut Giveaway<T>,
    cap: &GiveawayCap,
    prize: Coin<P>,
) {
    assert!(giveaway.version == VERSION, EWrongVersion);
    giveaway.assert_operator(cap);
    assert!(giveaway.state == OPEN, ENotOpen);

    let amount = prize.value();
    if (df::exists(&giveaway.id, PrizePot {})) {
        let pot: &mut Balance<P> = df::borrow_mut(&mut giveaway.id, PrizePot {});
        pot.join(prize.into_balance());
    } else {
        df::add(&mut giveaway.id, PrizePot {}, prize.into_balance());
    };
    event::emit(PrizeFunded { giveaway: giveaway.id.to_inner(), amount });
}

// === Taking a seat ===

/// Take a seat on a sponsored giveaway. Costs the entrant nothing at all: no deposit here, and
/// no gas either when the organiser sponsors the transaction.
public fun take_free_seat<T>(giveaway: &mut Giveaway<T>, clock: &Clock, ctx: &mut TxContext) {
    assert!(giveaway.deposit_amount == 0, EWrongEntryKind);
    giveaway.assert_entry_allowed(clock, ctx.sender());
    giveaway.seat(ctx.sender(), 0);
}

/// Take a seat by locking the deposit. Change from an over-payment is returned rather than kept —
/// the contract takes `deposit_amount` exactly, because taking more would make the returnable
/// amount and the locked amount two different numbers.
public fun take_seat<T>(
    giveaway: &mut Giveaway<T>,
    payment: Coin<T>,
    clock: &Clock,
    ctx: &mut TxContext,
): Coin<T> {
    assert!(giveaway.deposit_amount > 0, EWrongEntryKind);
    giveaway.assert_entry_allowed(clock, ctx.sender());

    let amount = giveaway.deposit_amount;
    let mut payment = payment;
    assert!(payment.value() >= amount, EUnderpaid);
    giveaway.deposits.join(payment.balance_mut().split(amount));

    giveaway.seat(ctx.sender(), amount);
    payment
}

fun assert_entry_allowed<T>(giveaway: &Giveaway<T>, clock: &Clock, who: address) {
    assert!(giveaway.version == VERSION, EWrongVersion);
    assert!(giveaway.state == OPEN, ENotOpen);
    assert!(clock.timestamp_ms() >= giveaway.opens_at_ms, EEntryNotOpenYet);
    assert!(clock.timestamp_ms() < giveaway.closes_at_ms, EEntryOver);
    assert!(giveaway.seats_taken < giveaway.max_seats, EFull);
    // One seat per address is the whole of the fairness promise on a giveaway. There is no
    // top-up path and no second seat, so this is a hard refusal rather than a cap to grow into.
    assert!(!giveaway.seat_of.contains(who), EAlreadySeated);
}

fun seat<T>(giveaway: &mut Giveaway<T>, who: address, deposit: u64) {
    let slot = giveaway.seats_taken;
    giveaway.seat_of.add(who, Seat { slot, deposit, withdrawn: false });
    giveaway.holder_of.add(slot, who);
    giveaway.seats_taken = slot + 1;

    event::emit(SeatTaken {
        giveaway: giveaway.id.to_inner(),
        entrant: who,
        slot,
        deposit,
        seats_after: giveaway.seats_taken,
    });
}

// === Sealing ===

/// Seal the seat list. Permissionless once entry is over — everything after this depends on the
/// list being fixed, and on the deposits being released, so it must not wait for the organiser.
///
/// A giveaway that nobody entered seals straight to `CANCELLED`: there is no winner to draw, and
/// leaving it in `CLOSED` would strand an escrowed prize in a state with no exit.
public fun close<T>(giveaway: &mut Giveaway<T>, clock: &Clock) {
    assert!(giveaway.version == VERSION, EWrongVersion);
    assert!(giveaway.state == OPEN, ENotOpen);
    assert!(
        clock.timestamp_ms() >= giveaway.closes_at_ms
            || giveaway.seats_taken == giveaway.max_seats,
        EEntryNotOver,
    );

    if (giveaway.seats_taken == 0) {
        giveaway.state = CANCELLED;
        event::emit(GiveawayCancelled {
            giveaway: giveaway.id.to_inner(), seats: 0, by_operator: false,
        });
    } else {
        giveaway.state = CLOSED;
        event::emit(GiveawaySealed {
            giveaway: giveaway.id.to_inner(), seats: giveaway.seats_taken,
        });
    }
}

/// Call off a giveaway. **Only while it is still open.**
///
/// That restriction is the point. An organiser who could cancel after the list sealed would be
/// able to read the entrant list, decide they did not care for it, and walk — and the entrants'
/// only recourse would be that they got their deposits back, which is no recourse at all. Once
/// the seal lands the giveaway runs: the operator's window expires and then anybody may draw it.
public fun cancel<T>(giveaway: &mut Giveaway<T>, cap: &GiveawayCap) {
    assert!(giveaway.version == VERSION, EWrongVersion);
    giveaway.assert_operator(cap);
    assert!(giveaway.state == OPEN, ENotOpen);
    giveaway.state = CANCELLED;
    event::emit(GiveawayCancelled {
        giveaway: giveaway.id.to_inner(), seats: giveaway.seats_taken, by_operator: true,
    });
}

// === Drawing ===

/// Not `public`. See the module header, and the longer note at the top of `raffle_v1`.
entry fun draw<T>(
    giveaway: &mut Giveaway<T>,
    cap: &GiveawayCap,
    r: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    giveaway.assert_operator(cap);
    assert!(clock.timestamp_ms() >= giveaway.draw_at_ms, EDrawTooEarly);
    giveaway.settle(r, ctx);
}

/// After the operator's exclusive window, anyone may draw.
entry fun draw_permissionless<T>(
    giveaway: &mut Giveaway<T>,
    r: &Random,
    clock: &Clock,
    ctx: &mut TxContext,
) {
    assert!(
        clock.timestamp_ms() >= giveaway.draw_at_ms + giveaway.operator_window_ms,
        EOperatorWindowOpen,
    );
    giveaway.settle(r, ctx);
}

/// Records a winner and **moves no money**. Both payouts are separate claims, so no path here
/// can fail depending on who won.
fun settle<T>(giveaway: &mut Giveaway<T>, r: &Random, ctx: &mut TxContext) {
    assert!(giveaway.version == VERSION, EWrongVersion);
    assert!(giveaway.state == CLOSED, ENotClosed);
    let seats = giveaway.seats_taken;
    assert!(seats > 0, ENoSeats);

    let mut generator = random::new_generator(r, ctx);
    // Inclusive range over the seats actually taken, from the framework's own helper rather than
    // a modulo — `% seats` would over-represent the low slots whenever `seats` does not divide
    // the generator's range, which is almost always.
    let slot = random::generate_u64_in_range(&mut generator, 0, seats - 1);
    let winner = *giveaway.holder_of.borrow(slot);

    giveaway.winner = option::some(winner);
    giveaway.winning_seat = option::some(slot);
    giveaway.state = DRAWN;

    event::emit(WinnerDrawn {
        giveaway: giveaway.id.to_inner(), winner, winning_seat: slot, seats_in_draw: seats,
    });
}

// === Getting the money back — pull, never push ===

/// Take back the deposit. Callable by the entrant, for their own deposit, in every state except
/// `OPEN`, and it cannot be withheld by anybody.
///
/// This is the only function in this module that takes anything out of `deposits`, and it pays
/// `ctx.sender()`. There is no argument by which it could pay anyone else.
public fun withdraw_deposit<T>(giveaway: &mut Giveaway<T>, ctx: &mut TxContext): Coin<T> {
    assert!(giveaway.version == VERSION, EWrongVersion);
    // The lock lasts from the seat to the seal, and not one state longer.
    assert!(giveaway.state != OPEN, EStillLocked);

    let who = ctx.sender();
    let seat = giveaway.seat_of.borrow_mut(who);
    assert!(!seat.withdrawn, EAlreadyWithdrawn);
    assert!(seat.deposit > 0, ENothingToWithdraw);

    let amount = seat.deposit;
    seat.withdrawn = true;
    event::emit(Paid { giveaway: giveaway.id.to_inner(), who, amount, kind: 0 });
    coin::from_balance(giveaway.deposits.split(amount), ctx)
}

/// The winner takes the escrowed prize. Only after the draw, only by the drawn address, once.
public fun claim_prize<T, P>(giveaway: &mut Giveaway<T>, ctx: &mut TxContext): Coin<P> {
    assert!(giveaway.version == VERSION, EWrongVersion);
    assert!(giveaway.state == DRAWN, ENotDrawn);
    assert!(!df::exists(&giveaway.id, PrizeClaimed {}), EPrizeAlreadyClaimed);
    assert!(df::exists(&giveaway.id, PrizePot {}), ENoPrizeEscrowed);
    assert!(giveaway.winner.contains(&ctx.sender()), ENotTheWinner);

    let pot: Balance<P> = df::remove(&mut giveaway.id, PrizePot {});
    df::add(&mut giveaway.id, PrizeClaimed {}, true);
    let amount = pot.value();
    event::emit(Paid { giveaway: giveaway.id.to_inner(), who: ctx.sender(), amount, kind: 1 });
    coin::from_balance(pot, ctx)
}

/// The organiser takes an escrowed prize back, only out of `CANCELLED`.
///
/// Reachable only from a giveaway that never sealed with anybody in it, or that the organiser
/// called off while it was still open. After the seal there is no route from a funded prize to
/// anywhere but the winner.
public fun reclaim_prize<T, P>(
    giveaway: &mut Giveaway<T>,
    cap: &GiveawayCap,
    ctx: &mut TxContext,
): Coin<P> {
    assert!(giveaway.version == VERSION, EWrongVersion);
    giveaway.assert_operator(cap);
    assert!(giveaway.state == CANCELLED, ENotCancelled);
    assert!(df::exists(&giveaway.id, PrizePot {}), ENoPrizeEscrowed);

    let pot: Balance<P> = df::remove(&mut giveaway.id, PrizePot {});
    let amount = pot.value();
    event::emit(Paid { giveaway: giveaway.id.to_inner(), who: ctx.sender(), amount, kind: 2 });
    coin::from_balance(pot, ctx)
}

fun assert_operator<T>(giveaway: &Giveaway<T>, cap: &GiveawayCap) {
    assert!(cap.giveaway == giveaway.id.to_inner(), EWrongGiveaway);
}

/// Confirms this giveaway belongs to the platform the caller is holding. Not needed by any
/// function here — nothing in this module spends platform money — but a reader resolving a
/// giveaway from a platform should be able to check the link rather than trust it.
public fun belongs_to<T>(giveaway: &Giveaway<T>, platform: &Platform): bool {
    giveaway.platform == object::id(platform)
}

public fun assert_belongs_to<T>(giveaway: &Giveaway<T>, platform: &Platform) {
    assert!(giveaway.belongs_to(platform), EWrongPlatform);
}

// === Reads ===

public fun state<T>(g: &Giveaway<T>): u8 { g.state }
public fun seats_taken<T>(g: &Giveaway<T>): u64 { g.seats_taken }
public fun max_seats<T>(g: &Giveaway<T>): u64 { g.max_seats }
public fun deposit_amount<T>(g: &Giveaway<T>): u64 { g.deposit_amount }
/// True when an entry costs the entrant nothing — the shape the organiser sponsors.
public fun is_sponsored<T>(g: &Giveaway<T>): bool { g.deposit_amount == 0 }
public fun deposits_held<T>(g: &Giveaway<T>): u64 { g.deposits.value() }
public fun opens_at_ms<T>(g: &Giveaway<T>): u64 { g.opens_at_ms }
public fun closes_at_ms<T>(g: &Giveaway<T>): u64 { g.closes_at_ms }
public fun draw_at_ms<T>(g: &Giveaway<T>): u64 { g.draw_at_ms }
public fun operator_window_ms<T>(g: &Giveaway<T>): u64 { g.operator_window_ms }
public fun operator<T>(g: &Giveaway<T>): address { g.operator }
public fun organiser_legal_name<T>(g: &Giveaway<T>): String { g.organiser_legal_name }
public fun title<T>(g: &Giveaway<T>): String { g.title }
public fun prize<T>(g: &Giveaway<T>): String { g.prize }
public fun winner<T>(g: &Giveaway<T>): Option<address> { g.winner }
public fun winning_seat<T>(g: &Giveaway<T>): Option<u64> { g.winning_seat }
public fun platform_of<T>(g: &Giveaway<T>): ID { g.platform }
public fun giveaway_of(cap: &GiveawayCap): ID { cap.giveaway }

public fun has_seat<T>(g: &Giveaway<T>, who: address): bool { g.seat_of.contains(who) }
public fun holder_of_seat<T>(g: &Giveaway<T>, slot: u64): address { *g.holder_of.borrow(slot) }
public fun deposit_of<T>(g: &Giveaway<T>, who: address): u64 {
    if (g.seat_of.contains(who)) g.seat_of.borrow(who).deposit else 0
}
public fun has_withdrawn<T>(g: &Giveaway<T>, who: address): bool {
    g.seat_of.contains(who) && g.seat_of.borrow(who).withdrawn
}

/// The escrowed prize, in `P`'s minor units. Zero when the prize is off chain, which is the
/// common case and is not a defect — read `prize()` for what it is.
public fun prize_pot<T, P>(g: &Giveaway<T>): u64 {
    if (df::exists(&g.id, PrizePot {})) {
        let pot: &Balance<P> = df::borrow(&g.id, PrizePot {});
        pot.value()
    } else 0
}
public fun prize_claimed<T>(g: &Giveaway<T>): bool { df::exists(&g.id, PrizeClaimed {}) }

public fun state_open(): u8 { OPEN }
public fun state_closed(): u8 { CLOSED }
public fun state_drawn(): u8 { DRAWN }
public fun state_cancelled(): u8 { CANCELLED }

// === Test-only ===

#[test_only]
public fun draw_for_testing<T>(
    g: &mut Giveaway<T>, cap: &GiveawayCap, r: &Random, c: &Clock, ctx: &mut TxContext,
) {
    draw(g, cap, r, c, ctx)
}

#[test_only]
public fun draw_permissionless_for_testing<T>(
    g: &mut Giveaway<T>, r: &Random, c: &Clock, ctx: &mut TxContext,
) {
    draw_permissionless(g, r, c, ctx)
}

#[test_only]
public fun set_version_for_testing<T>(g: &mut Giveaway<T>, v: u64) { g.version = v; }
