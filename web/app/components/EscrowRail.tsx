// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * The escrow rail: Buyer → CONTRACT → Winner / Refund, the one drawing that answers "who holds
 * the money" without a sentence. The contract node is the visual centre — heavier border, the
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
      aria-label="Buyer to contract, where funds are locked, to winner or full refund"
    >
      <span className="rail-node">Buyer</span>
      <span className="rail-link" />
      <span className="rail-node rail-contract">
        Contract
        <small>funds locked here</small>
      </span>
      <span className="rail-link" />
      <span className="rail-node">
        Winner
        <small>or full refund</small>
      </span>
    </div>
  );
}
