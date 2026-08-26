// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The launcher is entirely client-side: it patches bytecode in the browser and the user's own
  // wallet signs. Nothing is rendered on a server and no key ever reaches one.
  webpack: (config) => {
    config.experiments = { ...config.experiments, asyncWebAssembly: true };
    return config;
  },

  /**
   * One address for a competition, and the vercel.app alias folded into it.
   *
   * Vercel assigns every project a <project>.vercel.app alias that cannot be deleted, so the site
   * was reachable at two addresses. A canonical tag stops search engines indexing the duplicate
   * but does nothing about a link someone shares, and a competition is a thing people share — two
   * addresses for the same draw is two places to check a result.
   *
   * `launch.protocolx.io` was the canonical address until 8 August 2026. It briefly redirected here
   * and was then **purged outright at the operator's instruction** — domain detached, DNS record
   * deleted, so the hostname no longer resolves and there is nothing left to redirect. Links shared
   * against it before the move do not resolve; the operator's call, recorded in DECISIONS.md D-113.
   * The competitions themselves are unaffected — a raffle is a shared object on chain and is
   * reachable at the same id under the new host.
   *
   * Matched on the exact production alias rather than a *.vercel.app wildcard: preview deployments
   * live on that domain too, and redirecting them away would make every preview URL useless.
   */
  async redirects() {
    // Every alternate hostname this project answers on folds into the apex. Keep this list and
    // `SITE_HOST` in `app/site.ts` in step — they are the only two places a hostname is written.
    const toApex = (host) => ({
      source: '/:path*',
      has: [{ type: 'host', value: host }],
      destination: 'https://protocolx.io/:path*',
      permanent: true,
    });

    return [
      toApex('projectx-raffle.vercel.app'),
      // The raffle's address until 25 August 2026, when the V1.0.1 dashboard was retired and this
      // site took the apex. Redirected rather than purged, which is the opposite of the call made
      // for `launch.protocolx.io` in D-113: that move had no live draws behind it. This one does,
      // and a competition is a thing people hold a link to — a dead link to a draw someone entered
      // is not a broken URL, it is a person unable to check whether they won.
      toApex('raffle.protocolx.io'),
      toApex('www.protocolx.io'),
    ];
  },
};

export default nextConfig;
