// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
/**
 * The geo decision, extracted from the edge middleware so it can be tested.
 *
 * # Why this module exists
 *
 * `middleware.ts` runs on Vercel's edge, which has no test harness — the suite's glob only
 * reaches `app` directories, so it can never pick up a `web/middleware.test.ts` — and a module
 * that both reads
 * request headers and decides a visitor's rights cannot be asserted on without a request. The
 * whole decision now lives here as pure functions over plain values; the middleware's remaining
 * job is to lift header values into this module's input and to materialise the decision it
 * returns as a NextResponse.
 *
 * # Where a country is allowed to come from — the part that must never regress
 *
 * Exactly one source: **Vercel's edge**, which derives `x-vercel-ip-country` and
 * `x-vercel-ip-country-region` from the connection itself and overwrites anything a client
 * sends with those names. `cf-ipcountry` and `cf-region-code` were read here alongside them
 * until the Sentinel scan (finding #55): `cf-*` headers are set by Cloudflare, which is *not*
 * the thing terminating this site's TLS, so whatever a client sends survives to the middleware
 * and a visitor could hand themselves any country on the list's good side — or, worse, could
 * not, since the old code preferred whichever header arrived first. Client-claimable headers
 * are removed from this codebase entirely; `middleware.ts` reads only the two Vercel names,
 * and `readVercelGeo` is the only function in the app that touches a request's geo headers.
 *
 * # Unknown countries fail closed
 *
 * A country is trusted only when, upper-cased, it is exactly two A–Z letters and is not one of
 * the placeholders geo databases emit when they know nothing (`ZZ`, `XX`). Anything else —
 * missing, `ZZ`, `XX`, `T1` (tor/anonymising relays), `USA`, `1` — is
 * **unknown**, and an unknown visitor in strict mode is treated as paid-restricted: money-in
 * off, everything else on. That is fail-closed where the old allowlist (`XX, T1, ""`) was
 * fail-open: codes nobody had thought to list used to sail through as resolvable. The default
 * is strict in production (`GEO_ENFORCEMENT` overrides), permissive in development, so a
 * local dev server without geo headers still renders.
 *
 * Refusing an unknown visitor the *whole site* is deliberately not on the table. The
 * sanctions redirect is reachable only through `exclusionFor`, which requires a real country
 * code that the published list actually names — an unknown location can never be refused
 * /legal, /rules, /verify or the free-entry route, and free entry is the thing that must
 * never be gated.
 *
 * The list itself is `content/excluded-jurisdictions.md`, mirrored (test-guarded) in
 * `excluded-jurisdictions.ts`. Nothing here re-states a single code.
 */
import { exclusionFor, type ExclusionScope } from './excluded-jurisdictions';

/**
 * The one header the country may be read from.
 *
 * Set by Vercel's edge from the connection; a client-supplied value is overwritten before the
 * request reaches middleware. Every other country header that has ever appeared here
 * (`cf-ipcountry`) was client-claimable and is gone on purpose.
 */
export const VERCEL_COUNTRY_HEADER = 'x-vercel-ip-country';

/** The one header the sub-national region may be read from (e.g. `43`, `QC`). */
export const VERCEL_REGION_HEADER = 'x-vercel-ip-country-region';

/** Paths that must render from anywhere, including a sanctioned location. */
export const ALWAYS_ALLOWED_PATHS = ['/legal', '/rules', '/verify', '/_next', '/favicon.ico', '/icon'] as const;

/** Server routes that take money. None exist yet — entry is wallet-signed — so this is a guard
 *  for the day one is added, not a description of today. Prefix-matched. */
export const PAID_ACTION_PATHS = ['/api/enter', '/api/buy', '/api/tickets'] as const;

/** How hard to lean on an unresolvable location. Strict: money-in off. Permissive: site open. */
export type EnforcementMode = 'strict' | 'permissive';

/**
 * The deployment's enforcement stance, read at call time so tests can exercise both.
 *
 * `GEO_ENFORCEMENT=permissive` forces the lenient stance even in production; any other value,
 * or production with nothing set, is strict. This is the same expression the middleware used
 * to evaluate at import time — moved into a function so the stance is a plain argument to
 * `resolveJurisdiction` rather than hidden global state.
 */
