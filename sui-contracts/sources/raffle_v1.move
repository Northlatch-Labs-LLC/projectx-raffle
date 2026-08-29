// SPDX-License-Identifier: BUSL-1.1
// Copyright (c) 2026 Northlatch Labs LLC
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/// A prize competition: sell tickets, seal the entrant list, select one ticket, pay out.
///
/// The organiser holds the `OperatorCap`, the prize, the customer relationship and the licence.
/// This contract never holds a prize and never decides who is entitled to one. It escrows ticket
/// revenue, seals a list, selects an index, and lets each party claim what it is owed.
///
/// # Three attacks this is shaped against
///
/// **Composition.** A `public` function taking `&Random` can be called inside a caller's own
/// programmable transaction: *draw; if I did not win, abort.* The whole transaction reverts for
/// the price of gas and they retry until they win. Both draw entry points are therefore `entry`
/// and deliberately **not** `public`.
///
/// Two things about that were measured rather than assumed, and the first is wrong in the
/// obvious telling. The Move compiler does **not** reject a `public` function taking `&Random` —
/// it emits lint `W99006`, a warning, and builds. So the compiler is not the guard.
///
/// The guard is a runtime rule, verified on testnet by attempting the attack. A programmable
/// transaction whose only command consumes `Random` executes normally; add any further command
/// and the transaction is refused at input validation, before execution, with:
///
///     Commands following a command with Random can only be TransferObjects or MergeCoins
///
/// So the composed *draw; if I lost, abort* transaction cannot be submitted at all. The attacker
/// does not get a reverted transaction to retry — they get a rejected one. Probe package
/// `0x1b89b30c…` on testnet; see `V1.2.0/raffle/comp-probe`.
///
/// This is also why the draw returns nothing: only `TransferObjects` and `MergeCoins` may follow
/// it, so a returned value with nowhere to go would make the transaction unsubmittable.
///
/// **Outcome-dependent aborts.** If the draw paid anyone, a payout that could fail depending on
/// who won would reopen the same retry loop through the back door. So **the draw moves no money
/// at all.** It records a winner and stops. Every payment is a separate claim.
///
/// **Entering a sealed draw.** `buy_tickets` and `record_free_entry` both require `OPEN`, and
/// `close` is time-based and permissionless, so sealing does not wait for the organiser.
module projectx_raffle::raffle_v1;


use projectx_raffle::fenwick::{Self, Fenwick};
use std::string::String;
use sui::balance::{Self, Balance};
use sui::clock::Clock;
use sui::coin::{Self, Coin};
use sui::dynamic_field as df;
use sui::event;
use sui::random::{Self, Random};
use sui::sui::SUI;
use sui::table::{Self, Table};

/// Contact for this protocol is on chain, by signed message from this address.
const CREATOR: address = @0x5c9b938b22076a4c6269cfa6d0ac104b6b51acfe981a55f00521be7e5de47674;

const VERSION: u64 = 1;
const BPS_DENOMINATOR: u64 = 10_000;
/// A platform fee above this could not be described as "a small percentage" in good faith.
const MAX_FEE_BPS: u64 = 1_000; // 10%
/// One free entry is one ticket. Not configurable — the free route exists so its odds match a
/// paid entry's, and a route worth more or less than a ticket is not that route.
const TICKETS_PER_FREE_ENTRY: u64 = 1;

// === Schedule bounds (added in the v2 creation path) ===

/// The operator's exclusive draw window has a ceiling, and this is the fix that mattered most.
///
/// `draw_permissionless` waits for `draw_at_ms + operator_window_ms`. With no ceiling, an
/// organiser could set a window of a century and the permissionless draw would never arrive —
/// so a sealed raffle whose organiser walked away would hold its escrow forever, with no
/// `cancel` available after the seal. Large enough, the addition overflows and every attempt
/// aborts instead, which is the same lock by another route.
///
/// Seven days is generous for a human to run a draw and short enough that nobody's money is
/// stranded waiting for them.
const MAX_OPERATOR_WINDOW_MS: u64 = 7 * 24 * 60 * 60 * 1000;

/// And a floor, so the window is a real exclusive period rather than a formality. Zero would
/// mean the operator and the public may draw at the same instant.
const MIN_OPERATOR_WINDOW_MS: u64 = 60 * 1000;

/// Sales must still be running when the raffle is created, by at least this much. Creating one
/// that has already closed produces a raffle nobody can enter and only `cancel` can end.
const MIN_SALES_WINDOW_MS: u64 = 60 * 1000;

/// The seal and the draw must not be the same instant: `close` is permissionless and someone has
/// to be able to call it before the draw becomes valid.
const MIN_DRAW_GAP_MS: u64 = 60 * 1000;

