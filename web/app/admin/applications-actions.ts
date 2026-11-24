// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
'use server';

import { SuiClient, SuiHTTPTransport } from '@mysten/sui/client';

import { ORIGINAL_PACKAGE_ID, RPC_ABSOLUTE } from '../chain/deployments';
import { authenticateAdmin, type AdminCredential } from '../lib/admin-auth';
import {
  listApplications,
  readBackMatches,
  markApproved,
  markRejected,
  markRevoked,
  type ApplicationRecord,
} from '../lib/application-repo';

/**
 * The review queue's server actions. Every one of them authenticates first.
 *
 * # Why authentication lives here and not in the page
 *
 * `/admin` renders on the capability the connected wallet holds, which is the right thing for a
 * page whose other buttons are Move calls — the contract refuses an unauthorised caller no matter
 * what the UI shows. These actions are different: they read and write a database, and a server
 * action is a public endpoint. The browser check decides what is *displayed*; `authenticateAdmin`
 * decides what is *served*.
 *
 * Every action takes the credential explicitly rather than reading an ambient session. There is no
 * session to get wrong, no cookie to forget to check, and the type system will not let a new
 * action be added without one.
 */

/**
 * A client with a bounded timeout.
 *
 * It speaks JSON-RPC to this app's own bridge (`app/api/rpc`, the absolute URL so Node's fetch
 * can parse it), which answers from Sui's official GraphQL endpoint — the endpoint decision
 * recorded in `chain/deployments.ts`. The default transport waits indefinitely; every action here
 * performs a chain read *inside* the authentication path, so a stalled endpoint would hang the
 * reviewer's request rather than refusing it. Ten seconds is far longer than a healthy
 * `getOwnedObjects` and far shorter than a reviewer's patience.
 */
const RPC_TIMEOUT_MS = 10_000;

function client(): SuiClient {
  return new SuiClient({
    transport: new SuiHTTPTransport({
      url: RPC_ABSOLUTE,
      // The transport exposes no `timeout` option, so the bound goes where it actually belongs:
      // the fetch it performs. `AbortSignal.any` preserves the caller's own signal rather than
      // replacing it, so a cancelled request stays cancelled instead of waiting out the timeout.
      fetch: (input, init) => {
        const bound = AbortSignal.timeout(RPC_TIMEOUT_MS);
        const signal = init?.signal ? AbortSignal.any([init.signal, bound]) : bound;
        return fetch(input, { ...init, signal });
      },
    }),
  });
}

/**
 * What the browser is allowed to see.
 *
 * `registrationNumber` is deliberately absent. It is the value the reviewer must obtain from the
 * register, so sending it to the client — even unrendered — defeats the control: it is readable
 * from the network response and from devtools. The reviewer gets the legal name, the register and
 * the jurisdiction, which is what they need to FIND the company.
 */
export type ApplicationSummary = Omit<ApplicationRecord, 'registrationNumber'>;

function summarise(r: ApplicationRecord): ApplicationSummary {
  const { registrationNumber: _withheld, ...rest } = r;
  return rest;
}

export type QueueResult =
  | { ok: true; applications: ApplicationSummary[] }
  | { ok: false; reason: string };

export type ActionResult = { ok: true } | { ok: false; reason: string };

/**
 * The applications awaiting a decision, plus recent outcomes for context.
 *
 * Throws are converted to a refusal rather than an empty list. An empty queue and an unreachable
 * database look identical to a reviewer, and one of them means "nobody is waiting" while the other
 * means "you cannot see who is waiting".
 */
export async function reviewQueue(cred: AdminCredential): Promise<QueueResult> {
  const auth = await authenticateAdmin(client(), ORIGINAL_PACKAGE_ID, cred);
  if (!auth.ok) return { ok: false, reason: auth.reason };

  try {
    const applications = (await listApplications()).map(summarise);
    return { ok: true, applications };
  } catch (err) {
    console.error('admin: queue read failed', err instanceof Error ? err.message : err);
    return { ok: false, reason: 'The application store could not be read. Nothing was changed.' };
  }
}

/**
 * Record an approval **after** `allow_organiser` has executed on chain.
 *
 * The digest is required, and the ordering is the whole design: the chain grants, this records.
 * Reversed, a failed transaction would leave a row claiming someone may create competitions while
 * the contract refuses them — the one lie this record must not be able to tell. See the header of
 * `db/002-organiser-applications.sql`.
 */
