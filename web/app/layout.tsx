// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Roboto, Roboto_Mono, Space_Grotesk } from 'next/font/google';
import { Providers } from './providers';
import { SITE_ORIGIN } from './site';
import './globals.css';

const roboto = Roboto({ subsets: ['latin'], weight: ['300', '400', '500', '700'], variable: '--font-roboto', display: 'swap' });
const display = Space_Grotesk({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-display', display: 'swap' });
const mono = Roboto_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-mono', display: 'swap' });

const SITE = SITE_ORIGIN;
const TITLE = 'ProjectX Raffle — the draw happens in public';
const DESCRIPTION =
  'Prize competitions whose draw can be re-derived from the blockchain by anyone. Entries are sealed when sales close and the winning number comes from Sui itself — no trust in the organiser or in ProjectX required.';

/**
 * `metadataBase` is what makes the relative OG image resolve to an absolute URL. Without it
 * Next emits a relative path, which every scraper drops — the preview then falls back to a bare
 * link, which is the state this replaces.
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'Raffle — ProjectX Protocol', template: '%s — ProjectX Raffle' },
  description: DESCRIPTION,
  applicationName: 'ProjectX Raffle',
  // './' resolves against each page's own path. A literal '/' here is inherited by every route,
  // which told search engines /rules and /organiser were duplicates of the home page.
  alternates: { canonical: './' },
  authors: [{ name: 'Northlatch Labs LLC' }],
  openGraph: {
    type: 'website',
    siteName: 'ProjectX Raffle',
    url: SITE,
    title: TITLE,
    description: DESCRIPTION,
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: '#05080f',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${roboto.variable} ${display.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/*
          Theme resolution, before the first paint.

          A stored preference read in a `useEffect` lands after the browser has already painted, so
          a visitor who chose light sees one frame of near-black first. Doing it here — synchronous,
          in `<head>`, before `<body>` exists — is the only placement without that flash.

          Wrapped in try/catch because `localStorage` throws outright in Safari's private mode and
          under some enterprise policies. A theme preference is not worth a blank page, so any
          failure falls through to dark, which is the site's committed default.

          The server cannot know this value, which is why `<html>` carries
          `suppressHydrationWarning` — the attribute legitimately differs between server and client.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var c=localStorage.getItem('px-theme');var d=c?c==='dark':!window.matchMedia('(prefers-color-scheme: light)').matches;document.documentElement.setAttribute('data-theme',d?'dark':'light')}catch(e){document.documentElement.setAttribute('data-theme','dark')}`,
          }}
        />
      </head>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
