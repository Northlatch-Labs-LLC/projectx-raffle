// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * The escrow rail: Buyer → CONTRACT → Organiser / Refund, the one drawing that answers "who holds
 * the money" without a sentence.
 *
 * The third node used to read "Winner", which is where the money does not go. `settle`
 * (raffle_v1.move:604-630) records a winner and moves nothing; the escrow leaves by
 * `claim_operator_proceeds` to the ORGANISER, or by `claim_refund` to each entrant. The prize is
 * the organiser's own off-chain promise, so the winner is not on this rail at all.
 *
 * The contract node is the visual centre — heavier border, the
 * custody accent, and the sublabel naming what it does. Decorative to a screen reader (the copy
 * beside it says the same thing in words), so it is hidden from one.
 *
 * No hooks, no state: renderable from server components, styled entirely by the .rail* rules in
 * globals.css, and reusable at card size by adding `rail-mini` to the container.
 */
export function EscrowRail({ className }: { className?: string }) {
  return (
    <div
      className={`rail ${className ?? ''}`}
      role="img"
      aria-label="Buyer to contract, where funds are locked, to the organiser after the draw or a full refund to every entrant"
    >
      <span className="rail-node">Buyer</span>
      <span className="rail-link" />
      <span className="rail-node rail-contract">
        Contract
        <small>funds locked here</small>
      </span>
      <span className="rail-link" />
      <span className="rail-node">
        Organiser
        <small>or full refund</small>
      </span>
    </div>
  );
}
