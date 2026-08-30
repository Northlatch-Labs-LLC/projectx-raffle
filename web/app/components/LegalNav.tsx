// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import Link from 'next/link';

/**
 * Cross-nav at the head of every legal page on the draw service.
 *
 * Privacy and Excluded Jurisdictions are the *same documents* the vault publishes — one policy
 * and one list across both sites, served from each so neither depends on the other being up.
 * Security lives on the hub because the upgrade-authority table covers every deployment.
 */
const ROUTES = [
  { label: 'Organiser Terms', href: '/legal/organiser-terms' },
  { label: 'Participant Terms', href: '/legal/participant-terms' },
  { label: 'Privacy', href: '/legal/privacy' },
  { label: 'Excluded Jurisdictions', href: '/legal/excluded-jurisdictions' },
] as const;

export function LegalNav({ current }: { current: string }) {
  return (
    <nav
      aria-label="Legal pages"
      className="mb-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--px-border)] pb-5 text-[0.875rem]"
    >
      {ROUTES.map((r) =>
        r.href === current ? (
          <span key={r.href} aria-current="page" className="font-semibold text-[var(--px-ink)]">
            {r.label}
          </span>
        ) : (
          <Link key={r.href} href={r.href} className="underline underline-offset-4 opacity-70 hover:opacity-100">
            {r.label}
          </Link>
        ),
      )}
      <a
        href="https://projectxprotocol.dev/security"
        target="_blank"
        rel="noreferrer"
        className="underline underline-offset-4 opacity-70 hover:opacity-100"
      >
        Security
      </a>
    </nav>
  );
}