/// And the draw has a ceiling of its own, measured from the close like the gap above it.
///
/// The mistake this refuses is a typo, not an attack: a year typed as 20260 rather than 2026
/// clears every ordering check here, sells tickets normally, and seals into a CLOSED raffle
/// whose only exits — both draw paths — wait on a clock nobody alive will see come round.
/// `cancel` needs OPEN and `claim_refund` needs REFUNDING, so the escrow is not slow to
/// return; it is unreachable, by entrants, organiser and platform alike.
///
/// Same value and same anchor as the web client's `MAX_DRAW_HORIZON_MS`, deliberately: the
/// client closes the surface organisers use, this closes the contract anyone can call.
const MAX_DRAW_HORIZON_MS: u64 = 365 * 24 * 60 * 60 * 1000;

// === States ===

const OPEN: u8 = 0;
const CLOSED: u8 = 1;
const DRAWN: u8 = 2;
const REFUNDING: u8 = 3;

// === Errors ===

const EWrongVersion: u64 = 1;
const EPlatformPaused: u64 = 2;
const EFeeTooHigh: u64 = 3;
const EWrongPlatform: u64 = 4;
const EWrongRaffle: u64 = 5;
const ENotOpen: u64 = 6;
const ENotClosed: u64 = 7;
const ENotDrawn: u64 = 8;
const ENotRefunding: u64 = 9;
const ESalesNotOver: u64 = 10;
const ESalesOver: u64 = 11;
const EDrawTooEarly: u64 = 12;
const EOperatorWindowOpen: u64 = 13;
const EZeroTickets: u64 = 14;
const ESoldOut: u64 = 15;
const EPerEntrantCap: u64 = 16;
const EUnderpaid: u64 = 17;
const ENoEntries: u64 = 18;
const EAlreadyClaimed: u64 = 19;
const ENothingToRefund: u64 = 20;
const EBadSchedule: u64 = 21;
const EBadTicketCounts: u64 = 22;
const EZeroPrice: u64 = 23;
const EEmptyText: u64 = 24;
/// `create_raffle` was replaced by `create_raffle_v2`, which validates the schedule against the
/// clock. The old one aborts rather than being removed, because a public function cannot be
/// removed from a published package without breaking upgrade compatibility.
const EDeprecated: u64 = 25;
const EScheduleInPast: u64 = 26;
const EOperatorWindowOutOfRange: u64 = 27;
/// The sender is not on the organiser allowlist.
const EOrganiserNotAllowed: u64 = 28;

/// Cancellation exists for a raffle that never found its audience. Once every ticket is gone the
/// entrants have a position they paid for, and the organiser — who can read the entrant list —
/// must not be able to take it back after seeing who is in it.
const ECannotCancelSoldOut: u64 = 29;

/// The draw is scheduled more than `MAX_DRAW_HORIZON_MS` past the close — far enough out that
/// it is not a late draw but a locked escrow.
const EDrawHorizonExceeded: u64 = 30;

// === Types ===

public struct RAFFLE_V1 has drop {}

/// One per deployment. Holds the fee ProjectX charges *new* raffles, and its own takings.
public struct Platform has key {
    id: UID,
    version: u64,
    fee_bps: u64,
    /// Blocks the creation of new raffles. Deliberately does **not** touch existing ones — see
    /// `assert_can_create`.
    paused: bool,
    treasury: Balance<SUI>,
    raffles_created: u64,
}

public struct PlatformCap has key, store { id: UID, platform: ID }

/// Dynamic-field key marking one address as permitted to create raffles.
///
/// A dynamic field rather than a `Table` on `Platform` because this arrived by upgrade, and a
/// compatible upgrade may not add a field to an existing struct. The live `Platform` object is
/// already shared and holds a treasury; migrating it to a new type to gain one field would mean
/// moving custody of real money for a bookkeeping convenience. Dynamic fields attach to the
/// existing `UID` and need no migration at all.
public struct Allowed has copy, drop, store { organiser: address }

/// Dynamic-field key marking one raffle as withdrawn from ProjectX's own listings.
///
/// The marker records the EXCEPTION, so absence means listed. A new competition therefore appears
/// without an admin action — the opposite default would mean an organiser's competition is
/// invisible until somebody remembers to approve it, and the first anyone would know is an
/// entrant asking why they cannot find it.
public struct Delisted has copy, drop, store { raffle: ID }

public struct OrganiserAllowed has copy, drop { platform: ID, organiser: address }
public struct OrganiserRevoked has copy, drop { platform: ID, organiser: address }
public struct RaffleDelisted has copy, drop { platform: ID, raffle: ID }
public struct RaffleRelisted has copy, drop { platform: ID, raffle: ID }

/// The organiser's authority over exactly one raffle.
public struct OperatorCap has key, store { id: UID, raffle: ID }

/// What one entrant holds in one raffle.
public struct Entrant has store {
    slot: u64,
    tickets: u64,
    /// In `T`'s minor units. Zero for an entrant who only ever entered free.
    paid: u64,
    refunded: bool,
}

public struct Raffle<phantom T> has key {
    id: UID,
    version: u64,
    platform: ID,
    operator: address,

    /// The legal entity promoting this competition. Regulatory, not decorative.
    organiser_legal_name: String,
    title: String,
    prize: String,

