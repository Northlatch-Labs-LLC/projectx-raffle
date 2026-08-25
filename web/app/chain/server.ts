// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import 'server-only';
import { SuiClient, SuiHTTPTransport } from '@mysten/sui/client';
import { RPC } from './deployments';

/**
 * The same chain reads as the browser makes, made on the server instead.
 *
 * Nothing here is a second implementation. `client.ts` — where "client" means JSON-RPC client, not
 * browser — is the only place that knows how to read a raffle, and it takes a `SuiClient`. In the
 * browser dapp-kit supplies one; on the server this does. Every figure a page renders therefore
 * comes from the same function whichever side reads it, which is the only way the two can be held
 * to agreeing.
 *
 * Why the server reads at all: until now it did not, and the entire competition list existed only
 * after JavaScript ran. A crawler, a link unfurler, an answer engine and a reader with JavaScript
 * off all saw a hero, a loading sentence and a footer. The platform's inventory and its whole
 * verification surface were invisible to every one of them.
 *
 * Two things are deliberately fixed here rather than left to the caller:
 *
 * **A revalidation window, passed in by the page.** The page owns the number because Next needs it
 * as a literal in `export const revalidate`, and a read cached for longer than the page it feeds is
 * a page that contradicts itself. Passing the page's own constant keeps the two clocks the same
 * length, so the data cache entry is always exactly as old as the render that made it.
 *
 * **A timeout.** The browser could hang on an unresponsive mirror and the reader would see a
 * spinner; a server render that hangs is a function that times out and a page that 500s, which is
 * strictly worse than the loading state it replaced. A bounded wait turns "the mirror is slow" back
 * into something the page can say out loud. Callers catch the abort like any other read failure and
 * render the same "could not reach the network" state, which is visibly not a zero.
 */

/**
 * How long the server may wait for one JSON-RPC call.
 *
 * Per call, not per render: `readVerification` makes several. It is short enough that a page whose
 * mirror has gone away renders its failure state well inside a serverless function's budget, and
 * long enough that a merely slow answer is still an answer.
 */
const RPC_TIMEOUT_MS = 8_000;

export function serverSuiClient(revalidateSeconds: number): SuiClient {
  return new SuiClient({
    network: 'mainnet',
    transport: new SuiHTTPTransport({
      url: RPC,
      // The transport supplies its own `signal` when a caller passes one. Overwriting it would
      // silently disarm that caller's cancellation, so the timeout is only added when there is
      // nothing to disarm.
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          signal: init?.signal ?? AbortSignal.timeout(RPC_TIMEOUT_MS),
          next: { revalidate: revalidateSeconds },
        }),
    }),
  });
}
