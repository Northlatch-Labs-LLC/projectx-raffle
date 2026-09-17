// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude

/**
 * Metadata for /contact, in a layout because the page itself is a client
 * component and a client component cannot export `metadata`. The layout adds no
 * markup — the commercial shell is one level up.
 */

import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Contact',
  description:
    'Talk to us about running draws on ProtocolX: what the contract guarantees, what it does not, and whether it fits how you run competitions.',
};

export default function ContactLayout({ children }: { children: ReactNode }) {
  return children;
}