    ticket_price: u64,
    total_tickets: u64,
    min_tickets: u64,
    max_per_entrant: u64,

    opens_at_ms: u64,
    closes_at_ms: u64,
    draw_at_ms: u64,
    /// How long after `draw_at_ms` the operator keeps the exclusive right to draw. After it,
    /// anyone may. An absent operator delays a result; they cannot prevent one.
    operator_window_ms: u64,

    /// Copied from the platform at creation and never read from it again, so ProjectX cannot
    /// raise the fee on a raffle that is already selling.
    fee_bps_snapshot: u64,

    state: u8,
    sold: u64,
    escrow: Balance<T>,

    entrants: Table<address, Entrant>,
    /// Slot to address, so the draw can name a winner from an index.
    slot_owner: Table<u64, address>,
    index: Fenwick,

    winner: Option<address>,
    winning_ticket: Option<u64>,
    fee_claimed: bool,
    proceeds_claimed: bool,
}

/// Key for the running count of tickets granted rather than sold.
///
/// This is a dynamic field rather than a `Raffle` field because struct layout is frozen by Move's
/// upgrade rules. A raffle created before this upgrade has no such field and reads as zero, which
/// is exactly correct when no free entry was ever granted, and is the old behaviour otherwise.
public struct FreeTickets has copy, drop, store {}

/// Tickets granted, not paid for. Zero for any raffle that predates this field.
public fun free_tickets<T>(r: &Raffle<T>): u64 {
    if (df::exists(&r.id, FreeTickets {})) *df::borrow<FreeTickets, u64>(&r.id, FreeTickets {})
    else 0
}

/// Tickets somebody actually paid for. This is the number the `min_tickets` promise is about.
public fun paid_tickets<T>(r: &Raffle<T>): u64 { r.sold - r.free_tickets() }

// === Events ===

public struct RaffleCreated has copy, drop {
    raffle: ID, operator: address, organiser_legal_name: String,
    ticket_price: u64, total_tickets: u64, min_tickets: u64, fee_bps: u64,
}
public struct TicketsBought has copy, drop {
    raffle: ID, entrant: address, tickets: u64, paid: u64, free: bool, sold_after: u64,
}
public struct RaffleClosed has copy, drop { raffle: ID, sold: u64, minimum_met: bool }
public struct WinnerDrawn has copy, drop {
    raffle: ID, winner: address, winning_ticket: u64, total_tickets_in_draw: u128,
}
public struct Claimed has copy, drop { raffle: ID, who: address, amount: u64, kind: u8 }

// === Init ===

fun init(_otw: RAFFLE_V1, ctx: &mut TxContext) {
    let platform = Platform {
        id: object::new(ctx),
        version: VERSION,
        // Fails closed: no raffle can be created until a fee is deliberately set, and creation
        // is blocked meanwhile. A default fee would be charged in every deployment where
        // somebody forgot to configure one.
        fee_bps: 0,
        paused: true,
        treasury: balance::zero(),
        raffles_created: 0,
    };
    let cap = PlatformCap { id: object::new(ctx), platform: platform.id.to_inner() };
    transfer::share_object(platform);
    transfer::public_transfer(cap, ctx.sender());
}

// === Creating a raffle ===

/// Replaced by `create_raffle_v2`, which takes a `&Clock` and can therefore reject a schedule
/// that is already in the past or an operator window that never expires. This one could not:
/// with no clock it validated only the *ordering* of its timestamps, so it accepted a raffle
/// already closed at creation, a draw at the same instant as the seal, and an unbounded
/// exclusive window that would strand the escrow if the organiser walked away.
///
/// It aborts rather than being deleted because a published package cannot drop a public
/// function without breaking upgrade compatibility. Existing raffles created through it are
/// unaffected — their lifecycle functions are untouched.
#[allow(unused_type_parameter)]
public fun create_raffle<T>(
    _platform: &mut Platform,
    _organiser_legal_name: String,
    _title: String,
    _prize: String,
    _ticket_price: u64,
    _total_tickets: u64,
    _min_tickets: u64,
    _max_per_entrant: u64,
    _opens_at_ms: u64,
    _closes_at_ms: u64,
    _draw_at_ms: u64,
    _operator_window_ms: u64,
    _ctx: &mut TxContext,
): OperatorCap {
    abort EDeprecated
}

