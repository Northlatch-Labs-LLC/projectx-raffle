// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import Link from 'next/link';
import { ORIGINAL_PACKAGE_ID } from '../chain/deployments';
import { V3EmblemBorder } from './Emblem';
import { ThemeToggle } from '../components/ThemeToggle';
import { WalletButton } from '../components/WalletButton';
import s from '../v3.module.css';

/**
 * The v3 costume's shared chrome — nav, breadcrumb, built-on strip, footer — so five pages wear
 * one implementation and a change to the costume is a change in one place. All of it follows the
 * approved Claude Design comps ("ProtocolX Home v3" family, Owner-directed 2026-08-27).
 */

/** The original package id — permanent public identity of the draw contract (original ids never
 *  move across upgrades), linked everywhere the costume shows the contract. Imported from the
 *  deployment config so the chrome cannot drift from the chain wiring. */
export const ORIGINAL_PACKAGE = ORIGINAL_PACKAGE_ID;
export const CONTRACT_URL = `https://suiscan.xyz/mainnet/object/${ORIGINAL_PACKAGE}`;
export const CONTRACT_SHORT = '0x44a9…0a6a';

export type V3Tab = 'competitions' | 'results' | 'rules' | 'organiser' | null;

/**
 * The Draw Vault static mark. The LOGO — per the Owner's ruling of 2026-08-27 — is the
 * address-border emblem (V3EmblemBorder), which the nav and footer carry; this static mark
 * remains for surfaces that cannot render a text ring (Satori-drawn social cards, tiny icons:
 * `full` from 32px up, simplified vault-plus-winner below).
 */
export function V3BrandMark({ full = false }: { full?: boolean }) {
  return (
    <svg className={s.brandMark} viewBox="0 0 512 512" aria-hidden="true">
      <rect x="64" y="64" width="384" height="384" rx="92" fill="none" stroke="var(--v3-brand-vault)" strokeWidth="36" />
      {full && (
        <>
          <rect x="196" y="28" width="120" height="40" rx="20" fill="var(--v3-brand-seal)" />
          <circle cx="172" cy="172" r="34" fill="var(--v3-brand-vault)" />
          <circle cx="340" cy="172" r="34" fill="var(--v3-brand-vault)" />
          <circle cx="172" cy="340" r="34" fill="var(--v3-brand-vault)" />
          <circle cx="340" cy="340" r="34" fill="var(--v3-brand-vault)" />
        </>
      )}
      <circle cx="256" cy="256" r={full ? 54 : 76} fill="var(--v3-brand-seal)" />
    </svg>
  );
}

export function V3Nav({ active = null }: { active?: V3Tab }) {
  const cls = (tab: V3Tab) => (active === tab ? s.navActive : undefined);
  return (
    <>
    <div className={s.aurora} aria-hidden="true"><i /><i /></div>
    <nav className={s.nav}>
      <a className={s.skip} href="#main">Skip to content</a>
      <Link className={s.navBrand} href="/"><V3EmblemBorder size={34} /><span className={s.navWord}>protocol<em>x</em></span><sup>competitions · on sui</sup></Link>
      {/* CSS-only disclosure: the checkbox precedes the links and the burger label so the
          checked state can drive both through sibling selectors — no client JS in the nav.
          The checkbox is visually hidden but keeps its place in the tab order, so keyboard
          and screen-reader users toggle the menu with Space; focus draws on the burger. */}
      <input className={s.navCheck} id="v3-nav-toggle" type="checkbox" aria-label="Open navigation" />
      <label className={s.burger} htmlFor="v3-nav-toggle"><span /><span /><span /></label>
      <div className={s.navLinks}>
        <Link className={cls('competitions')} href="/competitions">Competitions</Link>
        <Link className={cls('results')} href="/results">Results</Link>
        <Link className={cls('rules')} href="/rules">Rules</Link>
        <Link className={cls('organiser')} href="/for-organisers">For organisers</Link>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span className={s.pill}><span className={s.dot} />sui mainnet</span>
        <ThemeToggle />
        <WalletButton />
      </div>
    </nav>
    </>
  );
}

export function V3Crumbs({ here }: { here: string }) {
  return (
    <div className={s.crumbs}>
      <Link href="/">home</Link>
      <span className={s.crumbSep}>›</span>
      <span className={s.crumbHere} aria-current="page">{here}</span>
    </div>
  );
}

