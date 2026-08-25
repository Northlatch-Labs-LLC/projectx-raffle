// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

/**
 * The operator console, kept out of search results.
 *
 * A layout rather than the page, because the page is a client component and a client component
 * cannot export metadata — the same reason `../organiser/layout.tsx` exists.
 *
 * This replaces a `Disallow: /operator` line in `robots.txt`, which named the path to everyone in
 * order to ask one crawler not to look at it. `robots` here overrides the root layout's
 * `{ index: true, follow: true }` for this segment only, and reaches a crawler the way
 * `../restricted/page.tsx` already does.
 *
 * Discoverability only. What actually stops someone operating a competition is the operator cap
 * the page requires and the contract's own check beneath it; neither is affected by anything here.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function OperatorLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
