// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * The site's ground behind the hero, not an illustration.
 *
 * Three equal orbs on a diagonal, plus the top glow. The arrangement follows the Figma reference
 * (file JG13D24…, node 20:2): three identically-sized ellipses, 21.8% of the frame width, stepped
 * down with the middle one pushed right. Sizing is in `vw` so the figure keeps its proportions
 * instead of only working at the width it was drawn at.
 *
 * Colour is this site's own token set, not the reference's — the raffle and projectxprotocol.dev
 * share a palette deliberately, and borrowing a community file's hues would break that. The top
 * glow is still shared with the marketing site by exact value.
 *
 * `main` is capped at 60rem, so this breaks out to the viewport width from the centre line.
 * Without that the backdrop would stop at the text column and read as a panel behind the
 * headline — the opposite of a ground.
 *
 * Purely decorative: `aria-hidden`, and it carries no meaning that is lost when
 * `prefers-reduced-motion` stops the drift.
 */
export function HeroBackdrop() {
  return (
    <div className="herobackdrop" aria-hidden="true">
      <span className="herobackdrop-a" />
      <span className="herobackdrop-b" />
      <span className="herobackdrop-c" />
      <span className="herobackdrop-glow" />
    </div>
  );
}
