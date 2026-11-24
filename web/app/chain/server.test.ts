// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serverSuiClient } from './server';
import { handleRpc, isUpstreamFailure } from './bridge';

/**
 * The properties the server-side reader and its bridge must carry.
 *
 * All are invisible in a passing build and all fail silently in production, which is why they are
 * pinned here rather than left to review:
 *
 * **Bounded.** `guardrails.py` already refuses a client constructed with no timeout — the scar
 * being PR #4, where an unbounded client inside an authentication path let a stalled fullnode hang
 * a request instead of refusing it. The bound now lives inside the bridge (every upstream GraphQL
 * call carries `AbortSignal.timeout`), so the pin moves there too: an upstream outage must come
 * out of the bridge as a tagged error, not as a hang.
 *
 * **Windowed.** The page and the reads it makes have to share one revalidation window, or a page
 * cached for thirty seconds serves figures cached for some other length and contradicts itself
 * within the window it promised. The number is the page's, passed through to the bridge's upstream
 * reads; the tests pin that a different number in means a different window out.
 *
 * **Shaped.** The bridge's whole reason to exist is to answer in the JSON-RPC dialect the app's
 * reader (`client.ts`) already parses — `result.data.content.fields`, `data[]` batches, event
 * pages with `parsedJson` and `timestampMs`. A bridge that translated loosely would break every
 * page at once, so the object shape is pinned against the same live GraphQL payload the shape was
 * verified against on 24 Nov 2026.
 *
 * No network. `globalThis.fetch` is replaced for the duration of each call; nothing here reaches
 * the real endpoint.
 */

// A GraphQL reply carrying one object with the contents shape the live endpoint served for the
// proving-run raffle on 24 Nov 2026 (scalars as strings, Option flattened by GraphQL).
const GQL_OBJECT_OK = {
  data: {
    object: {
      address: '0x0a35d74425a909ac298420ea3c81f78f7fa0dcb07f39de05d33986b40107e090',
      version: 960085522,
      owner: { __typename: 'Shared' },
      asMoveObject: {
        contents: {
          type: {
            repr: '0x44a9e92e005b9375750045304268ea57e86f8a16a68dfac41f593d771cf40a6a::raffle_v1::Raffle',
          },
          json: {
            id: '0x0a35d74425a909ac298420ea3c81f78f7fa0dcb07f39de05d33986b40107e090',
            title: 'ProjectX in-situ draw',
            sold: '8',
            state: 2,
            escrow: '0',
            winner: '0x93820bdc0394a0c9b66e67cb0c6036377c4859b3060125a53ee170c7d1c3fb7f',
            winning_ticket: '2',
            entrants: { id: '0x4b2fa9834309dd1e381126754d99b55463d62c76ee08197dbf398626025ebf25', size: '3' },
          },
        },
      },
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
    // The bridge builds one GraphQL query per JSON-RPC call; hand the handler the query text.
    return handler(parsed.query ?? '', init);
  }) as typeof fetch;
  return {
    restore: () => {
      globalThis.fetch = original;
    },
  };
}

test('an upstream outage surfaces as a tagged -32000 error, never as a hang', async () => {
  const { restore } = captureGql((_query, _init) => {
    throw new Error('the network is a lie');
  });
  try {
    const res = await handleRpc({
      jsonrpc: '2.0',
      id: 1,
      method: 'sui_getObject',
      params: ['0x0000000000000000000000000000000000000000000000000000000000000001', {}],
    });
    assert.ok(!Array.isArray(res));
    assert.equal(res.error?.code, -32000, 'an upstream failure must carry the -32000 tag');
    assert.ok(isUpstreamFailure(res), 'isUpstreamFailure must recognise it');
  } finally {
    restore();
  }
});