export async function recordApproval(
  cred: AdminCredential,
  applicationId: string,
  txDigest: string,
  readBack: string,
): Promise<ActionResult> {
  const auth = await authenticateAdmin(client(), ORIGINAL_PACKAGE_ID, cred);
  if (!auth.ok) return { ok: false, reason: auth.reason };

  if (!txDigest?.trim()) {
    return { ok: false, reason: 'No transaction digest — the approval was not recorded.' };
  }

  // Re-checked here even though `verifyReadBack` already gated the transaction. That call is a
  // convenience for the interface; this one is the gate. Without it a caller could invoke this
  // action directly with any digest and no read-back at all.
  if (!(await readBackMatches(applicationId, readBack))) {
    return {
      ok: false,
      reason:
        'The registration number does not match this application, so the approval was not ' +
        'recorded. If the chain transaction already executed, revoke it and start again.',
    };
  }

  try {
    const changed = await markApproved(applicationId, txDigest, auth.address);
    if (!changed) {
      return {
        ok: false,
        reason:
          'The application was not awaiting review, so nothing was recorded. The chain approval ' +
          'still stands — reload the queue to see its current state.',
      };
    }
    return { ok: true };
  } catch (err) {
    console.error('admin: approval record failed', err instanceof Error ? err.message : err);
    return {
      ok: false,
      reason:
        'The organiser was approved on chain but the record could not be written. They can create ' +
        'competitions; the queue will look stale until this is retried.',
    };
  }
}

/**
 * Does the reviewer's typed number match the register entry on file?
 *
 * Called BEFORE the chain transaction, so a mismatch never becomes an on-chain grant. Returns
 * only a yes or no — never the stored number, which is the whole reason this lives on the server.
 */
export async function verifyReadBack(
  cred: AdminCredential,
  applicationId: string,
  readBack: string,
): Promise<{ ok: true; matches: boolean } | { ok: false; reason: string }> {
  const auth = await authenticateAdmin(client(), ORIGINAL_PACKAGE_ID, cred);
  if (!auth.ok) return { ok: false, reason: auth.reason };
  try {
    return { ok: true, matches: await readBackMatches(applicationId, readBack) };
  } catch (err) {
    console.error('admin: read-back check failed', err instanceof Error ? err.message : err);
    return { ok: false, reason: 'Could not check the registration number. Nothing was changed.' };
  }
}

/** Refuse an application. The note is mandatory and is shown to the applicant. */
export async function rejectApplication(
  cred: AdminCredential,
  applicationId: string,
  note: string,
): Promise<ActionResult> {
  const auth = await authenticateAdmin(client(), ORIGINAL_PACKAGE_ID, cred);
  if (!auth.ok) return { ok: false, reason: auth.reason };

  if (!note?.trim()) {
    return { ok: false, reason: 'Give a reason. It is shown to the applicant and kept on the record.' };
  }

  try {
    const changed = await markRejected(applicationId, note, auth.address);
    if (!changed) return { ok: false, reason: 'That application was no longer awaiting review.' };
    return { ok: true };
  } catch (err) {
    console.error('admin: rejection failed', err instanceof Error ? err.message : err);
    return { ok: false, reason: 'The decision could not be recorded. Nothing was changed.' };
  }
}

/**
 * Record a revocation **after** `revoke_organiser` has executed on chain.
 *
 * Revocation stops the organiser starting anything new and touches no competition that already
 * exists — entrants have paid into those, and a power able to strand their funds would be worse
 * than the one it controls. That scoping is the contract's, and this record does not widen it.
 */
export async function recordRevocation(
  cred: AdminCredential,
  applicationId: string,
  note: string,
): Promise<ActionResult> {
  const auth = await authenticateAdmin(client(), ORIGINAL_PACKAGE_ID, cred);
  if (!auth.ok) return { ok: false, reason: auth.reason };

  if (!note?.trim()) {
    return { ok: false, reason: 'Give a reason for withdrawing approval. It is kept on the record.' };
  }

  try {
    const changed = await markRevoked(applicationId, note, auth.address);
    if (!changed) return { ok: false, reason: 'That application was not in an approved state.' };
    return { ok: true };
  } catch (err) {
    console.error('admin: revocation record failed', err instanceof Error ? err.message : err);
    return {
      ok: false,
      reason:
        'Approval was withdrawn on chain but the record could not be updated. The organiser cannot ' +
        'create anything new; the queue will look stale until this is retried.',
    };
  }
}
