// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import { V3Footer, V3Nav } from '../v3/Chrome';
import { v3Fonts } from '../v3/fonts';
import v3s from '../v3.module.css';

export const metadata: Metadata = {
  title: 'Not available in your location',
  robots: { index: false, follow: false },
};

/**
 * Where a comprehensively sanctioned location lands.
 *
 * Only `all`-scope jurisdictions reach this page. A country restricted from *paid* entry is not
 * redirected here — it gets the site with the buy control disabled, because free entry and the
 * chain record must stay reachable. Sending a paid-restricted visitor here would withdraw the
 * free route from precisely the people the free route exists for.
 */
export default function RestrictedPage() {
  return (
    <div className={`${v3s.page} ${v3Fonts}`}>
      <V3Nav />
      <main id="main" className="mx-auto w-full max-w-2xl px-5 py-20 sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--px-ink)]">
          Not available in your location
        </h1>
        <p className="mt-4 text-[1.0625rem] leading-[1.68] opacity-80">
          This service is not available in comprehensively sanctioned territories. The restriction
          applies to the interface, not to the blockchain: any entry already recorded on chain
          remains yours and remains verifiable by anyone, from anywhere.
        </p>
        <p className="mt-4 text-[0.9375rem] leading-[1.6] opacity-70">
          If you believe this is wrong — a mislocated address, for instance — the reasoning and the
          full list are published on{' '}
          <a href="/legal/excluded-jurisdictions" className="underline underline-offset-4">
            Excluded Jurisdictions
          </a>
          , and you can write to{' '}
          <a href="mailto:legal@protocolx.io" className="underline underline-offset-4">
            legal@protocolx.io
          </a>
          .
        </p>
      </main>
      <V3Footer lastSettlement={null} />
    </div>
  );
}
