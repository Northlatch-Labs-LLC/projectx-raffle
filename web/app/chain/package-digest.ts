// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
import 'server-only';
import { DEPLOYMENT } from './deployments';
import { handleRpc } from './bridge';

/**
 * The live check behind the verify page's digest lines (finding #57, site half).
 *
 * # The problem it closes
 *
 * The verify page linked "the contract" and rendered transaction digests — but published no
 * digest *of the package itself*, so the page's own pointer had no stated content. A reader who
 * wanted to check that the bytes at `0xb475…` are the bytes the site claims were told, in
 * effect, to take the id on faith. The recorded digest now ships in `deployments.ts`, and this
 * module re-reads the object live so the page can hold the two against each other, in public.
 *
 * # What "live" means here
 *
 * `fetchLivePackageDigest` asks the bridge's `sui_getObject` for `DEPLOYMENT.packageId` — the
 * same one implementation every chain read goes through, in process, as a server read should
 * (a server render must not fetch its own deployment over HTTP). It does not go through
 * `SuiClient`: it wants two identity fields off the object, none of the Move contents
 * `client.ts` exists to re-derive, and a package object has no Move contents to give.
 *
 * # Failure mode
 *
 * **Null, never a throw.** This read exists to decorate a page whose primary job is verifying
 * a draw; an RPC outage must cost the page a digest line, not the page itself. Every failure —
 * transport, upstream GraphQL, object missing, fields absent — collapses to null and the page
 * says the live digest could not be read, which is visibly not a match and visibly not a
 * mismatch. The one state this module refuses to produce is a quiet one: recorded and live are
 * compared by `comparePackageDigest`, and `drift` is a status the page must render, not
 * swallow.
 */

/** The two identity fields an object read yields for the current package. */
export interface LivePackageDigest {
  readonly digest: string;
  readonly version: string;
}

/**
 * Read the current package object off the chain and return its digest and version.
 *
 * `revalidateSeconds` threads the calling page's caching window onto the bridge's upstream
 * reads, the same way every server read shares its page's clock — a digest cached for a
 * different length than the page that prints it could disagree with the figures beside it.
 * Returns null when the chain cannot be asked or does not answer with a digested object.
 */
export async function fetchLivePackageDigest(revalidateSeconds: number): Promise<LivePackageDigest | null> {
  try {
    const res = await handleRpc(
      {
        jsonrpc: '2.0',
        id: 'package-digest',
        method: 'sui_getObject',
        params: [DEPLOYMENT.packageId, {}],
      },
      revalidateSeconds,
    );
    if (Array.isArray(res) || res.error || !res.result) return null;
    const data = (res.result as { data?: { digest?: unknown; version?: unknown } }).data;
    if (
      !data ||
      typeof data.digest !== 'string' ||
      !data.digest ||
      typeof data.version !== 'string' ||
      !data.version
    ) {
      return null;
    }
    return { digest: data.digest, version: data.version };
  } catch {
    // The bridge turns its own failures into JSON-RPC errors; this catches whatever is left
    // (a transport that throws, an SDK surprise) so the page keeps its guarantee: no throw.
    return null;
  }
}

/** What the verify page needs to know about recorded-vs-live. */
export type PackageDigestCheck =
  | { status: 'match'; recorded: string; live: string }
  | { status: 'drift'; recorded: string; live: string }
  | { status: 'unreadable'; recorded: string };

/**
 * Compare the recorded digest against the live one, as a value the page renders from.
 *
 * `unreadable` is deliberately its own state rather than a synonym for anything: an outage
 * must not read as agreement, and — worse — must not read as disagreement either. Only an
 * actual live answer that differs from the record is `drift`, and that status is the page's
 * instruction to show the warning line rather than hide the difference.
 */
export function comparePackageDigest(recorded: string, live: string | null): PackageDigestCheck {
  const liveDigest = live?.trim() || null;
  if (!liveDigest) return { status: 'unreadable', recorded };
  return liveDigest === recorded
    ? { status: 'match', recorded, live: liveDigest }
    : { status: 'drift', recorded, live: liveDigest };
}
