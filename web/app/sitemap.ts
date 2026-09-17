// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
import type { MetadataRoute } from 'next';
import { ORIGINAL_PACKAGE_ID, RPC } from './chain/deployments';
import { SITE_ORIGIN } from './site';

const SITE = SITE_ORIGIN;

/** Rebuilt hourly: a competition created after the last build should still be findable. */
export const revalidate = 3600;

/**
 * Every competition the contract has created, plus the pages that describe them.
 *
 * The competition list is read from chain rather than hardcoded, so it cannot fall behind the
 * contract. A failure here must not fail the sitemap: an unreachable RPC should cost the
 * per-competition URLs, not the whole file.
 */
async function raffleIds(): Promise<string[]> {
  try {
    const res = await fetch(RPC, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'suix_queryEvents',
        params: [
          { MoveEventType: `${ORIGINAL_PACKAGE_ID}::raffle_v1::RaffleCreated` },
          null,
          50,
          true,
        ],
      }),
      next: { revalidate: 3600 },
    });
    const json = (await res.json()) as { result?: { data?: { parsedJson?: { raffle?: string } }[] } };
    return (json.result?.data ?? [])
      .map((e) => e.parsedJson?.raffle)
      .filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const pages: MetadataRoute.Sitemap = [
    { url: SITE, lastModified: now, changeFrequency: 'hourly', priority: 1 },
    // The whole record of completed draws. Hourly because a draw settling adds a row, and a high
    // priority because it is the page that answers "has this platform actually run anything".
    { url: `${SITE}/results`, lastModified: now, changeFrequency: 'hourly', priority: 0.9 },
    // The addressable catalogue — the first tab in the nav.
    { url: `${SITE}/competitions`, lastModified: now, changeFrequency: 'hourly', priority: 0.9 },
    // The public organiser page. `/organiser` is the console and stays out of here — it is
    // wallet-gated and `noindex`, so listing it would ask a crawler to fetch a page that refuses
    // to be indexed. This is the one that is meant to be found.
    { url: `${SITE}/for-organisers`, lastModified: now, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${SITE}/rules`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    // The commercial surface, promoted off /v4 on 17 September 2026. `/giveaways` sits high
    // because it is the product a business arriving cold is most likely to be looking for.
    { url: `${SITE}/giveaways`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${SITE}/how-it-works`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE}/pricing`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE}/developers`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE}/contact`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    // Editorial pages — linked from the footer's Reading column.
    { url: `${SITE}/blog/are-online-raffles-legal`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE}/blog/provably-fair-raffles`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE}/vs/discord-giveaway-bots`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    // Legal routes, added by the migration (Task R2). `/organiser` is deliberately absent while
    // public creation is closed, and `/restricted` is a redirect target rather than a page.
    { url: `${SITE}/legal/organiser-terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.4 },
    { url: `${SITE}/legal/participant-terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.4 },
    { url: `${SITE}/legal/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.4 },
    { url: `${SITE}/legal/excluded-jurisdictions`, lastModified: now, changeFrequency: 'yearly', priority: 0.4 },
  ];
  const ids = await raffleIds();
  return [
    ...pages,
    ...ids.flatMap((id) => [
      { url: `${SITE}/raffle/${id}`, lastModified: now, changeFrequency: 'hourly' as const, priority: 0.8 },
      // The verification receipt is the page a settled draw is shared by.
      { url: `${SITE}/verify/${id}`, lastModified: now, changeFrequency: 'hourly' as const, priority: 0.7 },
    ]),
  ];
}
