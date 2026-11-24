// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
'use server';

import { SuiClient, SuiHTTPTransport } from '@mysten/sui/client';

import {
  recordOnboarding,
  attachRaffleId,
  currentTermsHash,
} from '../lib/onboarding-repo';
import type { OnboardingInput, FieldErrors } from '../domain/onboarding';
import { ORIGINAL_PACKAGE_ID, RPC_ABSOLUTE } from '../chain/deployments';
import { authenticateOnboarding, authenticateRaffleCreation } from '../lib/admin-auth';
import type { WalletCredential } from '../lib/admin-challenge';

/**
 * Server actions for organiser onboarding (spec R3).
 *
 * # Why these are server actions and not client code
 *
 * The onboarding gate is a control on the party submitting it. Every rule it applies — the
 * excluded-jurisdictions screen, the three lawful competition types, the mandatory acceptance —
 * would be advisory if the deciding copy ran in the organiser's browser. These run on the server,
 * write on the server, and return only a verdict.
 *
 * The client form runs the *same* validator for immediate feedback. That is a convenience; this
 * is the gate.
 */

/**
 * A client with a bounded timeout, matching the review queue's.
 *
 * It speaks JSON-RPC to this app's own bridge (`app/api/rpc`, the absolute URL so Node's fetch
 * can parse it), which answers from Sui's official GraphQL endpoint — the endpoint decision
 * recorded in `chain/deployments.ts`. The bound still belongs on the fetch: the default transport
 * waits indefinitely, and `linkCompetition` performs its chain read inside an authenticated
 * server action, where a stalled endpoint would hold the request open.
 */
const RPC_TIMEOUT_MS = 10_000;

function client(): SuiClient {
  return new SuiClient({
    transport: new SuiHTTPTransport({
      url: RPC_ABSOLUTE,
      // The transport exposes no `timeout` option, so the bound goes on the fetch it performs.
      // `AbortSignal.any` preserves the caller's own signal rather than replacing it.
      fetch: (input, init) => {
        const bound = AbortSignal.timeout(RPC_TIMEOUT_MS);
        const signal = init?.signal ? AbortSignal.any([init.signal, bound]) : bound;
        return fetch(input, { ...init, signal });
      },
    }),
  });
}

export type SubmitResult =
  | { ok: true; recordId: string; termsHash: string; usesTemplate: boolean }
  | { ok: false; errors: FieldErrors }
  | { ok: false; failure: string };

/**
 * Record the organiser's details and acceptance. Returns the record id, which the client then
 * carries into the create transaction and reports back via `linkCompetition`.
 */
export async function submitOnboarding(
  input: OnboardingInput,
  cred: WalletCredential,
): Promise<SubmitResult> {
  const auth = await authenticateOnboarding(cred);
  if (!auth.ok) return { ok: false, failure: auth.reason };

  try {
    // The authenticated address replaces whatever the client sent. Unauthenticated, this action
    // wrote an append-only acceptance row naming any address the caller chose — a forged record
    // of someone agreeing to the Organiser Terms, in the table built so an acceptance could never
    // be rewritten.
    const result = await recordOnboarding({ ...input, acceptedByAddress: auth.address });
    if (!result.ok) return { ok: false, errors: result.errors };
    return {
      ok: true,
      recordId: result.id,
      termsHash: result.termsHash,
      usesTemplate: result.usesTemplate,
    };
  } catch (err) {
    // The message is deliberately generic. A database error can carry connection details, and an
    // organiser-facing form is not where those belong; the real error goes to the server log.
    console.error('onboarding: submit failed', err instanceof Error ? err.message : err);
    return {
      ok: false,
      failure:
        'Your details could not be recorded, so the competition was not created. Nothing was ' +
        'charged and nothing was signed. Please try again, or write to legal@protocolx.io.',
    };
  }
}

export type LinkResult = { ok: true; raffleId: string } | { ok: false; reason: string };

/**
 * Bind a recorded onboarding to the competition it produced, after the chain accepted it.
 *
 * Takes the **transaction digest**, not a competition id. The id and the organiser are then read
 * back from the chain, where `create_raffle_v2` wrote them — see `authenticateRaffleCreation` for
 * why a client-supplied id plus a wallet signature was the wrong shape, and what each half let
 * through.
 *
 * Two checks, and the pair is what makes this safe. The chain says which competition the digest
 * created and who created it; `attachRaffleId` then refuses unless the record was accepted by that
 * same address. Neither alone is sufficient.
 *
 * Failing here is not fatal to the organiser — their competition exists and their acceptance is
 * stored — but it leaves the public disclosure block unable to find the record, so it returns a
 * reason the caller must show rather than a boolean that reads as fine when ignored.
 */
export async function linkCompetition(recordId: string, digest: string): Promise<LinkResult> {
  const auth = await authenticateRaffleCreation(client(), ORIGINAL_PACKAGE_ID, digest);
  if (!auth.ok) {
    console.error('onboarding: link refused', { recordId, digest, reason: auth.reason });
    return { ok: false, reason: auth.reason };
  }

  try {
    // Scoped to the organiser the chain named, so a caller cannot bind a record belonging to
    // someone else and put the wrong organiser on a competition's disclosure block.
    const bound = await attachRaffleId(recordId, auth.raffleId, auth.organiser);
    if (!bound) {
      console.error('onboarding: link matched no record for this organiser', {
        recordId,
        raffleId: auth.raffleId,
      });
      return {
        ok: false,
        reason: 'That competition record does not belong to the wallet that created the competition.',
      };
    }
    return { ok: true, raffleId: auth.raffleId };
  } catch (err) {
    console.error(
      'onboarding: could not attach raffle id — disclosure will show unrecorded',
      { recordId, raffleId: auth.raffleId, error: err instanceof Error ? err.message : err },
    );
    return { ok: false, reason: 'Your competition record could not be linked.' };
  }
}

/** The hash of the Organiser Terms as currently published, shown at the point of acceptance. */
export async function publishedTermsHash(): Promise<string> {
  return currentTermsHash();
}
