// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

/**
 * A social card written for the person this page is actually for.
 *
 * The page itself is a client component and cannot export metadata, so it lives here.
 *
 * Without this the route inherited the site card, which closes on "no trust in the organiser or in
 * ProjectX required". That sentence is right, and it is written for entrants. An organiser reading
 * it in a link preview reads something else entirely — that the product exists because promoters
 * are not trusted — which is the worst possible opening line for a link sent to one.
 *
 * The claim here is about the mechanism, not about them, and it asserts no regulatory status: what
 * they cannot currently prove becomes provable, and everything else stays theirs.
 */
const TITLE = 'Run a competition — your licence, your prize, our draw';
const DESCRIPTION =
  'Draw infrastructure for competition organisers. Entries are sealed the moment sales close, the winning number comes from Sui itself, and the result is re-derivable by anyone afterwards from a transaction you can print in your own terms. You keep the licence, the prize, the brand and the customer.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    type: 'website',
    title: TITLE,
    description: DESCRIPTION,
    locale: 'en_GB',
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
  },
  /*
    Out of search results, without robots.txt naming the path.

    This replaces a `Disallow: /organiser` line, which covered this route and `/organiser/apply`
    beneath it — as this does, being the segment layout. It overrides the root layout's
    `{ index: true, follow: true }` here only.

    It does not contradict the card above. `noindex` is an instruction to a search index; the
    unfurl a link preview draws is a separate fetch and still gets the title and description
    written for the organiser reading them. If anything the old `Disallow` was the greater risk to
    that card, since a scraper honouring robots.txt would not have fetched the page at all.

    `/organiser` is deliberately absent from `sitemap.ts` too, while public creation is closed.
    These now agree rather than merely not conflicting.
  */
  robots: { index: false, follow: false },
};

export default function OrganiserLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