const STACK: ReadonlyArray<readonly [key: string, label: string, href: string]> = [
  ['S', 'Sui', 'https://sui.io'],
  ['R', 'Sui Randomness', 'https://docs.sui.io/guides/developer/advanced/randomness-onchain'],
  ['M', 'Move', 'https://move-language.github.io/move/'],
  ['W', 'Wallet Standard', 'https://docs.sui.io/standards/wallet-standard'],
  ['↗', 'Suiscan', 'https://suiscan.xyz'],
  ['PX', 'ProjectX API', 'https://projectxprotocol.dev/builders#api'],
];

export function V3BuiltOn({ framed = true }: { framed?: boolean }) {
  const row = (
    <div className={s.stackRow}>
      <span className={s.stackLabel}>BUILT ON</span>
      {STACK.map(([k, label, href]) => (
        <a key={label} className={s.stackChip} href={href}><span className={s.stackKey}>{k}</span>{label}</a>
      ))}
    </div>
  );
  return framed ? <div className={s.stack}>{row}</div> : row;
}

/**
 * The flowing footer. `lastSettlement` is the newest settled draw's title, read from chain by
 * the page — the line is omitted rather than invented when no draw has settled or the read
 * failed.
 */
export function V3Footer({ lastSettlement }: { lastSettlement: string | null }) {
  return (
    <footer className={s.footer}>
      <div className={s.footLive}>
        <span className={s.footLiveTag}><span className={s.dot} style={{ animationDuration: '1.6s' }} />LIVE · SUI MAINNET</span>
        {lastSettlement && <span>last settlement · {lastSettlement}</span>}
        <span className={s.spacer} />
        <a href={CONTRACT_URL}>contract {CONTRACT_SHORT} ↗</a>
      </div>
      <div className={s.footCols}>
        <div className={s.footBrandCol}>
          <div className={s.navBrand} style={{ fontSize: 20, marginBottom: 10 }}><V3EmblemBorder size={40} /><span className={s.navWord}>protocol<em>x</em></span><sup>competitions · on sui</sup></div>
          <p className={s.bText} style={{ maxWidth: '38ch' }}>Draw infrastructure for competition organisers. The winner is chosen on chain, in public, from a list sealed before the draw begins.</p>
        </div>
        <div className={s.footCol}>
          <span className={s.footColHead}>Competitions</span>
          <Link href="/competitions">All competitions</Link>
          <Link href="/rules">Competition rules</Link>
          <Link href="/for-organisers">Run a competition</Link>
        </div>
        <div className={s.footCol}>
          <span className={s.footColHead}>Verify</span>
          <a href={CONTRACT_URL}>The draw contract</a>
          <a href="https://suiscan.xyz">Suiscan explorer</a>
          <Link href="/results">All results</Link>
        </div>
        <div className={s.footCol}>
          <span className={s.footColHead}>Reading</span>
          <Link href="/blog/are-online-raffles-legal">Are online raffles legal?</Link>
          <Link href="/blog/provably-fair-raffles">Provably fair raffles</Link>
          <Link href="/vs/discord-giveaway-bots">vs. Discord giveaway bots</Link>
        </div>
        <div className={s.footCol}>
          <span className={s.footColHead}>ProjectX Protocol</span>
          <a href="https://projectxprotocol.dev">The protocol</a>
          <a href="https://projectxprotocol.dev/interfaces">All interfaces</a>
        </div>
      </div>
      <div style={{ maxWidth: 'var(--v3-wide)', margin: '0 auto', padding: '0 32px 26px' }}>
        <V3BuiltOn framed={false} />
      </div>
      <div className={s.footLegal}>
        <span>ProtocolX — settled on Sui · Draw software by Northlatch Labs LLC</span>
        <span className={s.spacer} />
        <Link href="/legal/organiser-terms">Organiser Terms</Link>
        <Link href="/legal/participant-terms">Participant Terms</Link>
        <Link href="/legal/privacy">Privacy</Link>
        <Link href="/legal/excluded-jurisdictions">Excluded Jurisdictions</Link>
        <span>© 2026 Northlatch Labs LLC</span>
      </div>
    </footer>
  );
}
