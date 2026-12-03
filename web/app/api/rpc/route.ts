// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude

/**
 * The browser's door into the chain bridge.
 *
 * The whole translation lives in `chain/bridge.ts`; this file is the HTTP wrapper the browser's
 * dapp-kit client posts JSON-RPC to (the `RPC` constant in `chain/deployments.ts` points here).
 * Server code never comes through this door — it calls the bridge in process, because a server
 * render that fetched its own deployment would be a function depending on its own availability,
 * over a relative URL Node's fetch cannot parse.
 *
 * An upstream GraphQL failure answers 502, not 200-with-error-body, so Vercel's monitoring and
 * any HTTP-level client can tell "the chain is unreachable" from "the chain said no".
 */
import { handleRpc, isUpstreamFailure } from '../../chain/bridge';
import { clientKey, rateLimit } from '../../lib/rpc-rate-limit';

export async function POST(req: Request): Promise<Response> {
  const verdict = rateLimit(clientKey(req));
  if (!verdict.allowed) {
    return Response.json(
      { jsonrpc: '2.0', id: null, error: { code: -32029, message: 'rate limited' } },
      { status: 429, headers: { 'Retry-After': String(verdict.retryAfterSeconds), 'Cache-Control': 'no-store' } },
    );
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json(
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } },
      { status: 400 },
    );
  }
  const responses = await handleRpc(body);
  return Response.json(responses, {
    status: isUpstreamFailure(responses) ? 502 : 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
