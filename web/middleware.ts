// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * Edge middleware: jurisdictional access control for the draw service.
 *
 * The same mechanism as the vault's, applied to a different action. Here the restricted action is
 * **paid entry** — buying a ticket. Everything else stays open everywhere:
 *
 *   - reading a competition page and its rules
 *   - the free-entry route, which is the condition on which a competition with a paid option is
 *     not a lottery in most of the places this list restricts
 *   - verifying a completed draw against the chain
 *
 * A comprehensively sanctioned location (`all` scope) is refused the site outright; a `paid`
 * location gets the site with the buy control disabled and told why. A location the edge cannot
 * resolve is treated as `paid`-restricted: money-in off, everything else on. Refusing the whole
 * site to an unlocatable visitor would also refuse them the free-entry route, and free entry is
 * the thing that must never be gated.
 *
 * The list is `content/excluded-jurisdictions.md` — the same document the vault enforces and both
 * sites publish, held byte-identical by a test.
 *
 * Organiser-side screening is not done here. An organiser's country is checked when a competition
 * is created, against the same list, because that is a property of the organiser rather than of
 * whoever happens to be loading the page.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { exclusionFor } from './app/lib/excluded-jurisdictions';

/** Paths that must render from anywhere, including a sanctioned location. */
const ALWAYS_ALLOWED = ['/legal', '/rules', '/verify', '/_next', '/favicon.ico', '/icon'];

/** Server routes that take money. None exist yet — entry is wallet-signed — so this is a guard
 *  for the day one is added, not a description of today. Prefix-matched. */
const PAID_ACTION_PATHS = ['/api/enter', '/api/buy', '/api/tickets'];

const COUNTRY_HEADERS = ['cf-ipcountry', 'x-vercel-ip-country'] as const;
const REGION_HEADERS = ['cf-region-code', 'x-vercel-ip-country-region'] as const;
const UNKNOWN_COUNTRY = new Set(['XX', 'T1', '']);

const STRICT = (
  process.env.GEO_ENFORCEMENT ?? (process.env.NODE_ENV === 'production' ? 'strict' : 'permissive')
) !== 'permissive';

function firstHeader(request: NextRequest, names: readonly string[]) {
  for (const name of names) {
    const raw = request.headers.get(name);
    if (raw) {
      const value = raw.trim().toUpperCase();
      if (value) return { value, source: name };
    }
  }
  return null;
}

export function middleware(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  if (ALWAYS_ALLOWED.some((p) => pathname.startsWith(p))) return NextResponse.next();

  const countryHit = firstHeader(request, COUNTRY_HEADERS);
  const regionHit = firstHeader(request, REGION_HEADERS);
  const country = countryHit && !UNKNOWN_COUNTRY.has(countryHit.value) ? countryHit.value : null;
  const region = regionHit?.value ?? null;

  const scope = country ? exclusionFor(country, region) : STRICT ? 'paid' : null;

  if (scope === 'all') {
    const url = request.nextUrl.clone();
    url.pathname = '/restricted';
    url.searchParams.set('country', country ?? '');
    // 307: a block must not be cached and follow a traveller out of the region.
    return NextResponse.redirect(url, 307);
  }

  const paidBlocked = scope === 'paid';

  if (paidBlocked && PAID_ACTION_PATHS.some((p) => pathname.startsWith(p))) {
    console.info(
      JSON.stringify({
        event: 'paid_entry_blocked',
        at: new Date().toISOString(),
        country,
        region,
        path: pathname,
      }),
    );
    return NextResponse.json(
      {
        error: 'paid_entry_unavailable',
        message:
          'Paid entry is not available in your location. Free entry routes remain available. ' +
          'See /legal/excluded-jurisdictions.',
        country,
      },
      { status: 403 },
    );
  }

  // On the request, so a Server Component can render the buy control disabled in the first HTML.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-projectx-paid-blocked', paidBlocked ? '1' : '0');
  if (country) requestHeaders.set('x-projectx-geo', country);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('x-projectx-paid-blocked', paidBlocked ? '1' : '0');
  if (country) response.headers.set('x-projectx-geo', country);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