/// Create a raffle, with the schedule checked against the chain's clock.
///
/// # What this rejects that the old one accepted
///
/// - a sale that has already closed, or closes within a minute of creation
/// - a draw at the same instant as the seal, leaving no room for the permissionless `close`
/// - an operator window of zero, or one long enough to outlive everyone involved
///
/// That last one is the important one. `draw_permissionless` is the liveness guarantee: an
/// organiser who disappears delays the result rather than withholding it. An unbounded window
/// removes that guarantee silently, and the escrow has no other way out once the list is sealed.
#[allow(lint(share_owned))]
public fun create_raffle_v2<T>(
    platform: &mut Platform,
    organiser_legal_name: String,
    title: String,
    prize: String,
    ticket_price: u64,
    total_tickets: u64,
    min_tickets: u64,
    max_per_entrant: u64,
    opens_at_ms: u64,
    closes_at_ms: u64,
    draw_at_ms: u64,
    operator_window_ms: u64,
    clock: &Clock,
    ctx: &mut TxContext,
): OperatorCap {
    assert!(platform.version == VERSION, EWrongVersion);
    assert!(!platform.paused, EPlatformPaused);
    // Admission is by address, not by the name typed into `organiser_legal_name` — that field is
    // free text the contract cannot verify. Binding the right to create to a vetted address is
    // the only part of "who is this organiser" that is enforceable on chain.
    assert!(is_organiser_allowed(platform, ctx.sender()), EOrganiserNotAllowed);

    let now = clock.timestamp_ms();
    // Sales must still have time to run. Without this, a raffle can be born closed.
    assert!(closes_at_ms >= now + MIN_SALES_WINDOW_MS, EScheduleInPast);
    // `close` is permissionless but somebody still has to call it, so the draw cannot be
    // simultaneous with the seal.
    assert!(draw_at_ms >= closes_at_ms + MIN_DRAW_GAP_MS, EBadSchedule);
    // And bounded above, from the same anchor — a typo'd draw year strands the escrow in
    // CLOSED. See MAX_DRAW_HORIZON_MS.
    assert!(draw_at_ms <= closes_at_ms + MAX_DRAW_HORIZON_MS, EDrawHorizonExceeded);
    // Bounded in both directions — see MAX_OPERATOR_WINDOW_MS for why the ceiling matters.
    assert!(
        operator_window_ms >= MIN_OPERATOR_WINDOW_MS
            && operator_window_ms <= MAX_OPERATOR_WINDOW_MS,
        EOperatorWindowOutOfRange,
    );

    assert!(ticket_price > 0, EZeroPrice);
    assert!(total_tickets > 0, EBadTicketCounts);
    assert!(min_tickets > 0 && min_tickets <= total_tickets, EBadTicketCounts);
    assert!(max_per_entrant > 0 && max_per_entrant <= total_tickets, EBadTicketCounts);
    assert!(organiser_legal_name.length() > 0, EEmptyText);
    assert!(title.length() > 0, EEmptyText);
    assert!(prize.length() > 0, EEmptyText);
    assert!(opens_at_ms < closes_at_ms, EBadSchedule);
    // Entries would still be arriving while the winner was picked.
    assert!(draw_at_ms >= closes_at_ms, EBadSchedule);

    let raffle = Raffle<T> {
        id: object::new(ctx),
        version: VERSION,
        platform: platform.id.to_inner(),
        operator: ctx.sender(),
        organiser_legal_name,
        title,
        prize,
        ticket_price,
        total_tickets,
        min_tickets,
        max_per_entrant,
        opens_at_ms,
        closes_at_ms,
        draw_at_ms,
        operator_window_ms,
        fee_bps_snapshot: platform.fee_bps,
        state: OPEN,
        sold: 0,
        escrow: balance::zero(),
        entrants: table::new(ctx),
        slot_owner: table::new(ctx),
        index: fenwick::new(ctx),
        winner: option::none(),
        winning_ticket: option::none(),
        fee_claimed: false,
        proceeds_claimed: false,
    };
    let raffle_id = raffle.id.to_inner();
    platform.raffles_created = platform.raffles_created + 1;

    event::emit(RaffleCreated {
        raffle: raffle_id,
        operator: ctx.sender(),
        organiser_legal_name: raffle.organiser_legal_name,
        ticket_price,
        total_tickets,
        min_tickets,
        fee_bps: raffle.fee_bps_snapshot,
    });

    transfer::share_object(raffle);
    OperatorCap { id: object::new(ctx), raffle: raffle_id }
}

// === Entering ===

/// Buy tickets. The change from an over-payment is returned rather than kept.
public fun buy_tickets<T>(
    raffle: &mut Raffle<T>,
    payment: Coin<T>,
    tickets: u64,
    clock: &Clock,
    ctx: &mut TxContext,
): Coin<T> {
    assert!(raffle.version == VERSION, EWrongVersion);
    assert!(raffle.state == OPEN, ENotOpen);
    assert!(clock.timestamp_ms() >= raffle.opens_at_ms, ESalesNotOver);
    assert!(clock.timestamp_ms() < raffle.closes_at_ms, ESalesOver);
    assert!(tickets > 0, EZeroTickets);
    assert!(raffle.sold + tickets <= raffle.total_tickets, ESoldOut);

    let cost = raffle.ticket_price * tickets;
    let mut payment = payment;
    assert!(payment.value() >= cost, EUnderpaid);
    raffle.escrow.join(payment.balance_mut().split(cost));

    raffle.record_entry(ctx.sender(), tickets, cost, false);
    payment
}

