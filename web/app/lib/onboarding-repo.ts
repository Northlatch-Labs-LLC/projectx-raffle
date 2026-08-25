// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import 'server-only';

import { createHash } from 'node:crypto';

import { withClient } from './db';
import { readLegalDoc } from './legal-doc';
import {
  validateOnboarding,
  parseUsdToCents,
  hasErrors,
  usesTemplateTerms,
  type OnboardingInput,
  type FieldErrors,
  type CompetitionType,
} from '../domain/onboarding';

/**
 * Writes and reads the organiser onboarding records (spec R3, R4, R6).
 *
 * Every write re-runs `validateOnboarding` server-side. The browser runs the same rules for
 * feedback, but the browser is the party being screened — a check that only exists there is a
 * suggestion. This is the copy that decides, and the database's `CHECK` constraints are a third
 * line behind it for the case where a future code path forgets to come through here.
 */

/**
 * SHA-256 of the exact Organiser Terms as published right now.
 *
 * This is what makes an acceptance record mean something. If the document is edited later, an
 * acceptance still names the bytes that were actually agreed to, and any dispute is settled by
 * re-hashing the published file rather than by argument about which wording was live in August.
 *
 * Computed from the same file the page renders, so the hash cannot describe a document the
 * organiser was never shown.
 */
export function currentTermsHash(): string {
  return createHash('sha256').update(readLegalDoc('organiser-terms'), 'utf8').digest('hex');
}

export interface OnboardingRecord {
  id: string;
  raffleId: string | null;
  organiserLegalName: string;
  organiserCountry: string;
  organiserState: string | null;
  organiserEmail: string;
  competitionType: CompetitionType;
  prizeDescription: string;
  prizeValueUsdCents: string;
  organiserTermsUrl: string | null;
  usesTemplate: boolean;
  termsHash: string;
  acceptedAt: string;
  delistedAt: string | null;
}

export type RecordResult =
  | { ok: true; id: string; termsHash: string; usesTemplate: boolean }
  | { ok: false; errors: FieldErrors };

/**
 * Record an organiser's onboarding. Must succeed before a competition is created on chain.
 *
 * The row is written *first*, without a `raffle_id`, and the id is attached afterwards by
 * `attachRaffleId`. That order is deliberate: if it were reversed, a competition could exist on
 * chain with no organiser record behind it whenever the write failed — and an unbacked
 * competition is precisely the state this gate exists to make impossible. A record with no
 * competition is harmless by comparison; it is an abandoned draft.
 */
export async function recordOnboarding(input: OnboardingInput): Promise<RecordResult> {
  const errors = validateOnboarding(input);
  if (hasErrors(errors)) return { ok: false, errors };

  const cents = parseUsdToCents(input.prizeValueUsd);
  if (cents === null) return { ok: false, errors: { prizeValueUsd: 'Prize value could not be read.' } };

  const termsHash = currentTermsHash();
  const template = usesTemplateTerms(input);
  const country = input.organiserCountry.trim().toUpperCase();
  const state = input.organiserState.trim().toUpperCase() || null;
  const address = input.acceptedByAddress.trim().toLowerCase();

  return withClient(async (c) => {
    await c.query('BEGIN');
    try {
      const inserted = await c.query<{ id: string }>(
        `INSERT INTO organiser_competitions
           (organiser_legal_name, organiser_country, organiser_state, organiser_email,
            competition_type, prize_description, prize_value_usd_cents,
            organiser_terms_url, organiser_terms_text, terms_hash, accepted_by_address)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING id`,
        [
          input.organiserLegalName.trim(),
          country,
          state,
          input.organiserEmail.trim(),
          input.competitionType,
          input.prizeDescription.trim(),
          cents.toString(),
          input.organiserTermsUrl.trim() || null,
          input.organiserTermsText.trim() || null,
          termsHash,
          address,
        ],
      );

      // The immutable half. Kept in its own table so a later correction to the competition row
      // can never rewrite what someone actually agreed to.
      await c.query(
        `INSERT INTO organiser_acceptances
           (organiser_email, organiser_legal_name, accepted_by_address, terms_hash)
         VALUES ($1,$2,$3,$4)`,
        [input.organiserEmail.trim(), input.organiserLegalName.trim(), address, termsHash],
      );

      await c.query('COMMIT');
      const id = inserted.rows[0]?.id;
      if (!id) throw new Error('insert returned no id');
      return { ok: true as const, id, termsHash, usesTemplate: template };
    } catch (err) {
      await c.query('ROLLBACK');
      throw err;
    }
  });
}

