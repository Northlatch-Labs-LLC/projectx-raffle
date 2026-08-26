// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * The stack, as one line of manifest rather than a shelf of logo tiles.
 *
 * A trophy shelf asks to be admired; a manifest states what the machine runs on and moves on.
 * Every name is still a link to the same destination the tiles carried — the roles the tiles
 * printed ("Picks the winner", "Check it yourself") now live in each link's title, where a
 * curious reader hovers for them instead of every reader scrolling past them.
 */
const STACK = [
  { name: 'Sui', role: 'Settlement layer', href: 'https://sui.io' },
  { name: 'Sui randomness', role: 'Picks the winner', href: 'https://docs.sui.io/guides/developer/advanced/randomness-onchain' },
  { name: 'Move', role: 'The draw contract', href: 'https://move-language.github.io/move/' },
  { name: 'Wallet Standard', role: 'You hold your entry', href: 'https://docs.sui.io/standards/wallet-standard' },
  { name: 'Surge', role: 'Sui wallet · supported', href: 'https://surf.tech' },
  { name: 'Suiscan', role: 'Check it yourself', href: 'https://suiscan.xyz' },
  { name: 'ProjectX API', role: 'Draw data · ours', href: 'https://projectxprotocol.dev/builders#api' },
] as const;

export function StackStrip() {
  return (
    <section className="manifest" aria-label="What the draw runs on">
      <p>
        <span className="m-k">Runs on</span>
        {STACK.map(({ name, role, href }, i) => (
          <span key={name}>
            <span className="m-sep" aria-hidden="true">
              {i === 0 ? ' · ' : ' · '}
            </span>
            <a href={href} target="_blank" rel="noreferrer" title={role}>
              {name}
            </a>
          </span>
        ))}
      </p>
    </section>
  );
}
