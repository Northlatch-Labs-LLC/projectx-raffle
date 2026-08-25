// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serverSuiClient } from './server';
import { RPC } from './deployments';

/**
 * The two properties the server-side reader exists to carry.
 *
 * Both are invisible in a passing build and both fail silently in production, which is why they
 * are pinned here rather than left to review:
 *
 * **Bounded.** `guardrails.py` already refuses a client constructed with no timeout — the scar
 * being PR #4, where an unbounded client inside an authentication path let a stalled fullnode hang
 * a request instead of refusing it. That check reads the source for the word `transport`, so it
 * would be satisfied by a transport that carries no signal at all. This asserts the signal reaches
 * the request.
 *
 * The construct is deliberately not written out above. `guardrails.py` matches raw source and does
 * not skip comments, so naming the shape it hunts would make this file a violation of the rule it
 * exists to defend — the same defect the claims gate already had once, reading its own explanation
 * as evidence. Describing the rule instead of quoting it is the workaround. The fix is comment
 * awareness in the scanner, and that is a change to a guard, so it gets its own pass.
 *
 * **Windowed.** The page and the reads it makes have to share one revalidation window, or a page
 * cached for thirty seconds serves figures cached for some other length and contradicts itself
 * within the window it promised. The number is the page's, passed in; this pins that it arrives.
 *
 * No network. `fetch` is replaced for the duration of the call and the request is inspected rather
 * than sent; the reply is deliberately not a valid `getObject` result, because what this test is
 * about is the request that went out, not the answer that came back.
 */

async function captureRequest(revalidateSeconds: number): Promise<{ url: string; init: RequestInit }> {
  const seen: { url: string; init: RequestInit }[] = [];
  const original = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ url: String(input), init: init ?? {} });
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { data: null } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    // The call is expected to be uninteresting or to throw on the stub reply. Either way the
    // request has already been made by then, which is the whole subject of this test.
    await serverSuiClient(revalidateSeconds)
      .getObject({
        id: '0x0000000000000000000000000000000000000000000000000000000000000001',
        options: { showContent: true },
      })
      .catch(() => undefined);
  } finally {
    globalThis.fetch = original;
  }

  assert.equal(seen.length, 1, 'exactly one request should have been made');
  return seen[0];
}

test('a server read carries an abort signal, so a stalled mirror cannot hang the render', async () => {
  const { init } = await captureRequest(30);
  assert.ok(init.signal instanceof AbortSignal, 'the request went out with no signal on it');
});

test('a server read carries the revalidation window it was given', async () => {
  const { init } = await captureRequest(30);
  assert.deepEqual((init as { next?: unknown }).next, { revalidate: 30 });
});

test('the window is the caller’s number, not a constant hidden in the reader', async () => {
  // A second, different value: a reader that hardcoded its own window would pass the test above
  // and fail this one.
  const { init } = await captureRequest(60);
  assert.deepEqual((init as { next?: unknown }).next, { revalidate: 60 });
});

test('a server read goes to the mirror the browser reads, not a fullnode', async () => {
  // Sui Foundation fullnodes answer "Method not found" for every method this app uses. One
  // endpoint decision, in `deployments.ts`; this pins that the server did not acquire a second.
  const { url } = await captureRequest(30);
  assert.equal(url, RPC);
});