/// Record an entry that cost nothing, at exactly the same weight as a paid ticket.
///
/// The operator calls this: a postal or online free route is processed off chain, and the
/// operator asserts the entry is valid. That the free entry carries identical odds is not a
/// policy here — `TICKETS_PER_FREE_ENTRY` is a constant and the weight added is the same weight
/// a paid ticket adds.
public fun record_free_entry<T>(
    raffle: &mut Raffle<T>,
    cap: &OperatorCap,
    entrant: address,
    entries: u64,
    clock: &Clock,
) {
    assert!(raffle.version == VERSION, EWrongVersion);
    raffle.assert_operator(cap);
    assert!(raffle.state == OPEN, ENotOpen);
    assert!(clock.timestamp_ms() < raffle.closes_at_ms, ESalesOver);
    assert!(entries > 0, EZeroTickets);

    let tickets = entries * TICKETS_PER_FREE_ENTRY;
    assert!(raffle.sold + tickets <= raffle.total_tickets, ESoldOut);
    raffle.record_entry(entrant, tickets, 0, true);

    // Count them separately. `sold` still governs capacity and draw weight — a free entry is a
    // real entry — but the refund guarantee is a promise to people who paid, so `close` needs to
    // know how many of these there were.
    let granted = raffle.free_tickets() + tickets;
    if (df::exists(&raffle.id, FreeTickets {})) {
        *df::borrow_mut<FreeTickets, u64>(&mut raffle.id, FreeTickets {}) = granted;
    } else {
        df::add(&mut raffle.id, FreeTickets {}, granted);
    };
}

fun record_entry<T>(
    raffle: &mut Raffle<T>,
    who: address,
    tickets: u64,
    paid: u64,
    free: bool,
) {
    let slot = if (raffle.entrants.contains(who)) {
        let e = raffle.entrants.borrow_mut(who);
        assert!(e.tickets + tickets <= raffle.max_per_entrant, EPerEntrantCap);
        e.tickets = e.tickets + tickets;
        e.paid = e.paid + paid;
        e.slot
    } else {
        assert!(tickets <= raffle.max_per_entrant, EPerEntrantCap);
        let slot = raffle.index.push_slot();
        raffle.entrants.add(who, Entrant { slot, tickets, paid, refunded: false });
        raffle.slot_owner.add(slot, who);
        slot
    };

    raffle.index.add(slot, (tickets as u128));
    raffle.sold = raffle.sold + tickets;

    event::emit(TicketsBought {
        raffle: raffle.id.to_inner(),
        entrant: who,
        tickets,
        paid,
        free,
        sold_after: raffle.sold,
    });
}

// === Closing ===

/// Seal the entrant list. Permissionless once sales are over — the seal must not wait for the
/// organiser, because everything after it depends on the list being fixed.
public fun close<T>(raffle: &mut Raffle<T>, clock: &Clock) {
    assert!(raffle.version == VERSION, EWrongVersion);
    assert!(raffle.state == OPEN, ENotOpen);
    assert!(
        clock.timestamp_ms() >= raffle.closes_at_ms || raffle.sold == raffle.total_tickets,
        ESalesNotOver,
    );

    // Only tickets somebody paid for can satisfy the minimum. `sold` includes granted entries,
    // and the organiser grants those — judging the guarantee on a number the guaranteeing party
    // controls let them convert an owed refund into a payout.
    let minimum_met = raffle.paid_tickets() >= raffle.min_tickets;
    raffle.state = if (minimum_met) CLOSED else REFUNDING;
    event::emit(RaffleClosed { raffle: raffle.id.to_inner(), sold: raffle.sold, minimum_met });
}

/// Abandon a raffle that is still selling and refund everyone. The organiser's call, and their
/// only route to cancellation — there is none after the list is sealed.
public fun cancel<T>(raffle: &mut Raffle<T>, cap: &OperatorCap) {
    assert!(raffle.version == VERSION, EWrongVersion);
    raffle.assert_operator(cap);
    assert!(raffle.state == OPEN, ENotOpen);
    // Sold out means every entrant holds a position they paid for and the list is public. Letting
    // the organiser void it here is a free option written against the people who bought in.
    assert!(raffle.sold < raffle.total_tickets, ECannotCancelSoldOut);
    raffle.state = REFUNDING;
    event::emit(RaffleClosed { raffle: raffle.id.to_inner(), sold: raffle.sold, minimum_met: false });
}

/// Cancellation with the clock consulted, which `cancel` cannot do.
///
/// `cancel` is `public`, so a `&Clock` parameter cannot be added to it without breaking every
/// organiser integration that already calls it. This is the same operation with the check that
/// was missing: sales must still be running. `cancel` keeps its sold-out guard and remains
/// callable, so nothing organisers rely on stops working — but it can still be used in the gap
/// between `closes_at_ms` and whenever somebody gets round to calling `close`, and only this
/// function closes that gap. Point organiser tooling here.
public fun cancel_before_close<T>(raffle: &mut Raffle<T>, cap: &OperatorCap, clock: &Clock) {
    assert!(raffle.version == VERSION, EWrongVersion);
    raffle.assert_operator(cap);
    assert!(raffle.state == OPEN, ENotOpen);
    assert!(clock.timestamp_ms() < raffle.closes_at_ms, ESalesOver);
    assert!(raffle.sold < raffle.total_tickets, ECannotCancelSoldOut);
    raffle.state = REFUNDING;
    event::emit(RaffleClosed { raffle: raffle.id.to_inner(), sold: raffle.sold, minimum_met: false });
}

