// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
'use client';

/**
 * Sitewide navigation.
 *
 * The four tabs are the four things a visitor can be here for, and two of them
 * are products while two are questions. `Competitions` points at the live
 * catalogue rather than at an essay about competitions: somebody who clicks the
 * word wants to see the draws. The organiser's argument for the paid product
 * lives behind `For organisers`, which is what that page is.
 *
 * `startsWith` rather than equality for the active test, so /giveaways/foo still
 * lights the Giveaways tab. `/` is excluded from that or it would match every
 * route.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ThemeToggle } from '../../components/ThemeToggle';

const LINKS = [
  { href: '/giveaways', label: 'Giveaways' },
  { href: '/competitions', label: 'Competitions' },
  { href: '/how-it-works', label: 'How it works' },
  { href: '/pricing', label: 'Pricing' },
] as const;

export default function Nav() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 transition-colors duration-300 ${
        scrolled
          ? 'bg-background-950/85 backdrop-blur border-b border-background-200/60'
          : 'bg-transparent'
      }`}
    >
      <div className="mx-auto max-w-7xl px-6 lg:px-10 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <span className="w-7 h-7 flex items-center justify-center rounded-md bg-primary-500 text-background-950 font-semibold text-sm">
            ×
          </span>
          <span className="text-foreground-950 tracking-tight font-medium">ProtocolX</span>
        </Link>

        <nav className="hidden md:flex items-center gap-8 text-sm text-foreground-700">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isActive(l.href) ? 'page' : undefined}
              className={`whitespace-nowrap transition-colors hover:text-foreground-950 ${
                isActive(l.href) ? 'text-foreground-950' : ''
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-4">
          {/* The surface reads the theme either way; without this it could not set one, and a
              visitor who arrived here first had no way out of the default. */}
          <ThemeToggle />
          <Link
            href="/for-organisers"
            className="text-sm text-foreground-700 hover:text-foreground-950 whitespace-nowrap"
          >
            For organisers
          </Link>
          <Link
            href="/organiser/apply"
            className="text-sm rounded-md bg-primary-500 text-background-950 px-4 py-2 font-medium whitespace-nowrap hover:bg-primary-400 transition-colors"
          >
            Apply to run draws
          </Link>
        </div>

        <button
          onClick={() => setOpen((o) => !o)}
          className="md:hidden w-9 h-9 grid place-items-center text-foreground-800"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
        >
          <span aria-hidden="true">{open ? '✕' : '☰'}</span>
        </button>
      </div>

      {open && (
        <div className="md:hidden border-t border-background-200/60 bg-background-950/95 backdrop-blur px-6 py-4 space-y-3">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`block text-sm ${isActive(l.href) ? 'text-foreground-950' : 'text-foreground-700'}`}
            >
              {l.label}
            </Link>
          ))}
          <Link href="/for-organisers" className="block text-sm text-foreground-700">
            For organisers
          </Link>
          <div className="pt-1"><ThemeToggle /></div>
          <Link
            href="/organiser/apply"
            className="inline-block text-sm rounded-md bg-primary-500 text-background-950 px-4 py-2 font-medium"
          >
            Apply to run draws
          </Link>
        </div>
      )}
    </header>
  );
}
