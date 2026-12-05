// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
/**
 * The geo decision, tested where the middleware never could.
 *
 * `middleware.ts` runs on the edge, outside the test glob's reach — finding #55 found a gate
 * nobody could assert on, reading a client-claimable header, failing open on unknown codes.
 * The decision now lives in `jurisdiction.ts` precisely so that these tests exist:
 *
 * - a spoofed `cf-ipcountry` must not move the decision (it is not an input any more, and the
 *   test sends one anyway, the way an attacker would);
 * - unknown country codes must fail closed for paid routes in strict mode, without ever
 *   satisfying the sanctions redirect;
 * - the published list must keep its exact effect through the new decision path, and the
 *   doc-sync alarm (`excluded-jurisdictions.test.ts`) keeps the list itself honest.
 *
 * No Next runtime is involved: `readVercelGeo` takes any `{ get }`, so the middleware's header
 * lift is tested against the same shape a `NextRequest` presents.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  readVercelGeo,
  resolveJurisdiction,
  currentEnforcement,
  isAlwaysAllowedPath,
  isPaidActionPath,
} from './jurisdiction';
import { EXCLUDED_JURISDICTIONS } from './excluded-jurisdictions';

/** A header bag shaped like `NextRequest.headers` — case-insensitive keys, null when absent. */
function headersWith(values: Record<string, string>): { get(name: string): string | null } {
  const lower: Record<string, string> = {};
  for (const [k, v] of Object.entries(values)) lower[k.toLowerCase()] = v;
  return {
    get(name: string) {
      return lower[name.toLowerCase()] ?? null;
    },
  };
}

