// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { IBM_Plex_Mono, Instrument_Sans } from 'next/font/google';
import { Providers } from './providers';
import { SITE_ORIGIN } from './site';
import './globals.css';
import './weir-skin.css';

// The brand type stack, sitewide. The CSS variable names predate the identity and are referenced
// 34 times in globals.css, so the families change under the names rather than the names changing:
// --font-roboto carries the body face (Instrument Sans), --font-display the headings (Instrument Sans semibold),
// --font-mono every figure (IBM Plex Mono) — so the routes still wearing the old chrome at least
// speak in the brand's voice until they are ported.
const roboto = Instrument_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-roboto', display: 'swap' });
const display = Instrument_Sans({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-display', display: 'swap' });
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-mono', display: 'swap' });

const SITE = SITE_ORIGIN;
const TITLE = 'ProtocolX — the draw that runs in public';
// The contract records a winner and moves no money in the same transaction (`settle`,
// raffle_v1.move:604-630); the escrow is released to the ORGANISER by a later
// `claim_operator_proceeds`, and the prize itself is the organiser's own off-chain promise.
// This string is the first thing most people read about the product, so it says that.
const DESCRIPTION =
  'On-chain prize competitions on Sui: the contract holds every ticket in escrow, seals the entrant list and draws the winning number in public — yours to check, tonight or in ten years. The prize is the organiser’s promise, and we name them.';

/**
 * `metadataBase` is what makes the relative OG image resolve to an absolute URL. Without it
 * Next emits a relative path, which every scraper drops — the preview then falls back to a bare
 * link, which is the state this replaces.
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'ProtocolX — the draw that runs in public', template: '%s — ProtocolX' },
  description: DESCRIPTION,
  applicationName: 'ProtocolX',
  // './' resolves against each page's own path. A literal '/' here is inherited by every route,
  // which told search engines /rules and /organiser were duplicates of the home page.
  alternates: { canonical: './' },
  authors: [{ name: 'Northlatch Labs LLC' }],
  // The Draw Vault mark (Brand Assets v1). app/favicon.ico carries the classic /favicon.ico
  // request; these cover the sizes browsers actually pick from, and Apple's home-screen tile.
  icons: {
    icon: [
      { url: '/icons/favicon-16.png', sizes: '16x16', type: 'image/png' },
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
  },
  openGraph: {
    type: 'website',
    siteName: 'ProtocolX',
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
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#eef5f5' },
    { media: '(prefers-color-scheme: dark)', color: '#04161d' },
  ],
  colorScheme: 'dark light',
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
            __html: `try{var c=localStorage.getItem('px-theme');var d = c !== 'light';document.documentElement.setAttribute('data-theme',d?'dark':'light')}catch(e){document.documentElement.setAttribute('data-theme','dark')}`,
          }}
        />
      </head>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