test('sui_getObject returns the JSON-RPC object shape client.ts parses', async () => {
  const { restore } = captureGql(() =>
    new Response(JSON.stringify(GQL_OBJECT_OK), { status: 200, headers: { 'Content-Type': 'application/json' } }),
  );
  try {
    const res = await handleRpc({
      jsonrpc: '2.0',
      id: 1,
      method: 'sui_getObject',
      params: ['0x0a35d74425a909ac298420ea3c81f78f7fa0dcb07f39de05d33986b40107e090', { showContent: true }],
    });
    assert.ok(!Array.isArray(res) && res.result, 'the call must succeed');
    const data = (res.result as { data?: { content?: { dataType?: string; fields?: Record<string, unknown> } } }).data;
    assert.equal(data?.content?.dataType, 'moveObject');
    const fields = data?.content?.fields as Record<string, unknown>;
    assert.equal(fields.sold, '8');
    assert.equal(fields.state, 2);
    // The Table re-nesting: GraphQL flattens {id, size}; JSON-RPC nested {fields: {id: {id}}, type}.
    const entrants = fields.entrants as { fields?: { id?: { id?: string } } };
    assert.equal(entrants?.fields?.id?.id, '0x4b2fa9834309dd1e381126754d99b55463d62c76ee08197dbf398626025ebf25');
  } finally {
    restore();
  }
});

