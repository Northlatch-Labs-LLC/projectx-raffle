// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LogoMark } from '../brand';
import { MainnetPill } from './MainnetPill';
import { ThemeToggle } from './ThemeToggle';
import { WalletButton } from './WalletButton';
import { useCapabilities } from '../chain/useCapabilities';
import { ORIGINAL_PACKAGE_ID } from '../chain/deployments';

/**
 * `needs` names the capability a link is worth showing for. Public entries have none: entering a
 * competition and reading its rules is what the site is for. The two consoles are shown only to
 * the wallet that can actually use them — the pages and the contract enforce that regardless.
 */
const NAV = [
  { href: '/', label: 'Competitions' },
  { href: '/results', label: 'Results' },
  { href: '/rules', label: 'Rules' },
  { href: '/for-organisers', label: 'Organiser' },
  { href: '/operator', label: 'Operator', needs: 'operator' },
  { href: '/admin', label: 'Admin', needs: 'admin' },
] as const;

/**
 * The site header from projectxprotocol.dev, in plain CSS: sticky, transparent until scrolled,
 * then a blurred ground and a gradient hairline along the bottom edge. Same structure — logo
 * left, a nav pill centred, actions right.
 */
/**
 * The wallet control is part of the header, not a per-page option. It used to arrive through the
 * `action` prop, which only four pages passed — every other page shipped a header with no wallet
 * button at all, so a visitor who connected on the homepage lost the control (and with it the
 * ability to disconnect) the moment they navigated anywhere else. The prop stays for the two
 * consoles that pass their own ConnectButton; its absence now means the default, not nothing.
 */
export function SiteHeader({ action }: { action?: React.ReactNode }) {
  const pathname = usePathname();
  const { isAdmin, isOperator } = useCapabilities();
  const [lifted, setLifted] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const links = NAV.filter((l) => {
    const needs = 'needs' in l ? l.needs : null;
    if (needs === 'admin') return isAdmin;
    if (needs === 'operator') return isOperator;
    return true;
  });

  // A route change must close the sheet, or navigating from it leaves the menu covering the
  // page you just asked for.
  useEffect(() => setMenuOpen(false), [pathname]);

  // Escape closes it, and while it is open the page behind must not scroll under the sheet.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);


  useEffect(() => {
    const onScroll = () => setLifted(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`site-header ${lifted ? 'lifted' : ''}`}>
      <div className="site-header-inner">
        <Link href="/" aria-label="ProtocolX — home" className="brand">
          <span className="brand-badge">
            <LogoMark className="h-[1.35rem] w-[1.35rem]" />
          </span>
          <span className="wordmark">
            <b>
              Protocol<i>X</i>
            </b>
            <span>Raffle</span>
          </span>
        </Link>

        <nav className="navpill" aria-label="Primary">
          {links.map((l) => {
            const active = l.href === '/' ? pathname === '/' : pathname.startsWith(l.href);
            return (
              <Link key={l.href} href={l.href} className={active ? 'on' : ''} aria-current={active ? 'page' : undefined}>
                {l.label}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          className={`burger ${menuOpen ? 'open' : ''}`}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          onClick={() => setMenuOpen((v) => !v)}
        >
          <span aria-hidden="true" />
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </button>

        {/*
          The wallet button stays in the bar at every width — it is the primary action and must
          never be a tap behind the menu. The network pill is informational, so on narrow screens
          it is the thing that moves into the sheet.
        */}
        <div className="header-actions">
          <span className="netpill-slot">
            <MainnetPill />
          </span>
          <ThemeToggle />
          {action ?? <WalletButton />}
        </div>
      </div>

      {/* The contract bar: the product's address, worn on the outside. The original package id
          is the contract's permanent identity (types never move across upgrades) and matches the
          footer's "draw contract" link. Hidden from screen readers' landmark clutter — the footer
          carries the same link with full context. */}
      <div className="contractbar" aria-hidden="true">
        <span className="cb-seal">Source-verified</span>
        <a
          className="cb-addr"
          href={`https://suiscan.xyz/mainnet/object/${ORIGINAL_PACKAGE_ID}`}
          target="_blank"
          rel="noreferrer"
          tabIndex={-1}
        >
          {ORIGINAL_PACKAGE_ID.slice(0, 6)}…{ORIGINAL_PACKAGE_ID.slice(-4)} — the draw contract ↗
        </a>
      </div>

      {menuOpen && (
        <div id="mobile-nav" className="mobilenav">
          <nav aria-label="Primary, mobile">
            {links.map((l) => {
              const active = l.href === '/' ? pathname === '/' : pathname.startsWith(l.href);
              return (
                <Link key={l.href} href={l.href} className={active ? 'on' : ''} aria-current={active ? 'page' : undefined}>
                  {l.label}
                </Link>
              );
            })}
          </nav>
          <div className="mobilenav-status">
            <MainnetPill />
          </div>
        </div>
      )}
    </header>
  );
}
