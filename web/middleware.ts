// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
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
 * This file is a shim, not a decider. Every judgement — which headers count, what is a country,
 * what the list says, what an unknown location may do — lives in `app/lib/jurisdiction.ts`,
 * where it can be tested without an edge runtime (finding #55: the decision used to live here,
 * and nothing could assert on it). What remains is lifting the request into the pure module's
 * input and materialising its decision as a NextResponse.
 *
 * The geo facts are read from exactly the two Vercel headers, which the edge derives from the
 * connection and overwrites on every request. Client-supplied geo headers (`cf-ipcountry` and
 * friends) were read alongside them until #55 and are gone deliberately — a visitor could send
 * one and choose their own jurisdiction.
 *
 * The list is `content/excluded-jurisdictions.md` — the same document the vault enforces and both
 * sites publish, held byte-identical by a test.
 *
 * Organiser-side screening is not done here. An organiser's country is checked when a competition
 * is created, against the same list, because that is a property of the organiser rather than of
 * whoever happens to be loading the page.
 */
import { NextResponse, type NextRequest } from 'next/server';
import {
  readVercelGeo,
  resolveJurisdiction,
  isAlwaysAllowedPath,
  isPaidActionPath,
} from './app/lib/jurisdiction';

export function middleware(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  if (isAlwaysAllowedPath(pathname)) return NextResponse.next();

  const decision = resolveJurisdiction(readVercelGeo(request.headers));

  if (decision.scope === 'all') {
    const url = request.nextUrl.clone();
    url.pathname = '/restricted';
    url.searchParams.set('country', decision.country ?? '');
    // 307: a block must not be cached and follow a traveller out of the region.
    return NextResponse.redirect(url, 307);
  }

  if (decision.paidBlocked && isPaidActionPath(pathname)) {
    console.info(
      JSON.stringify({
        event: 'paid_entry_blocked',
        at: new Date().toISOString(),
        country: decision.country,
        region: decision.region,
        path: pathname,
      }),
    );
    return NextResponse.json(
      {
        error: 'paid_entry_unavailable',
        message:
          'Paid entry is not available in your location. Free entry routes remain available. ' +
          'See /legal/excluded-jurisdictions.',
        country: decision.country,
      },
      { status: 403 },
    );
  }

  // On the request, so a Server Component can render the buy control disabled in the first HTML.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-projectx-paid-blocked', decision.paidBlocked ? '1' : '0');
  if (decision.country) requestHeaders.set('x-projectx-geo', decision.country);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('x-projectx-paid-blocked', decision.paidBlocked ? '1' : '0');
  if (decision.country) response.headers.set('x-projectx-geo', decision.country);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