test('an unknown object comes back as a result-level error like JSON-RPC served, not a protocol error', async () => {
  const { restore } = captureGql(() =>
    new Response(JSON.stringify({ data: { object: null } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  try {
    const res = await handleRpc({
      jsonrpc: '2.0',
      id: 1,
      method: 'sui_getObject',
      params: ['0x0000000000000000000000000000000000000000000000000000000000000001', {}],
    });
    assert.ok(!Array.isArray(res));
    const result = res.result as { data?: unknown; error?: { code?: string } } | undefined;
    assert.ok(result, 'missing object is a result, not a protocol error');
    assert.ok(result.error?.code, 'the result carries the objectNotFound error shape');
  } finally {
    restore();
  }
});

test('suix_queryEvents maps GraphQL nodes into the event shape client.ts pages over', async () => {
  const { restore } = captureGql(() =>
    new Response(
      JSON.stringify({
        data: {
          events: {
            nodes: [
              {
                timestamp: '2026-08-08T10:46:36.192Z',
                sequenceNumber: 0,
                transaction: { digest: 'EZEZp3DsNoVuMu2HXVEUzkXUeiwSyZ7JWkX4aMkcJVSZ' },
                sender: { address: '0x0a4afbf53b53fe816401749354fb12b85dae5d70f5b5a02167498221c452a094' },
                contents: {
                  type: { repr: '0x44a9e92e005b9375750045304268ea57e86f8a16a68dfac41f593d771cf40a6a::raffle_v1::TicketsBought' },
                  json: { raffle: '0x0a35', entrant: '0x0a4a', tickets: '3', paid: '30000000' },
                },
              },
            ],
            pageInfo: { hasNextPage: false, endCursor: null },
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ),
  );
  try {
    const res = await handleRpc({
      jsonrpc: '2.0',
      id: 1,
      method: 'suix_queryEvents',
      params: [
        { MoveEventType: '0x44a9e92e005b9375750045304268ea57e86f8a16a68dfac41f593d771cf40a6a::raffle_v1::TicketsBought' },
        null,
        50,
        false,
      ],
    });
    assert.ok(!Array.isArray(res) && res.result);
    const page = res.result as {
      data?: { id: { txDigest: string; eventSeq: string }; parsedJson?: Record<string, unknown>; timestampMs?: string }[];
      nextCursor?: { txDigest: string; eventSeq: string } | null;
      hasNextPage?: boolean;
    };
    assert.equal(page.data?.length, 1);
    assert.equal(page.data?.[0]?.id?.txDigest, 'EZEZp3DsNoVuMu2HXVEUzkXUeiwSyZ7JWkX4aMkcJVSZ');
    assert.equal(page.data?.[0]?.timestampMs, String(Date.parse('2026-08-08T10:46:36.192Z')));
    assert.equal(page.data?.[0]?.parsedJson?.tickets, '3');
    assert.equal(page.hasNextPage, false);
  } finally {
    restore();
  }
});

test('sui_multiGetObjects returns the bare array JSON-RPC served — client.ts iterates it directly', async () => {
  const { restore } = captureGql((query) => {
    // The bridge aliases each requested object as r0, r1, …; answer whatever it asked for.
    const aliases = [...query.matchAll(/\br(\d+): object\(/g)].map((m) => m[1]);
    const data: Record<string, unknown> = {};
    for (const a of aliases) data[`r${a}`] = GQL_OBJECT_OK.data.object;
    return new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  try {
    const res = await handleRpc({
      jsonrpc: '2.0',
      id: 1,
      method: 'sui_multiGetObjects',
      params: [['0x0a35d74425a909ac298420ea3c81f78f7fa0dcb07f39de05d33986b40107e090'], { showContent: true }],
    });
    assert.ok(!Array.isArray(res) && res.result);
    const result = res.result as unknown;
    // "batch is not iterable" is the scar this pins: a {data:[...]} wrapper here broke every
    // catalogue page at once, because readAllRaffles does `for (const res of batch)`.
    assert.ok(Array.isArray(result), 'the multiGet result must be the bare array');
    assert.equal((result[0] as { data?: { objectId?: string } }).data?.objectId, GQL_OBJECT_OK.data.object.address);
  } finally {
    restore();
  }
});

test('devInspect is refused with a name, not silently', async () => {
  const res = await handleRpc({
    jsonrpc: '2.0',
    id: 1,
    method: 'sui_devInspectTransactionBlock',
    params: [],
  });
  assert.ok(!Array.isArray(res));
  assert.equal(res.error?.code, -32601);
  assert.match(res.error?.message ?? '', /devInspect/);
});

test('a server read goes through the bridge in process and shares the page revalidation window', async () => {
  const windows: (number | undefined)[] = [];
  const { restore } = captureGql((_query, init) => {
    const next = (init as { next?: { revalidate?: number } } | undefined)?.next;
    windows.push(next?.revalidate);
    return new Response(JSON.stringify(GQL_OBJECT_OK), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  try {
    // A reader built with window 30 must pass 30 upstream; a second built with 60 must pass 60.
    // A bridge that hardcoded one window would pass the first assertion and fail this one.
    await serverSuiClient(30).getObject({ id: '0x0000000000000000000000000000000000000000000000000000000000000001' }).catch(() => undefined);
    await serverSuiClient(60).getObject({ id: '0x0000000000000000000000000000000000000000000000000000000000000001' }).catch(() => undefined);
    assert.deepEqual(windows, [30, 60]);
  } finally {
    restore();
  }
});

test('the in-process bridge never makes an HTTP request to this deployment', async () => {
  const urls: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, _init?: RequestInit) => {
    urls.push(String(input));
    return new Response(JSON.stringify(GQL_OBJECT_OK), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  try {
    await serverSuiClient(30)
      .getObject({ id: '0x0000000000000000000000000000000000000000000000000000000000000001' })
      .catch(() => undefined);
    for (const u of urls) {
      assert.ok(!u.includes('/api/rpc'), 'a server render must not fetch its own bridge route');
      assert.ok(u.startsWith('https://'), `an upstream URL must be absolute, got ${u}`);
    }
    assert.ok(urls.length > 0, 'the bridge should have made its upstream call');
  } finally {
    globalThis.fetch = original;
  }
});

test('an upstream failure inside the server reader throws a named error, not a hang', async () => {
  const { restore } = captureGql(() => {
    throw new Error('stalled');
  });
  try {
    await assert.rejects(
      serverSuiClient(30).getObject({ id: '0x0000000000000000000000000000000000000000000000000000000000000001' }),
      /-32000/,
    );
  } finally {
    restore();
  }
});
