// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEPLOYMENT } from './deployments';
import { fetchLivePackageDigest, comparePackageDigest } from './package-digest';

/**
 * The live digest check behind the verify page's contract panel (finding #57, site half).
 *
 * Two properties are pinned here because both fail silently in production:
 *
 * **The bridge must answer for a package object.** `sui_getObject` on a Move *package* has no
 * Move contents to translate, and the first cut of the bridge's mapping answered such reads
 * with the objectNotFound shape — meaning the live digest could never be read at all. The
 * fixture below is package-shaped (no `asMoveObject`) on purpose: if the mapping regresses,
 * `fetchLivePackageDigest` starts returning null and the page's live check quietly dies.
 *
 * **Failure must be null, never a throw.** The helper decorates a page whose primary job is
 * verifying a draw; every failure mode here must collapse to null so the page can say "could
 * not read" instead of dying. Each failure shape gets its own test.
 *
 * No network. `globalThis.fetch` is replaced for the duration of each call, exactly as
 * `server.test.ts` does; nothing here reaches the real endpoint.
 */

// A different valid digest from the recorded one, so match/drift assertions cannot pass by
// accident. 44-char base58, the shape a Sui object digest has.
const LIVE_DIGEST_FIXTURE = '3Xnx3Bbup4jq2fqrhH1So5pCV4zs3keEDfDdcbofGxzP';

// A package object: address, digest, version — and no asMoveObject, because a package's payload
// is modules, not Move fields.
const GQL_PACKAGE_OK = {
  data: {
    object: {
      address: DEPLOYMENT.packageId,
      digest: LIVE_DIGEST_FIXTURE,
      version: 6,
    },
  },
};

function captureGql(handler: (query: string, init?: RequestInit) => Response | Promise<Response>): {
  restore: () => void;
} {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = typeof init?.body === 'string' ? init.body : '';
    const parsed = JSON.parse(body || '{}') as { query?: string };
    return handler(parsed.query ?? '', init);
  }) as typeof fetch;
  return {
    restore: () => {
      globalThis.fetch = original;
    },
  };
}

test('the live read returns digest and version for the deployed package', async () => {
  const { restore } = captureGql((query) => {
    // The query must be about the package the site deploys — not the creation-era id, not the
    // platform. A digest for some other object would match and mean nothing.
    assert.ok(query.includes(`object(address: "${DEPLOYMENT.packageId}")`), `query was: ${query}`);
    return new Response(JSON.stringify(GQL_PACKAGE_OK), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  try {
    const live = await fetchLivePackageDigest(60);
    assert.deepEqual(live, { digest: LIVE_DIGEST_FIXTURE, version: '6' });
  } finally {
    restore();
  }
});

test('the live read shares the page revalidation window', async () => {
  const windows: (number | undefined)[] = [];
  const { restore } = captureGql((_query, init) => {
    windows.push((init as { next?: { revalidate?: number } } | undefined)?.next?.revalidate);
    return new Response(JSON.stringify(GQL_PACKAGE_OK), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  try {
    await fetchLivePackageDigest(60);
    assert.deepEqual(windows, [60], 'the digest must be cached exactly as long as its page');
  } finally {
    restore();
  }
});

test('an upstream outage is null, never a throw', async () => {
  const { restore } = captureGql(() => {
    throw new Error('the network is a lie');
  });
  try {
    assert.equal(await fetchLivePackageDigest(60), null);
  } finally {
    restore();
  }
});

test('a GraphQL error response is null, never a throw', async () => {
  const { restore } = captureGql(() =>
    new Response(JSON.stringify({ errors: [{ message: 'boom' }] }), { status: 200 }),
  );
  try {
    assert.equal(await fetchLivePackageDigest(60), null);
  } finally {
    restore();
  }
});

test('a missing object is null — a failed read, not a digest', async () => {
  const { restore } = captureGql(() =>
    new Response(JSON.stringify({ data: { object: null } }), { status: 200 }),
  );
  try {
    assert.equal(await fetchLivePackageDigest(60), null);
  } finally {
    restore();
  }
});

test('an object without a digest is null rather than an empty answer', async () => {
  const { restore } = captureGql(() =>
    new Response(
      JSON.stringify({ data: { object: { address: DEPLOYMENT.packageId, version: 6 } } }),
      { status: 200 },
    ),
  );
  try {
    assert.equal(await fetchLivePackageDigest(60), null);
  } finally {
    restore();
  }
});

test('recorded vs live: same digest is a match', () => {
  assert.deepEqual(comparePackageDigest(DEPLOYMENT.packageDigest, DEPLOYMENT.packageDigest), {
    status: 'match',
    recorded: DEPLOYMENT.packageDigest,
    live: DEPLOYMENT.packageDigest,
  });
});

test('recorded vs live: a different digest is drift, carrying both values', () => {
  assert.deepEqual(comparePackageDigest(DEPLOYMENT.packageDigest, LIVE_DIGEST_FIXTURE), {
    status: 'drift',
    recorded: DEPLOYMENT.packageDigest,
    live: LIVE_DIGEST_FIXTURE,
  });
});

test('recorded vs live: no live answer is unreadable, which is neither match nor drift', () => {
  assert.equal(comparePackageDigest(DEPLOYMENT.packageDigest, null).status, 'unreadable');
  assert.equal(comparePackageDigest(DEPLOYMENT.packageDigest, '').status, 'unreadable');
  assert.equal(comparePackageDigest(DEPLOYMENT.packageDigest, '   ').status, 'unreadable');
  const unreadable = comparePackageDigest(DEPLOYMENT.packageDigest, null);
  assert.equal((unreadable as { live?: string }).live, undefined, 'unreadable must not invent a live value');
});

test('the recorded digest and its provenance are well-formed and stated', () => {
  // Base58 (no 0, O, I, l), 43–44 chars: the shape a Sui object digest has.
  assert.match(DEPLOYMENT.packageDigest, /^[1-9A-HJ-NP-Za-km-z]{43,44}$/);
  assert.equal(DEPLOYMENT.digestSource, 'chain-capture');
  assert.match(DEPLOYMENT.digestCaptured, /^\d{4}-\d{2}-\d{2}$/);
});