// === The draw ===

/// # Why this is `entry` and not `public`
///
/// A `public` function taking `&Random` can be composed into a caller's own transaction, which
/// lets them abort when the result is unfavourable and retry for the price of gas. Declaring the
/// draw `entry` and non-`public` is what makes that impossible, and it is a rule the compiler
/// enforces rather than a check written here.
entry fun draw<T>(raffle: &mut Raffle<T>, cap: &OperatorCap, r: &Random, clock: &Clock, ctx: &mut TxContext) {
    raffle.assert_operator(cap);
    assert!(clock.timestamp_ms() >= raffle.draw_at_ms, EDrawTooEarly);
    raffle.settle(r, ctx);
}

/// After the operator's exclusive window, anyone may draw. This is the liveness guarantee: an
/// organiser who disappears delays the result, they do not withhold it.
entry fun draw_permissionless<T>(raffle: &mut Raffle<T>, r: &Random, clock: &Clock, ctx: &mut TxContext) {
    assert!(
        clock.timestamp_ms() >= raffle.draw_at_ms + raffle.operator_window_ms,
        EOperatorWindowOpen,
    );
    raffle.settle(r, ctx);
}

/// Records a winner and **moves no money**. Every payout is a separate claim, so there is no
/// path here that can fail depending on who won.
fun settle<T>(raffle: &mut Raffle<T>, r: &Random, ctx: &mut TxContext) {
    assert!(raffle.version == VERSION, EWrongVersion);
    assert!(raffle.state == CLOSED, ENotClosed);
    let total = raffle.index.total();
    assert!(total > 0, ENoEntries);

    let mut generator = random::new_generator(r, ctx);
    // Reduced into [0, total) by the framework's own range helper rather than by a modulo, which
    // would bias the low slots when total does not divide the generator's range.
    let target = random::generate_u128_in_range(&mut generator, 0, ((total - 1) as u128));

    let slot = raffle.index.find(target);
    let winner = *raffle.slot_owner.borrow(slot);

    raffle.winner = option::some(winner);
    raffle.winning_ticket = option::some(slot);
    raffle.state = DRAWN;

    event::emit(WinnerDrawn {
        raffle: raffle.id.to_inner(),
        winner,
        winning_ticket: slot,
        total_tickets_in_draw: total,
    });
}

// === Claims — pull, never push ===

public fun claim_operator_proceeds<T>(
    raffle: &mut Raffle<T>,
    cap: &OperatorCap,
    ctx: &mut TxContext,
): Coin<T> {
    assert!(raffle.version == VERSION, EWrongVersion);
    raffle.assert_operator(cap);
    assert!(raffle.state == DRAWN, ENotDrawn);
    assert!(!raffle.proceeds_claimed, EAlreadyClaimed);

    // Either order is now legal. If ProjectX has already taken the fee the escrow holds exactly
    // the organiser's share; otherwise it still holds the gross and the fee comes off here.
    let take = if (raffle.fee_claimed) {
        raffle.escrow.value()
    } else {
        let gross = raffle.escrow.value();
        gross - (gross * raffle.fee_bps_snapshot / BPS_DENOMINATOR)
    };
    raffle.proceeds_claimed = true;

    event::emit(Claimed { raffle: raffle.id.to_inner(), who: ctx.sender(), amount: take, kind: 0 });
    coin::from_balance(raffle.escrow.split(take), ctx)
}

/// The platform's share. Callable by anyone holding the `PlatformCap`, only after the draw, and
/// only once — the amount is computed from the same gross the operator's claim used.
public fun claim_platform_fee<T>(
    raffle: &mut Raffle<T>,
    platform: &Platform,
    cap: &PlatformCap,
    ctx: &mut TxContext,
): Coin<T> {
    assert!(raffle.version == VERSION, EWrongVersion);
    assert!(cap.platform == platform.id.to_inner(), EWrongPlatform);
    assert!(raffle.platform == platform.id.to_inner(), EWrongPlatform);
    assert!(raffle.state == DRAWN, ENotDrawn);
    assert!(!raffle.fee_claimed, EAlreadyClaimed);
    // The fee no longer waits on the organiser. Ordering it behind their claim meant an organiser
    // who lost their cap, or simply never claimed, stranded ProjectX's fee — and every entrant's
    // money with it — permanently. Both claims are now computed so that either may go first and
    // the two together can never exceed the escrow.
    let fee = if (raffle.proceeds_claimed) {
        // The organiser already took `gross - fee`; whatever is left is the fee, exactly.
        raffle.escrow.value()
    } else {
        raffle.escrow.value() * raffle.fee_bps_snapshot / BPS_DENOMINATOR
    };
    raffle.fee_claimed = true;
    event::emit(Claimed { raffle: raffle.id.to_inner(), who: ctx.sender(), amount: fee, kind: 1 });
    coin::from_balance(raffle.escrow.split(fee), ctx)
}

