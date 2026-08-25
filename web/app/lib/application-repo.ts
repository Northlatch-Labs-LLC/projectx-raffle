// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import 'server-only';

import { withClient } from './db';
import { currentTermsHash } from './onboarding-repo';
import {
  validateApplication,
  hasApplicationErrors,
  type ApplicationInput,
  type ApplicationErrors,
  type ApplicationStatus,
} from '../domain/application';

/**
 * Reads and writes organiser applications — the admission record behind the on-chain allowlist.
 *
 * Every write re-runs `validateApplication` here. The browser runs the same rules for feedback,
 * but the browser is the party being screened, so a check that only exists there is a suggestion.
 * The database's `CHECK` constraints are a third line behind this one, for the case where a future
 * code path forgets to come through here at all.
 */

export interface ApplicationRecord {
  id: string;
  walletAddress: string;
  organiserLegalName: string;
  registerName: string;
  registrationNumber: string;
  organiserCountry: string;
  organiserState: string | null;
  contactName: string;
  organiserEmail: string;
  websiteUrl: string | null;
  intendedCompetitionType: string;
  termsHash: string;
  acceptedAt: string;
  status: ApplicationStatus;
  reviewedAt: string | null;
  reviewedNote: string | null;
  approvalTxDigest: string | null;
  reviewedByAddress: string | null;
  createdAt: string;
}

export type SubmitApplicationResult =
  | { ok: true; id: string; termsHash: string }
  | { ok: false; errors: ApplicationErrors }
  | { ok: false; conflict: 'pending' | 'approved' };

function toRecord(r: Record<string, unknown>): ApplicationRecord {
  return {
    id: String(r.id),
    walletAddress: String(r.wallet_address),
    organiserLegalName: String(r.organiser_legal_name),
    registerName: String(r.register_name),
    registrationNumber: String(r.registration_number),
    organiserCountry: String(r.organiser_country),
    organiserState: (r.organiser_state as string | null) ?? null,
    contactName: String(r.contact_name),
    organiserEmail: String(r.organiser_email),
    websiteUrl: (r.website_url as string | null) ?? null,
    intendedCompetitionType: String(r.intended_competition_type),
    termsHash: String(r.terms_hash),
    acceptedAt: new Date(r.accepted_at as string).toISOString(),
    status: r.status as ApplicationStatus,
    reviewedAt: r.reviewed_at ? new Date(r.reviewed_at as string).toISOString() : null,
    reviewedNote: (r.reviewed_note as string | null) ?? null,
    approvalTxDigest: (r.approval_tx_digest as string | null) ?? null,
    reviewedByAddress: (r.reviewed_by_address as string | null) ?? null,
    createdAt: new Date(r.created_at as string).toISOString(),
  };
}

/**
 * Record an application. Writes nothing to the chain — that happens only when a human approves.
 *
 * A wallet that already has a pending or approved application is refused with a `conflict` rather
 * than an error string, so the form can say which of the two it is. Re-applying after a rejection
 * or a withdrawal is allowed: a permanent lockout on one refusal is not a policy anyone chose, and
 * the partial unique indexes in `002` are what permit it.
 */
export async function submitApplication(input: ApplicationInput): Promise<SubmitApplicationResult> {
  const errors = validateApplication(input);
  if (hasApplicationErrors(errors)) return { ok: false, errors };

  const termsHash = currentTermsHash();
  const address = input.walletAddress.trim().toLowerCase();
  const country = input.organiserCountry.trim().toUpperCase();
  const state = input.organiserState.trim().toUpperCase() || null;

  return withClient(async (c) => {
    // Both inserts, or neither.
    //
    // Without this the acceptance row could land while the application row failed, leaving an
    // append-only record of someone agreeing to terms for an application that does not exist —
    // and the conflict check below would be read on a connection that could see a half-written
    // state. `recordOnboarding` in 001 already does this; the omission here was inconsistency,
    // not a decision.
    await c.query('BEGIN');
    try {
    const open = await c.query<{ status: string }>(
      `SELECT status FROM organiser_applications
        WHERE wallet_address = $1 AND status IN ('pending','approved')
        LIMIT 1`,
      [address],
    );
    const existing = open.rows[0]?.status;
    if (existing === 'pending' || existing === 'approved') {
      await c.query('ROLLBACK');
      return { ok: false as const, conflict: existing };
    }

    const inserted = await c.query<{ id: string }>(
      `INSERT INTO organiser_applications
         (wallet_address, organiser_legal_name, register_name, registration_number,
          organiser_country, organiser_state, contact_name, organiser_email, website_url,
          intended_competition_type, terms_hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING id`,
      [
        address,
        input.organiserLegalName.trim(),
        input.registerName.trim(),
        input.registrationNumber.trim(),
        country,
        state,
        input.contactName.trim(),
        input.organiserEmail.trim(),
        input.websiteUrl.trim() || null,
        input.intendedCompetitionType,
        termsHash,
      ],
    );

    // The acceptance is also written to the append-only table `001` created, so an organiser's
    // agreement to a specific set of bytes survives any later correction to the application row.
    await c.query(
      `INSERT INTO organiser_acceptances
         (organiser_email, organiser_legal_name, accepted_by_address, terms_hash)
       VALUES ($1,$2,$3,$4)`,
      [input.organiserEmail.trim(), input.organiserLegalName.trim(), address, termsHash],
    );

      const id = inserted.rows[0]?.id;
      if (!id) throw new Error('insert returned no id');
      await c.query('COMMIT');
      return { ok: true as const, id, termsHash };
    } catch (err) {
      await c.query('ROLLBACK');
      throw err;
    }
  });
}

