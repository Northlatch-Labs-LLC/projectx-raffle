// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude

/**
 * The challenges both sides of wallet authentication must agree on, byte for byte.
 *
 * Deliberately in its own module with **no** `server-only` marker and no imports: the browser
 * builds the message to sign, the server rebuilds it to verify, and a single definition is what
 * stops the two drifting. `admin-auth.ts` — which does carry `server-only`, because it holds the
 * verification and the chain read — imports from here rather than redeclaring it.
 *
 * If these ever disagree by one character, verification fails. That is the correct outcome and
 * must never be made lenient: a verifier that tolerates a near-match is verifying nothing.
 *
 * # Two purposes, and why they are not one
 *
 * A reviewer signs to read the queue. An applicant signs to prove the wallet they are applying
 * for is theirs. Sharing a message between the two would mean a signature captured from one
 * context is replayable in the other, so the purpose is part of the signed bytes rather than a
 * parameter beside them.
 */

const ADMIN_PREFIX = 'ProjectX draws — admin review queue\n';
const APPLICANT_PREFIX = 'ProjectX draws — organiser application\n';
const ONBOARDING_PREFIX = 'ProjectX draws — competition record\n';

/**
 * The exact bytes an admin signs to read or act on the review queue.
 *
 * The purpose line is included on purpose. A bare nonce is something the holder cannot interpret
 * in their wallet, and signing opaque bytes is the habit that makes phishing work — an approver
 * should be able to read what they are agreeing to before they agree to it.
 */
export function challengeMessage(address: string, issuedAtMs: number): string {
  return `${ADMIN_PREFIX}Address: ${address.trim().toLowerCase()}\nIssued: ${issuedAtMs}\n`;
}

/**
 * The exact bytes an applicant signs to submit or read their own application.
 *
 * Without this, both applicant actions took a bare address from the client and believed it. That
 * is two holes rather than one: on the write side an attacker could occupy someone else's address
 * with a `pending` row, and the partial unique index would then lock the real owner out of
 * applying at all; on the read side, anyone who knew an on-chain address could retrieve the
 * entity's registered legal name and any refusal note written about them.
 */
export function applicantChallengeMessage(address: string, issuedAtMs: number): string {
  return `${APPLICANT_PREFIX}Address: ${address.trim().toLowerCase()}\nIssued: ${issuedAtMs}\n`;
}

/**
 * The bytes an organiser signs to write the record behind a competition they are creating.
 *
 * A third purpose rather than a reuse of the applicant one: that signature is produced on a public
 * form by anyone, and replaying it here would let an applicant write competition records. Purposes
 * are part of the signed bytes precisely so a signature cannot cross contexts.
 */
export function onboardingChallengeMessage(address: string, issuedAtMs: number): string {
  return `${ONBOARDING_PREFIX}Address: ${address.trim().toLowerCase()}\nIssued: ${issuedAtMs}\n`;
}

export interface WalletCredential {
  address: string;
  issuedAtMs: number;
  /** base64 serialised signature, as returned by `signPersonalMessage`. */
  signature: string;
}

/** Retained name for the reviewer's credential; the shape is the same for both purposes. */
export type AdminCredential = WalletCredential;

/**
 * How long a signed challenge remains usable. Short: it is a credential, not a session.
 *
 * Five minutes is deliberately shorter than the review it authorises, which is why every
 * privileged action signs its own challenge immediately before running rather than reusing one
 * from sign-in. A reviewer looking a company up on an external register routinely takes longer
 * than this, and the first version discarded their typed read-back when the credential aged out.
 */
export const CHALLENGE_WINDOW_MS = 5 * 60 * 1000;