/// Every entrant can always get their money back in `REFUNDING`, by their own transaction. It
/// does not depend on the organiser processing anything and it cannot be withheld.
public fun claim_refund<T>(raffle: &mut Raffle<T>, ctx: &mut TxContext): Coin<T> {
    assert!(raffle.version == VERSION, EWrongVersion);
    assert!(raffle.state == REFUNDING, ENotRefunding);

    let who = ctx.sender();
    let e = raffle.entrants.borrow_mut(who);
    assert!(!e.refunded, EAlreadyClaimed);
    assert!(e.paid > 0, ENothingToRefund);

    let amount = e.paid;
    e.refunded = true;
    event::emit(Claimed { raffle: raffle.id.to_inner(), who, amount, kind: 2 });
    coin::from_balance(raffle.escrow.split(amount), ctx)
}

// === Platform administration ===

/// Admit an organiser. Idempotent: allowing an already-allowed address is a no-op rather than an
/// abort, so a retried admin transaction cannot fail for having already succeeded.
public fun allow_organiser(platform: &mut Platform, cap: &PlatformCap, organiser: address) {
    assert_platform_cap(platform, cap);
    let key = Allowed { organiser };
    if (!df::exists(&platform.id, key)) {
        df::add(&mut platform.id, key, true);
        event::emit(OrganiserAllowed { platform: platform.id.to_inner(), organiser });
    };
}

/// Withdraw an organiser's admission.
///
/// **Deliberately does not touch raffles they already created.** Entrants have paid into those,
/// and a revocation that could strand entrant funds would be a far worse power than the one it is
/// meant to control. This stops them starting anything new, nothing more.
public fun revoke_organiser(platform: &mut Platform, cap: &PlatformCap, organiser: address) {
    assert_platform_cap(platform, cap);
    let key = Allowed { organiser };
    if (df::exists(&platform.id, key)) {
        let _: bool = df::remove(&mut platform.id, key);
        event::emit(OrganiserRevoked { platform: platform.id.to_inner(), organiser });
    };
}

/// Withdraw a raffle from, or restore it to, ProjectX's own listings.
///
/// **This governs promotion, never the record.** It moves no money, closes no sale, touches no
/// entrant and cannot alter a draw. The raffle object, its sealed entrant list and its winning
/// number stay exactly where they were and remain readable by anyone, forever — delisting one is
/// ProjectX declining to advertise it, not the result being concealed.
///
/// That distinction is the whole design. A protocol whose claim is that draws happen in public
/// cannot also hold a switch that makes them disappear; it *can* decline to promote a promoter it
/// has stopped standing behind.
///
/// The act is deliberately on chain and emits an event. A delisting recorded publicly is a dated,
/// provable statement that ProjectX disassociated itself on a given day — which is a far stronger
/// position than a flag in a private database, and reads as tampering only if it is hidden.
public fun set_raffle_listed(
    platform: &mut Platform,
    cap: &PlatformCap,
    raffle: ID,
    listed: bool,
) {
    assert_platform_cap(platform, cap);
    let key = Delisted { raffle };
    let currently_delisted = df::exists(&platform.id, key);
    if (listed && currently_delisted) {
        let _: bool = df::remove(&mut platform.id, key);
        event::emit(RaffleRelisted { platform: platform.id.to_inner(), raffle });
    } else if (!listed && !currently_delisted) {
        df::add(&mut platform.id, key, true);
        event::emit(RaffleDelisted { platform: platform.id.to_inner(), raffle });
    };
}

/// Whether ProjectX lists this raffle. Absence of a marker means listed, so a competition is
/// visible the moment it is created.
public fun is_raffle_listed(platform: &Platform, raffle: ID): bool {
    !df::exists(&platform.id, Delisted { raffle })
}

/// Whether an address may create raffles. Fails closed: an address never admitted returns false.
public fun is_organiser_allowed(platform: &Platform, organiser: address): bool {
    df::exists(&platform.id, Allowed { organiser })
}

public fun set_fee_bps(platform: &mut Platform, cap: &PlatformCap, fee_bps: u64) {
    assert_platform_cap(platform, cap);
    assert!(fee_bps <= MAX_FEE_BPS, EFeeTooHigh);
    platform.fee_bps = fee_bps;
}

/// Blocks the creation of NEW raffles. It deliberately cannot touch one that is running: a
/// pause that froze live competitions would make ProjectX a party to somebody else's promotion
/// and hand us a lever their entrants would have to trust us not to pull.
public fun set_paused(platform: &mut Platform, cap: &PlatformCap, paused: bool) {
    assert_platform_cap(platform, cap);
    platform.paused = paused;
}

