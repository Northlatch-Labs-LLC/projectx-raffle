// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { MetadataRoute } from 'next';
import { SITE_ORIGIN } from './site';

/**
 * No `disallow` here, and the absence is the point.
 *
 * This file used to name `/admin`, `/operator` and `/organiser` — and a `Disallow` line is a
 * published index. robots.txt is world-readable by definition, so listing a console turns "guess
 * the path" into "read one file", and it does that for the attacker while only *asking* the
 * crawler. It bought nothing it did not also give away.
 *
 * The goal was never secrecy and has not changed: keep the consoles out of search results. That
 * now lives on the routes themselves, as `robots: { index: false, follow: false }` in each
 * segment's metadata — `app/admin/layout.tsx`, `app/operator/layout.tsx`,
 * `app/organiser/layout.tsx`, matching `app/restricted/page.tsx`, which has always done it this
 * way. A crawler must fetch the page to read that, which is the trade: it is told not to index
 * only at the point where it already knew the URL, so the instruction stops being a directory.
 *
 * None of this was ever protection and none of it is now. The consoles are safe because the pages
 * refuse without the capability and the contract refuses beneath them. That is untouched.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/' }],
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
    host: SITE_ORIGIN,
  };
}