/**
 * Bind a record to the competition it produced, once the chain transaction has succeeded.
 *
 * Scoped to the address that accepted the terms on that record. Unscoped — as this was until
 * 25 Aug 2026 — any caller could attach any record to any raffle, and the competition page would
 * then publish the wrong organiser under a disclosure block whose entire purpose is to name the
 * party accountable for the draw. That is worse than a missing record, which at least says so.
 *
 * Returns whether a row was bound, so a caller can tell "not yours" from "already bound".
 */
export async function attachRaffleId(
  recordId: string,
  raffleId: string,
  acceptedByAddress: string,
): Promise<boolean> {
  return withClient(async (c) => {
    const res = await c.query(
      `UPDATE organiser_competitions
          SET raffle_id = $2
        WHERE id = $1 AND raffle_id IS NULL AND accepted_by_address = $3`,
      [recordId, raffleId, acceptedByAddress.trim().toLowerCase()],
    );
    return (res.rowCount ?? 0) > 0;
  });
}

function toRecord(r: Record<string, unknown>): OnboardingRecord {
  return {
    id: String(r.id),
    raffleId: (r.raffle_id as string | null) ?? null,
    organiserLegalName: String(r.organiser_legal_name),
    organiserCountry: String(r.organiser_country),
    organiserState: (r.organiser_state as string | null) ?? null,
    organiserEmail: String(r.organiser_email),
    competitionType: r.competition_type as CompetitionType,
    prizeDescription: String(r.prize_description),
    prizeValueUsdCents: String(r.prize_value_usd_cents),
    organiserTermsUrl: (r.organiser_terms_url as string | null) ?? null,
    usesTemplate: !r.organiser_terms_url && !r.organiser_terms_text,
    termsHash: String(r.terms_hash),
    acceptedAt: new Date(r.accepted_at as string).toISOString(),
    delistedAt: r.delisted_at ? new Date(r.delisted_at as string).toISOString() : null,
  };
}

/**
 * The record behind a competition, for the public disclosure block (R4).
 *
 * Returns `null` rather than throwing when the database is unreachable or the competition predates
 * onboarding. The competition page must still render in both cases — it shows what the chain holds
 * and says plainly that the rest is not recorded. A disclosure block that takes the page down when
 * a database blips is worse than one that admits a gap.
 */
export async function recordForRaffle(raffleId: string): Promise<OnboardingRecord | null> {
  try {
    return await withClient(async (c) => {
      const res = await c.query(
        `SELECT * FROM organiser_competitions WHERE raffle_id = $1 LIMIT 1`,
        [raffleId],
      );
      const row = res.rows[0];
      return row ? toRecord(row) : null;
    });
  } catch (err) {
    console.error('onboarding: record lookup failed', err instanceof Error ? err.message : err);
    return null;
  }
}

/** Delist a competition from the interface (R6). On-chain state is untouched, by design. */
export async function delistCompetition(raffleId: string, reason: string): Promise<boolean> {
  const trimmed = reason.trim();
  if (!trimmed) return false;
  return withClient(async (c) => {
    const res = await c.query(
      `UPDATE organiser_competitions
          SET delisted_at = now(), delisted_reason = $2
        WHERE raffle_id = $1 AND delisted_at IS NULL`,
      [raffleId, trimmed],
    );
    return (res.rowCount ?? 0) > 0;
  });
}
