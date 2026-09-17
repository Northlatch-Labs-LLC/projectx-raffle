// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude

/**
 * Ported from the Readdy design with one correction: the source signed the
 * footer "© ProtocolX Ltd", which is not an entity that exists. The company is
 * Northlatch Labs LLC, as every copyright header in this repository says. An
 * invented company name on a page selling verifiability is a worse defect than
 * an invented number, and it is the kind a reader can check at Companies House.
 */

import Link from 'next/link';

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { href: '/giveaways', label: 'Giveaways' },
      { href: '/for-organisers', label: 'For organisers' },
      { href: '/pricing', label: 'Pricing' },
      { href: '/how-it-works', label: 'How it works' },
      { href: '/developers', label: 'For developers' },
    ],
  },
  {
    title: 'Live',
    links: [
      { href: '/competitions', label: 'Open competitions' },
      { href: '/results', label: 'Results' },
      { href: '/rules', label: 'Rules' },
    ],
  },
  {
    title: 'Company',
    links: [
      { href: '/about', label: 'About' },
      { href: '/contact', label: 'Contact' },
      { href: '/organiser/apply', label: 'Apply to run draws' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '/legal/participant-terms', label: 'Participant terms' },
      { href: '/legal/organiser-terms', label: 'Organiser terms' },
      { href: '/legal/privacy', label: 'Privacy' },
      { href: '/legal/excluded-jurisdictions', label: 'Excluded jurisdictions' },
    ],
  },
] as const;

export default function Footer() {
  return (
    <footer className="bg-background-50 border-t border-background-200/60">
      <div className="mx-auto max-w-7xl px-6 lg:px-10 py-16 md:py-20">
        <div className="grid grid-cols-1 md:grid-cols-6 gap-10">
          <div className="md:col-span-2">
            <Link href="/" className="flex items-center gap-2">
              <span className="w-7 h-7 flex items-center justify-center rounded-md bg-primary-500 text-background-950 font-semibold text-sm">
                ×
              </span>
              <span className="text-foreground-950 tracking-tight font-medium">ProtocolX</span>
            </Link>
            <p className="mt-4 text-sm text-foreground-600 max-w-xs leading-relaxed">
              Draws anyone can check. Settled on Sui, re-derivable years later.
            </p>
            <p className="mt-6 font-mono text-xs text-foreground-500">protocolx.io</p>
          </div>

          {COLUMNS.map((c) => (
            <div key={c.title}>
              <div className="font-mono text-xs uppercase tracking-wider text-foreground-500">
                {c.title}
              </div>
              <ul className="mt-4 space-y-3 text-sm list-none p-0">
                {c.links.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      className="text-foreground-700 hover:text-foreground-950 whitespace-nowrap"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-14 pt-6 border-t border-background-200/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <p className="text-xs text-foreground-500">© {new Date().getFullYear()} Northlatch Labs LLC</p>
          <p className="text-xs text-foreground-500 max-w-md sm:text-right">
            ProtocolX is infrastructure. The organiser is the promoter, and holds the licence.
          </p>
        </div>
      </div>
    </footer>
  );
}