/// Route a claimed fee into the platform treasury.
///
/// `claim_platform_fee` hands the fee to the cap holder as a coin, and nothing ever joined
/// `treasury`, so `withdraw_platform` aborted for any non-zero amount and `platform_treasury`
/// always read zero — a live admin entry point that could not work, and a reader that quietly
/// misreported where fees accumulate. The field cannot be removed (struct layout is frozen on
/// upgrade) and neither can the two functions, so the honest fix is to make them reachable.
///
/// Optional by design: fees still land wherever the cap holder puts them. This exists so that
/// "in the treasury" is one of the available answers rather than a fiction.
public fun deposit_to_treasury(
    platform: &mut Platform,
    cap: &PlatformCap,
    payment: Coin<SUI>,
) {
    assert_platform_cap(platform, cap);
    platform.treasury.join(payment.into_balance());
}

public fun withdraw_platform(
    platform: &mut Platform,
    cap: &PlatformCap,
    amount: u64,
    ctx: &mut TxContext,
): Coin<SUI> {
    assert_platform_cap(platform, cap);
    coin::from_balance(platform.treasury.split(amount), ctx)
}

public fun migrate(platform: &mut Platform, cap: &PlatformCap) {
    assert_platform_cap(platform, cap);
    assert!(platform.version < VERSION, EWrongVersion);
    platform.version = VERSION;
}

fun assert_platform_cap(platform: &Platform, cap: &PlatformCap) {
    assert!(cap.platform == platform.id.to_inner(), EWrongPlatform);
}

fun assert_operator<T>(raffle: &Raffle<T>, cap: &OperatorCap) {
    assert!(cap.raffle == raffle.id.to_inner(), EWrongRaffle);
}

// === Reads ===

public fun state<T>(r: &Raffle<T>): u8 { r.state }
public fun sold<T>(r: &Raffle<T>): u64 { r.sold }
public fun total_tickets<T>(r: &Raffle<T>): u64 { r.total_tickets }
public fun min_tickets<T>(r: &Raffle<T>): u64 { r.min_tickets }
public fun ticket_price<T>(r: &Raffle<T>): u64 { r.ticket_price }
public fun escrow_value<T>(r: &Raffle<T>): u64 { r.escrow.value() }
public fun fee_bps_snapshot<T>(r: &Raffle<T>): u64 { r.fee_bps_snapshot }
public fun winner<T>(r: &Raffle<T>): Option<address> { r.winner }
public fun winning_ticket<T>(r: &Raffle<T>): Option<u64> { r.winning_ticket }
public fun organiser_legal_name<T>(r: &Raffle<T>): String { r.organiser_legal_name }
public fun tickets_of<T>(r: &Raffle<T>, who: address): u64 {
    if (r.entrants.contains(who)) r.entrants.borrow(who).tickets else 0
}
public fun paid_by<T>(r: &Raffle<T>, who: address): u64 {
    if (r.entrants.contains(who)) r.entrants.borrow(who).paid else 0
}
public fun platform_fee_bps(p: &Platform): u64 { p.fee_bps }
public fun platform_paused(p: &Platform): bool { p.paused }
public fun platform_treasury(p: &Platform): u64 { p.treasury.value() }
public fun raffles_created(p: &Platform): u64 { p.raffles_created }
public fun creator(): address { CREATOR }

/// Which raffle this capability governs. Lets an organiser confirm the cap in their wallet
/// belongs to the competition they think it does before signing anything with it.
public fun raffle_of(cap: &OperatorCap): ID { cap.raffle }

public fun state_open(): u8 { OPEN }
public fun state_closed(): u8 { CLOSED }
public fun state_drawn(): u8 { DRAWN }
public fun state_refunding(): u8 { REFUNDING }

// === Test support ===

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) { init(RAFFLE_V1 {}, ctx) }
#[test_only]
public fun draw_for_testing<T>(r: &mut Raffle<T>, cap: &OperatorCap, rnd: &Random, c: &Clock, ctx: &mut TxContext) {
    draw(r, cap, rnd, c, ctx)
}
#[test_only]
public fun draw_permissionless_for_testing<T>(r: &mut Raffle<T>, rnd: &Random, c: &Clock, ctx: &mut TxContext) {
    draw_permissionless(r, rnd, c, ctx)
}
#[test_only]
/// The weight the draw index actually holds for `who` — what `find` samples, as opposed to the
/// `tickets_of` ledger. A mutation can skew one without the other; equal-odds tests need this one.
public fun weight_of_for_testing<T>(r: &Raffle<T>, who: address): u128 {
    r.index.weight_at_for_testing(r.entrants.borrow(who).slot)
}
/// The version gates refuse any object whose `version` is not current — but the public API can
/// only ever produce a current one, so without these hooks no test can reach them.
#[test_only]
public fun set_version_for_testing<T>(r: &mut Raffle<T>, v: u64) { r.version = v; }
#[test_only]
public fun set_platform_version_for_testing(p: &mut Platform, v: u64) { p.version = v; }
#[test_only]
public fun platform_version_for_testing(p: &Platform): u64 { p.version }