function withEnv(mods: Record<string, string | undefined>, fn: () => void): void {
  const saved = {
    GEO_ENFORCEMENT: process.env.GEO_ENFORCEMENT,
    NODE_ENV: process.env.NODE_ENV,
  };
  try {
    for (const [k, v] of Object.entries(mods)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test('a spoofed cf-ipcountry is irrelevant: the decision is identical with and without it', () => {
  // Everything an attacker could send on the Cloudflare names, next to what the edge derived.
  const spoofed = headersWith({
    'cf-ipcountry': 'FR',
    'cf-region-code': 'IDF',
    'x-vercel-ip-country': 'US',
    'x-vercel-ip-country-region': 'NY',
  });
  const clean = headersWith({
    'x-vercel-ip-country': 'US',
    'x-vercel-ip-country-region': 'NY',
  });
  const fromSpoofed = resolveJurisdiction(readVercelGeo(spoofed));
  const fromClean = resolveJurisdiction(readVercelGeo(clean));
  assert.deepEqual(fromSpoofed, fromClean);
  assert.deepEqual(readVercelGeo(spoofed), readVercelGeo(clean));

  // And with no Vercel header at all, a cf-* country must not stand in for one.
  const cfOnly = headersWith({ 'cf-ipcountry': 'FR', 'cf-region-code': 'IDF' });
  assert.deepEqual(readVercelGeo(cfOnly), { vercelCountry: null, vercelRegion: null });
  assert.deepEqual(resolveJurisdiction(readVercelGeo(cfOnly), 'strict'), {
    country: null,
    region: null,
    scope: 'paid',
    paidBlocked: true,
  });
});

test('a US client carrying a spoofed FR header gets the US decision', () => {
  // The attacker's claim (FR, unrestricted) would have won under the old first-header-wins read.
  const decision = resolveJurisdiction(
    readVercelGeo(headersWith({ 'cf-ipcountry': 'FR', 'x-vercel-ip-country': 'US' })),
  );
  assert.equal(decision.country, 'US');
  assert.equal(decision.scope, 'paid');
  assert.equal(decision.paidBlocked, true);
});

test('unknown country codes fail closed in strict mode', () => {
  for (const bogus of ['ZZ', 'USA', '1', '', 'T1', 'XX', null, '  ', 'U']) {
    const decision = resolveJurisdiction(
      { vercelCountry: bogus, vercelRegion: null },
      'strict',
    );
    assert.equal(decision.country, null, `country ${JSON.stringify(bogus)} must not resolve`);
    assert.equal(decision.scope, 'paid', `country ${JSON.stringify(bogus)} must fail closed`);
    assert.equal(decision.paidBlocked, true);
    // Fail closed must never become a sanctions refusal: no country, no 'all', no redirect.
    assert.notEqual(decision.scope, 'all');
  }
});

test('an unknown location can never satisfy the sanctions redirect, even with a region', () => {
  const decision = resolveJurisdiction(
    { vercelCountry: 'ZZ', vercelRegion: '43' },
    'strict',
  );
  assert.equal(decision.scope, 'paid');
  assert.notEqual(decision.scope, 'all');
});

test('the sanctioned list still redirects, and still only through a resolved country', () => {
  assert.equal(resolveJurisdiction({ vercelCountry: 'KP', vercelRegion: null }, 'strict').scope, 'all');
  assert.equal(resolveJurisdiction({ vercelCountry: 'CU', vercelRegion: null }, 'permissive').scope, 'all');
  assert.equal(resolveJurisdiction({ vercelCountry: 'SY', vercelRegion: null }, 'strict').scope, 'all');
  // `all` outranks `paid` wherever both could apply.
  assert.equal(resolveJurisdiction({ vercelCountry: 'UA', vercelRegion: '43' }, 'strict').scope, 'all');
});

test('the paid list still 403s on the paid action routes, and only on them', () => {
  const us = resolveJurisdiction(
    readVercelGeo(headersWith({ 'x-vercel-ip-country': 'US' })),
    'strict',
  );
  assert.equal(us.paidBlocked, true);
  for (const path of ['/api/enter', '/api/buy', '/api/tickets', '/api/tickets/0xabc']) {
    assert.ok(
      us.paidBlocked && isPaidActionPath(path),
      `${path} must be refused for a paid-restricted visitor`,
    );
  }
  for (const path of ['/', '/results', '/api/organiser-apply', '/raffle/0xabc']) {
    assert.equal(isPaidActionPath(path), false, `${path} is not a paid action route`);
  }
});

test('permissive mode keeps the old lenient behaviour for unresolvable visitors', () => {
  for (const bogus of ['ZZ', 'USA', '1', '', 'T1', 'XX', null]) {
    const decision = resolveJurisdiction(
      { vercelCountry: bogus, vercelRegion: null },
      'permissive',
    );
    assert.deepEqual(decision, { country: null, region: null, scope: null, paidBlocked: false });
  }
});

test('the list applies in permissive mode too — only the unknown-location stance changes', () => {
  assert.equal(resolveJurisdiction({ vercelCountry: 'GB', vercelRegion: null }, 'permissive').paidBlocked, true);
  assert.equal(resolveJurisdiction({ vercelCountry: 'US', vercelRegion: null }, 'permissive').paidBlocked, true);
  assert.equal(resolveJurisdiction({ vercelCountry: 'FR', vercelRegion: null }, 'permissive').scope, null);
  assert.equal(resolveJurisdiction({ vercelCountry: 'FR', vercelRegion: null }, 'strict').scope, null);
});

test('sub-national region entries are still honoured through the Vercel region header', () => {
  assert.equal(
    resolveJurisdiction({ vercelCountry: 'UA', vercelRegion: '43' }, 'strict').scope,
    'all',
  );
  assert.equal(resolveJurisdiction({ vercelCountry: 'UA', vercelRegion: null }, 'strict').scope, null);
  assert.equal(
    resolveJurisdiction({ vercelCountry: 'CA', vercelRegion: 'QC' }, 'strict').scope,
    'paid',
  );
  assert.equal(resolveJurisdiction({ vercelCountry: 'CA', vercelRegion: 'ON' }, 'strict').scope, 'paid');
  // Region is normalised, never trusted on its own: no country, no region-scoped decision.
  const unknownWithRegion = resolveJurisdiction({ vercelCountry: null, vercelRegion: 'QC' }, 'strict');
  assert.deepEqual(unknownWithRegion, { country: null, region: 'QC', scope: 'paid', paidBlocked: true });
});

test('country and region values are normalised before the list is consulted', () => {
  assert.equal(resolveJurisdiction({ vercelCountry: 'us', vercelRegion: 'ny' }, 'strict').country, 'US');
  assert.equal(resolveJurisdiction({ vercelCountry: ' gb ', vercelRegion: null }, 'strict').country, 'GB');
  assert.equal(resolveJurisdiction({ vercelCountry: 'us', vercelRegion: 'ny' }, 'strict').scope, 'paid');
});

test('every entry of the published list keeps its effect through the new decision path', () => {
  for (const [code, expected] of EXCLUDED_JURISDICTIONS) {
    if (code.includes('-')) {
      const [cc, rr] = code.split('-');
      const withRegion = resolveJurisdiction({ vercelCountry: cc, vercelRegion: rr }, 'strict');
      assert.equal(withRegion.scope, expected, `${code} must enforce as ${expected}`);
    } else {
      const decision = resolveJurisdiction({ vercelCountry: code, vercelRegion: null }, 'strict');
      assert.equal(decision.scope, expected, `${code} must enforce as ${expected}`);
    }
  }
});

test('always-allowed paths outrank any decision, as the middleware orders them', () => {
  for (const path of [
    '/legal',
    '/legal/excluded-jurisdictions',
    '/rules',
    '/verify/0xabc',
    '/_next/static/chunk.js',
    '/favicon.ico',
    '/icon',
  ]) {
    assert.ok(isAlwaysAllowedPath(path), `${path} must render from anywhere`);
  }
  for (const path of ['/', '/results', '/api/enter', '/restricted']) {
    assert.equal(isAlwaysAllowedPath(path), false, `${path} is not an always-allowed path`);
  }
  // The middleware's order: the always-allowed check runs before the decision is consulted,
  // so even an `all` country reaches /verify.
  const kp = resolveJurisdiction({ vercelCountry: 'KP', vercelRegion: null }, 'strict');
  assert.equal(kp.scope, 'all');
  assert.ok(isAlwaysAllowedPath('/verify/0xabc'));
});

test('the deployment stance follows GEO_ENFORCEMENT and NODE_ENV as before', () => {
  withEnv({ GEO_ENFORCEMENT: undefined, NODE_ENV: 'production' }, () => {
    assert.equal(currentEnforcement(), 'strict');
  });
  withEnv({ GEO_ENFORCEMENT: undefined, NODE_ENV: 'test' }, () => {
    assert.equal(currentEnforcement(), 'permissive');
  });
  withEnv({ GEO_ENFORCEMENT: 'strict', NODE_ENV: 'test' }, () => {
    assert.equal(currentEnforcement(), 'strict');
  });
  withEnv({ GEO_ENFORCEMENT: 'permissive', NODE_ENV: 'production' }, () => {
    assert.equal(currentEnforcement(), 'permissive');
  });
  // Anything other than `permissive` is strict — the old `!== 'permissive'` read.
  withEnv({ GEO_ENFORCEMENT: 'yes-please', NODE_ENV: 'test' }, () => {
    assert.equal(currentEnforcement(), 'strict');
  });
});

test('the default stance resolves through currentEnforcement, as the middleware calls it', () => {
  withEnv({ GEO_ENFORCEMENT: 'permissive', NODE_ENV: 'production' }, () => {
    assert.deepEqual(resolveJurisdiction({ vercelCountry: null, vercelRegion: null }), {
      country: null,
      region: null,
      scope: null,
      paidBlocked: false,
    });
  });
  withEnv({ GEO_ENFORCEMENT: 'strict', NODE_ENV: 'test' }, () => {
    assert.equal(resolveJurisdiction({ vercelCountry: null, vercelRegion: null }).paidBlocked, true);
  });
});
