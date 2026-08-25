// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use server';

import { submitApplication, applicationForWallet } from '../../lib/application-repo';
import { currentTermsHash } from '../../lib/onboarding-repo';
import { authenticateWallet } from '../../lib/admin-auth';
import type { WalletCredential } from '../../lib/admin-challenge';
import type { ApplicationInput, ApplicationErrors } from '../../domain/application';

/**
 * Server actions for organiser admission (the apply step).
 *
 * These are reachable by anyone — that is the point of the route, since an applicant has no
 * capability and no approval. What they are *not* is anonymous: both actions require a signature
 * proving the caller controls the wallet address being acted on.
 *
 * # Why that signature is not optional
 *
 * The first version took the address from the client and believed it, which was two holes at once.
 * An attacker could file an application naming someone else's wallet, and because only one
 * `pending` row per wallet is permitted, the real owner would then be unable to apply at all. And
 * `myApplication` would hand an entity's registered legal name and any refusal note to anyone who
 * knew an on-chain address — which is public information by construction.
 *
 * The address in `ApplicationInput` is now ignored entirely; the authenticated address is
 * substituted server-side, so the two can never disagree.
 */

export type ApplyResult =
  | { ok: true; id: string; termsHash: string }
  | { ok: false; errors: ApplicationErrors }
  | { ok: false; failure: string };

export async function applyAsOrganiser(
  input: ApplicationInput,
  cred: WalletCredential,
): Promise<ApplyResult> {
  const auth = await authenticateWallet(cred);
  if (!auth.ok) return { ok: false, failure: auth.reason };

  try {
    // The authenticated address wins over whatever the client sent. Validation then runs against
    // the address that was actually proven, so a mismatch cannot be smuggled past the check by
    // signing for one wallet and submitting another.
    const result = await submitApplication({ ...input, walletAddress: auth.address });

    if (result.ok) return { ok: true, id: result.id, termsHash: result.termsHash };

    if ('conflict' in result) {
      return {
        ok: false,
        failure:
          result.conflict === 'pending'
            ? 'This wallet already has an application awaiting review. We will email you the outcome — there is no need to apply again.'
            : 'This wallet is already approved. Go to the organiser console to create a competition.',
      };
    }

    return { ok: false, errors: result.errors };
  } catch (err) {
    // Generic on purpose. A database error can carry connection details, and an applicant-facing
    // form is not where those belong; the real error goes to the server log.
    console.error('application: submit failed', err instanceof Error ? err.message : err);
    return {
      ok: false,
      failure:
        'Your application could not be recorded. Nothing was submitted and nothing was signed. ' +
        'Please try again, or write to contact@projectxprotocol.dev.',
    };
  }
}

export interface ApplicationStateView {
  status: 'none' | 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'unknown' | 'unauthorised';
  organiserLegalName: string | null;
  reviewedNote: string | null;
  submittedAt: string | null;
}

/**
 * What an applicant is allowed to learn about their own application.
 *
 * Requires proof of the wallet, then returns only the fields that wallet's owner submitted or is
 * entitled to. It does not echo the record back wholesale.
 *
 * `unknown` on failure rather than `none`: telling an applicant "you have not applied" when the
 * database is simply unreachable invites a duplicate application, which the unique index then
 * refuses in a way that reads as a bug.
 */
export async function myApplication(cred: WalletCredential): Promise<ApplicationStateView> {
  const empty = { organiserLegalName: null, reviewedNote: null, submittedAt: null };
  const auth = await authenticateWallet(cred);
  if (!auth.ok) return { status: 'unauthorised', ...empty };

  try {
    const rec = await applicationForWallet(auth.address);
    if (!rec) return { status: 'none', ...empty };
    return {
      status: rec.status,
      organiserLegalName: rec.organiserLegalName,
      reviewedNote:
        rec.status === 'rejected' || rec.status === 'withdrawn' ? rec.reviewedNote : null,
      submittedAt: rec.createdAt,
    };
  } catch (err) {
    console.error('application: state lookup failed', err instanceof Error ? err.message : err);
    return { status: 'unknown', ...empty };
  }
}

/** The hash of the Organiser Terms as currently published, shown at the point of acceptance. */
export async function applicationTermsHash(): Promise<string> {
  return currentTermsHash();
}
