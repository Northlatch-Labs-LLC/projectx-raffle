// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * Where this site canonically lives.
 *
 * One constant because the origin was written out in four files — layout metadata, robots,
 * sitemap and the per-competition OG card — and moving the site from `launch.protocolx.io` to
 * `raffle.protocolx.io` on 8 August 2026 meant finding all four. A missed one does not break a
 * build or fail a test: it quietly points a canonical tag, a sitemap entry or a shared preview at
 * a hostname that is no longer ours to serve.
 *
 * Moved again on 25 August 2026, to the apex. The V1.0.1 dashboard that held `protocolx.io` was
 * retired at the operator's instruction and the raffle took the address; the estate is now the
 * social site and this one. `raffle.protocolx.io` still resolves to this project and is redirected
 * here rather than purged — competitions are shared by link, and unlike the August move there are
 * live draws whose addresses are already in circulation.
 *
 * `next.config.mjs` carries the host separately and cannot import this — it is build configuration
 * loaded before the app graph exists. It is the only other place a hostname is written down.
 */
export const SITE_HOST = 'protocolx.io';
export const SITE_ORIGIN = `https://${SITE_HOST}`;
