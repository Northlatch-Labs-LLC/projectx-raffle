// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

/**
 * The rules page is a client component (it reads a competition from chain in the browser), so
 * it cannot export metadata itself; this layout carries the title and description for the tab,
 * the crawler, and the share card.
 */
export const metadata: Metadata = {
  title: 'Competition rules',
  description:
    'The rules every ProtocolX competition runs under: the sealed entry list, the free entry route, the on-chain draw, refunds below the minimum, and what the contract enforces on everyone.',
};

export default function RulesLayout({ children }: { children: ReactNode }) {
  return children;
}
