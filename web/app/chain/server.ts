// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
import 'server-only';
import { SuiClient } from '@mysten/sui/client';
import { handleRpc } from './bridge';

/**
 * The same chain reads as the browser makes, made on the server instead.
 *
 * Nothing here is a second implementation. `client.ts` — where "client" means JSON-RPC client, not
 * browser — is the only place that knows how to read a raffle, and it takes a `SuiClient`. In the
 * browser dapp-kit supplies one, pointed at the `RPC` route (`app/api/rpc`), which answers from
 * GraphQL; on the server this does the same thing without the detour: a transport that speaks
 * JSON-RPC into the bridge *in process*. A server render that fetched its own deployment over HTTP
 * would be a deployed function depending on its own availability — and Node's fetch cannot even
 * parse the relative URL it would need. The browser's door and this transport call the same
 * `handleRpc`, so both sides of every figure the site renders can be held to agreeing.
 *
 * # Why the server reads at all
 *
 * Until now it did not, and the entire competition list existed only after JavaScript ran. A
 * crawler, a link unfurler, an answer engine and a reader with JavaScript off all saw a hero, a
 * loading sentence and a footer. The platform's inventory and its whole verification surface were
 * invisible to every one of them.
 *
 * Two things are deliberately fixed here rather than left to the caller:
 *
 * **A revalidation window, passed in by the page.** The page owns the number because Next needs it
 * as a literal in `export const revalidate`, and a read cached for longer than the page it feeds is
 * a page that contradicts itself. Passing the page's own constant threads the window through the
 * bridge onto the upstream GraphQL reads, so the data cache entry is always exactly as old as the
 * render that made it. `server.test.ts` pins that the number arrives.
 *
 * **A timeout.** The browser could hang on an unresponsive endpoint and the reader would see a
 * spinner; a server render that hangs is a function that times out and a page that 500s, which is
 * strictly worse than the loading state it replaced. The bound lives in the bridge itself — every
 * upstream GraphQL call carries `AbortSignal.timeout` — so a stalled endpoint renders the page's
 * "could not reach the network" state inside a serverless function's budget. Callers catch the
 * failure like any other read failure, which is visibly not a zero.
 */

let transportSequence = 0;

/**
 * A `JsonRpcTransport` over the in-process bridge.
 *
 * Structural, not nominal: the shape (request + subscribe) is what `SuiClient`'s options require,
 * so no SDK-internal type import is needed. `subscribe` is refused loudly rather than hung —
 * nothing in this app subscribes, and a silent never-settling promise would be worse than an
 * error naming the limitation.
 */
function bridgeTransport(revalidateSeconds: number) {
  return {
    async request<T>(input: { method: string; params: unknown[] }): Promise<T> {
      const id = ++transportSequence;
      const responses = await handleRpc(
        [{ jsonrpc: '2.0', id, method: input.method, params: input.params }],
        revalidateSeconds,
      );
      const response = Array.isArray(responses) ? responses[0] : responses;
      if (response.error) {
        throw new Error(`${input.method} failed (${response.error.code}): ${response.error.message}`);
      }
      return response.result as T;
    },
    subscribe(): Promise<() => Promise<boolean>> {
      return Promise.reject(
        new Error('subscriptions are not supported by the chain bridge; poll instead'),
      );
    },
  };
}

export function serverSuiClient(revalidateSeconds: number): SuiClient {
  return new SuiClient({
    network: 'mainnet',
    transport: bridgeTransport(revalidateSeconds),
  });
}
