// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { MetadataRoute } from 'next';

/**
 * The web-app manifest: what Android and desktop-install surfaces read for the name, the
 * home-screen icon, and the splash colours. The two icon sizes are the pair the spec requires,
 * from Brand Assets v1; colours are the abyss ground the site paints first.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ProtocolX — the raffle that runs in public',
    short_name: 'ProtocolX',
    description:
      'Verifiable prize competitions on Sui mainnet: the contract holds every ticket in escrow, seals the entrant list and draws the winning number in public. The prize is the organiser’s own promise.',
    start_url: '/',
    display: 'standalone',
    background_color: '#04161d',
    theme_color: '#04161d',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