/**
 * The applications an approver needs to see, newest first.
 *
 * Throws rather than returning `[]` when the database is unreachable. This is the opposite of
 * `recordForRaffle`, and deliberately so: an empty public disclosure block degrades gracefully,
 * whereas an empty review queue would tell an approver there is nothing waiting when there may be
 * a queue of applicants. Silence is the wrong failure mode for a control surface.
 */
export async function listApplications(status?: ApplicationStatus): Promise<ApplicationRecord[]> {
  return withClient(async (c) => {
    const res = status
      ? await c.query(
          `SELECT * FROM organiser_applications WHERE status = $1 ORDER BY created_at DESC LIMIT 200`,
          [status],
        )
      : await c.query(`SELECT * FROM organiser_applications ORDER BY created_at DESC LIMIT 200`);
    return res.rows.map(toRecord);
  });
}

/** The live application for one wallet, so the organiser console can show its own state. */
export async function applicationForWallet(address: string): Promise<ApplicationRecord | null> {
  const addr = address.trim().toLowerCase();
  if (!/^0x[0-9a-f]{1,64}$/.test(addr)) return null;
  return withClient(async (c) => {
    const res = await c.query(
      `SELECT * FROM organiser_applications
        WHERE wallet_address = $1
        ORDER BY (status = 'approved') DESC, (status = 'pending') DESC, created_at DESC
        LIMIT 1`,
      [addr],
    );
    const row = res.rows[0];
    return row ? toRecord(row) : null;
  });
}

/**
 * Record that an application was approved, after `allow_organiser` has executed.
 *
 * The digest is required by the column constraint and by this signature, because it is what makes
 * the row checkable against the chain. Called only after the transaction succeeded — see the
 * ordering note at the top of `002`.
 */
export async function markApproved(
  id: string,
  txDigest: string,
  reviewedBy: string,
): Promise<boolean> {
  const digest = txDigest.trim();
  if (!digest) return false;
  return withClient(async (c) => {
    const res = await c.query(
      `UPDATE organiser_applications
          SET status = 'approved', reviewed_at = now(), approval_tx_digest = $2,
              reviewed_by_address = $3
        WHERE id = $1 AND status = 'pending'`,
      [id, digest, reviewedBy.trim().toLowerCase()],
    );
    return (res.rowCount ?? 0) > 0;
  });
}

/** Refuse an application. The note is mandatory — the applicant is told, and a refusal with no
 *  reason cannot be reviewed later by anyone, including the person who made it. */
export async function markRejected(
  id: string,
  note: string,
  reviewedBy: string,
): Promise<boolean> {
  const reason = note.trim();
  if (!reason) return false;
  return withClient(async (c) => {
    const res = await c.query(
      `UPDATE organiser_applications
          SET status = 'rejected', reviewed_at = now(), reviewed_note = $2,
              reviewed_by_address = $3
        WHERE id = $1 AND status = 'pending'`,
      [id, reason, reviewedBy.trim().toLowerCase()],
    );
    return (res.rowCount ?? 0) > 0;
  });
}

/**
 * Record that an approval was revoked on chain.
 *
 * Mirrors `revoke_organiser`, which scopes revocation to *creation only* — entrants have already
 * paid into anything the organiser started, and a revocation able to strand their funds would be
 * a worse power than the one it controls. Nothing here touches a competition.
 */
export async function markRevoked(
  id: string,
  note: string,
  reviewedBy: string,
): Promise<boolean> {
  const reason = note.trim();
  if (!reason) return false;
  return withClient(async (c) => {
    // `withdrawn`, not `rejected`. They are different events and conflating them loses the
    // distinction between "we never admitted this organiser" and "we admitted them and later
    // withdrew it" — which is exactly the question anyone auditing an admission will ask.
    //
    // The approval digest is cleared with it. Leaving it would satisfy
    // `app_approved_requires_digest` for a row that is no longer approved, and leave a record
    // pointing at a transaction that has since been reversed on chain.
    const res = await c.query(
      `UPDATE organiser_applications
          SET status = 'withdrawn', reviewed_at = now(), reviewed_note = $2,
              reviewed_by_address = $3, approval_tx_digest = NULL
        WHERE id = $1 AND status = 'approved'`,
      [id, reason, reviewedBy.trim().toLowerCase()],
    );
    return (res.rowCount ?? 0) > 0;
  });
}

/**
 * Does the typed read-back match the registration number on file?
 *
 * The comparison happens HERE and nowhere else. The first version compared in the browser against
 * a value the queue had sent it, which meant the number sat in the network response and in React
 * devtools — removing it from the rendered card hid it from the page, not from the reviewer. And
 * `recordApproval` never saw the read-back at all, so an approval could be recorded with none.
 *
 * The number is not a secret — company registers are public, and that is rather the point. This
 * control is not about secrecy, it is about making the reviewer consult the register. Comparing
 * server-side is what makes that unavoidable instead of merely encouraged.
 *
 * Whitespace and case are normalised: registers print `SC123456` while people type `sc 123456`,
 * and refusing that would push reviewers back toward copy-paste — the habit this exists to break.
 */
export async function readBackMatches(id: string, typed: string): Promise<boolean> {
  const norm = (v: string) => v.replace(/\s+/g, '').toUpperCase();
  const candidate = norm(typed ?? '');
  if (!candidate) return false;
  return withClient(async (c) => {
    const res = await c.query<{ registration_number: string }>(
      `SELECT registration_number FROM organiser_applications WHERE id = $1 LIMIT 1`,
      [id],
    );
    const stored = res.rows[0]?.registration_number;
    return stored !== undefined && norm(stored) === candidate;
  });
}