export function currentEnforcement(): EnforcementMode {
  if (process.env.GEO_ENFORCEMENT) {
    return process.env.GEO_ENFORCEMENT === 'permissive' ? 'permissive' : 'strict';
  }
  return process.env.NODE_ENV === 'production' ? 'strict' : 'permissive';
}

/** The geo facts the middleware lifts off the request — Vercel-derived values, nothing else. */
export interface GeoInput {
  /** Raw `x-vercel-ip-country` header value, or null when the edge did not set one. */
  vercelCountry: string | null;
  /** Raw `x-vercel-ip-country-region` header value, or null. */
  vercelRegion: string | null;
}

/**
 * What the middleware should do, decided entirely by this module.
 *
 * `scope` is the published list's answer for a *resolvable* location — `'all'` redirects the
 * whole site, `'paid'` disables money-in — and stays null for an unlisted country. An
 * **unknown** location carries `country: null` and, in strict mode, `scope: 'paid'` with no
 * country attached: the same money-in-off treatment the middleware always gave the
 * unresolvable, now without first pretending an arbitrary header string was a country.
 */
export interface JurisdictionDecision {
  /** The normalised two-letter country, or null when the edge could not resolve one. */
  country: string | null;
  /** The normalised region code, or null. Only ever combined with a resolved country. */
  region: string | null;
  /** `'all'` → refuse the site; `'paid'` → refuse paid actions; null → unrestricted here. */
  scope: ExclusionScope | null;
  /** True when paid-action routes must be refused for this visitor. */
  paidBlocked: boolean;
}

/** A trusted country is exactly two A–Z letters once normalised. Nothing else is a country. */
const ISO_COUNTRY = /^[A-Z]{2}$/;

/**
 * Two-letter codes geo databases emit when they cannot name a country, so shape alone is not
 * proof: `ZZ` is Vercel's "unknown", `XX` is the geo databases' "none". `T1` and friends (the
 * anonymiser codes) already fail the shape check.
 */
const PLACEHOLDER_COUNTRIES = new Set(['ZZ', 'XX']);

function normaliseCountry(raw: string | null | undefined): string | null {
  const value = (raw ?? '').trim().toUpperCase();
  return ISO_COUNTRY.test(value) && !PLACEHOLDER_COUNTRIES.has(value) ? value : null;
}

function normaliseRegion(raw: string | null | undefined): string | null {
  const value = (raw ?? '').trim().toUpperCase();
  return value || null;
}

/**
 * Lift the geo input off a request's headers — the middleware's only geo act.
 *
 * Takes anything with a `get` (a `NextRequest`'s `Headers`, or a plain fixture in tests) and
 * reads exactly the two Vercel names. There is no parameter, fallback or code path by which a
 * client-supplied header can influence the result; that is the property finding #55 exists to
 * keep, and `jurisdiction.test.ts` proves it by sending a spoofed `cf-ipcountry` and asserting
 * the decision does not move.
 */
export function readVercelGeo(headers: { get(name: string): string | null }): GeoInput {
  return {
    vercelCountry: headers.get(VERCEL_COUNTRY_HEADER),
    vercelRegion: headers.get(VERCEL_REGION_HEADER),
  };
}

/**
 * Decide everything the middleware does, from the geo facts alone.
 *
 * Pure: no clock, no environment read (the stance is an argument, defaulted from
 * `currentEnforcement()` so the middleware keeps today's production behaviour), no request
 * object. The middleware applies the returned decision — redirect, 403, headers — but makes
 * no judgement of its own.
 */
export function resolveJurisdiction(
  input: GeoInput,
  enforcement: EnforcementMode = currentEnforcement(),
): JurisdictionDecision {
  const country = normaliseCountry(input.vercelCountry);
  const region = normaliseRegion(input.vercelRegion);

  const strict = enforcement !== 'permissive';
  const scope: ExclusionScope | null = country
    ? exclusionFor(country, region)
    : strict
      ? 'paid'
      : null;

  return { country, region, scope, paidBlocked: scope !== null };
}

/** True when the path renders from anywhere, sanctioned or unknown — /verify above all. */
export function isAlwaysAllowedPath(pathname: string): boolean {
  return ALWAYS_ALLOWED_PATHS.some((p) => pathname.startsWith(p));
}

/** True when the path is one of the routes that take money. */
export function isPaidActionPath(pathname: string): boolean {
  return PAID_ACTION_PATHS.some((p) => pathname.startsWith(p));
}
