// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { MoveMark, ProjectXApiMark, SuiMark, SuiscanMark, SurgeMark, WalletMark, WasmMark } from '../brand';

/**
 * What the draw actually runs on.
 *
 * Roles are written to be true rather than flattering. The randomness entry is the load-bearing
 * one — it is the difference between "we promise it was random" and a number anyone can look up.
 *
 * Sponsored gas was listed here as "Network fee paid for you" and is gone, because it was not true:
 * `DEFAULT_PRESENTATION` sets `gasSponsored: false` and `PRESENTATIONS` is empty, so every
 * competition inherits false. If sponsorship is switched on for a raffle, say so on that raffle —
 * this strip is global and cannot know.
 */
const STACK = [
  { name: 'Sui', role: 'Settlement layer', href: 'https://sui.io', Mark: SuiMark },
  { name: 'Sui randomness', role: 'Picks the winner', href: 'https://docs.sui.io/guides/developer/advanced/randomness-onchain', Mark: WasmMark },
  { name: 'Move', role: 'The draw contract', href: 'https://move-language.github.io/move/', Mark: MoveMark },
  { name: 'Wallet Standard', role: 'You hold your entry', href: 'https://docs.sui.io/standards/wallet-standard', Mark: WalletMark },
  { name: 'Surge', role: 'Sui wallet · supported', href: 'https://surf.tech', Mark: SurgeMark },
  { name: 'Suiscan', role: 'Check it yourself', href: 'https://suiscan.xyz', Mark: SuiscanMark },
  { name: 'ProjectX API', role: 'Draw data · ours', href: 'https://projectxprotocol.dev/builders#api', Mark: ProjectXApiMark },
] as const;

export function StackStrip() {
  return (
    <>
      <section className="rule">
        <span aria-hidden="true" className="hairline" />
        <span className="label">The draw runs on</span>
        <span aria-hidden="true" className="hairline" />
      </section>

      <ul className="stack">
        {STACK.map(({ name, role, href, Mark }) => (
          <li key={name}>
            <a href={href} target="_blank" rel="noreferrer">
              <span className="icon">
                <Mark />
              </span>
              <span className="meta">
                <b>{name}</b>
                <span>{role}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
