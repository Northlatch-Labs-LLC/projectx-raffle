// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { MetadataRoute } from 'next';
import { SITE_ORIGIN } from './site';

/**
 * The consoles are not for the public and should not be in search results.
 *
 * This is presentation, not protection — a crawler that ignores robots.txt still reaches them,
 * and so does anyone typing the URL. They are safe because the pages refuse without the
 * capability and the contract refuses beneath them. Excluding them keeps the indexed surface
 * to what an entrant is actually looking for.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/operator', '/organiser'] }],
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
    host: SITE_ORIGIN,
  };
}
