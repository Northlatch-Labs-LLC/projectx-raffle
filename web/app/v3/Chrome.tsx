// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import Link from 'next/link';
import { ThemeToggle } from '../components/ThemeToggle';
import { WalletButton } from '../components/WalletButton';
import s from '../v3.module.css';

/**
 * The v3 costume's shared chrome — nav, breadcrumb, built-on strip, footer — so five pages wear
 * one implementation and a change to the costume is a change in one place. All of it follows the
 * approved Claude Design comps ("ProtocolX Home v3" family, Owner-directed 2026-08-27).
 */

/** The original package id — permanent public identity of the draw contract (original ids never
 *  move across upgrades), linked everywhere the costume shows the contract. */
export const ORIGINAL_PACKAGE = '0x44a9e92e005b9375750045304268ea57e86f8a16a68dfac41f593d771cf40a6a';
export const CONTRACT_URL = `https://suiscan.xyz/mainnet/object/${ORIGINAL_PACKAGE}`;
export const CONTRACT_SHORT = '0x44a9…0a6a';

export type V3Tab = 'competitions' | 'results' | 'rules' | 'organiser' | null;

export function V3Nav({ active = null }: { active?: V3Tab }) {
  const cls = (tab: V3Tab) => (active === tab ? s.navActive : undefined);
  return (
    <nav className={s.nav}>
      <Link className={s.navBrand} href="/">protocol<em>x</em><sup>raffle · on sui</sup></Link>
      {/* CSS-only disclosure: the checkbox precedes the links and the burger label so the
          checked state can drive both through sibling selectors — no client JS in the nav. */}
      <input className={s.navCheck} id="v3-nav-toggle" type="checkbox" aria-label="Open navigation" />
      <label className={s.burger} htmlFor="v3-nav-toggle" aria-hidden="true"><span /><span /><span /></label>
      <div className={s.navLinks}>
        <Link className={cls('competitions')} href="/competitions">Competitions</Link>
        <Link className={cls('results')} href="/results">Results</Link>
        <Link className={cls('rules')} href="/rules">Rules</Link>
        <Link className={cls('organiser')} href="/for-organisers">Organiser</Link>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span className={s.pill}><span className={s.dot} />sui mainnet</span>
        <ThemeToggle />
        <WalletButton />
      </div>
    </nav>
  );
}

export function V3Crumbs({ here }: { here: string }) {
  return (
    <div className={s.crumbs}>
      <Link href="/">home</Link>
      <span className={s.crumbSep}>›</span>
      <span className={s.crumbHere}>{here}</span>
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
          <div className={s.navBrand} style={{ fontSize: 20, marginBottom: 10 }}>protocol<em>x</em><sup>raffle · on sui</sup></div>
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
          <span className={s.footColHead}>ProjectX Protocol</span>
          <a href="https://projectxprotocol.dev">The protocol</a>
          <a href="https://projectxprotocol.dev/interfaces">All interfaces</a>
        </div>
      </div>
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 32px 26px' }}>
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
