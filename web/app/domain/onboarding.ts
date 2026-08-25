// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { isAdmissionExcluded } from '../lib/excluded-jurisdictions';

/**
 * Organiser onboarding — the gate that has to pass before a competition can exist (spec R3).
 *
 * # What this file is for
 *
 * Northlatch's whole legal position on the draw service is that **the organiser is the operator**.
 * That is only true if there *is* an organiser: a named party who declared what they are running,
 * where they are, and accepted responsibility in writing. Without this gate the claim on the
 * competition page is decoration.
 *
 * So validation here is not form politeness. Every rule below corresponds to a sentence in the
 * Organiser Terms that would otherwise be unbacked, and each returns its own message — the spec
 * requires a specific error per missing field, because "invalid input" tells an organiser nothing
 * and tells an auditor less.
 *
 * Pure functions, no I/O: the same rules run in the browser for immediate feedback and again on
 * the server before anything is written. The server call is the one that counts. The database
 * then checks the same invariants a third time in `CHECK` constraints, because a validator can be
 * bypassed by a code path that forgets to call it and a column cannot.
 */

export const COMPETITION_TYPES = [
  'free_entry',
  'skill_based',
  'paid_with_free_alternative',
] as const;

export type CompetitionType = (typeof COMPETITION_TYPES)[number];

export const COMPETITION_TYPE_LABELS: Record<CompetitionType, string> = {
  free_entry: 'Free to enter',
  skill_based: 'Skill-based',
  paid_with_free_alternative: 'Paid entry with a free alternative route',
};

export interface OnboardingInput {
  organiserLegalName: string;
  organiserCountry: string;
  organiserState: string;
  organiserEmail: string;
  competitionType: string;
  prizeDescription: string;
  prizeValueUsd: string;
  organiserTermsUrl: string;
  organiserTermsText: string;
  acceptedTerms: boolean;
  acceptedByAddress: string;
}

/** Field name → message. Empty means valid. */
export type FieldErrors = Partial<Record<keyof OnboardingInput, string>>;

/**
 * USD as integer cents.
 *
 * Rejects anything that is not a plain decimal amount — no thousands separators, no currency
 * symbols, no exponent. A prize value that silently parses "1,000" as 1 is worse than one that
 * refuses it, because the organiser would never see the difference and the disclosure block would
 * publish a wrong figure under their name.
 */
export function parseUsdToCents(raw: string): bigint | null {
  const s = raw.trim();
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  return BigInt(whole ?? '0') * 100n + BigInt(frac.padEnd(2, '0'));
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const COUNTRY = /^[A-Z]{2}$/;
const STATE = /^[A-Z0-9]{2,3}$/;
const ADDRESS = /^0x[0-9a-f]{1,64}$/;

/**
 * Validate an onboarding submission.
 *
 * Returns every problem at once rather than the first: an organiser filling a long form should
 * see all of it, not discover one more failure per submission.
 */
export function validateOnboarding(input: OnboardingInput): FieldErrors {
  const e: FieldErrors = {};

  const name = input.organiserLegalName.trim();
  if (!name) e.organiserLegalName = 'Your legal name is required — it is published on the competition page.';
  else if (name.length < 2 || name.length > 200) e.organiserLegalName = 'Legal name must be between 2 and 200 characters.';

  const country = input.organiserCountry.trim().toUpperCase();
  if (!country) e.organiserCountry = 'Your country is required — it decides which rules apply to you.';
  else if (!COUNTRY.test(country)) e.organiserCountry = 'Country must be a two-letter ISO code, such as GB or RO.';

  const state = input.organiserState.trim().toUpperCase();
  if (country === 'US' && !state) {
    e.organiserState = 'A US organiser must give a state — the excluded list is applied per state.';
  } else if (state && !STATE.test(state)) {
    e.organiserState = 'State must be a two or three character code, such as NY.';
  }

  const email = input.organiserEmail.trim();
  if (!email) e.organiserEmail = 'A contact email is required — entrants and we must be able to reach you.';
  else if (!EMAIL.test(email)) e.organiserEmail = 'That does not look like an email address.';

  if (!input.competitionType) {
    e.competitionType = 'Choose how your competition is structured.';
  } else if (!(COMPETITION_TYPES as readonly string[]).includes(input.competitionType)) {
    // The Organiser Terms warrant one of exactly three lawful shapes. A fourth is not a
    // validation slip, it is a competition we will not host.
    e.competitionType =
      'That competition type is not supported. It must be free to enter, skill-based, or paid entry with a free alternative route.';
  }

  const prize = input.prizeDescription.trim();
  if (!prize) e.prizeDescription = 'Describe the prize — this is published and entrants rely on it.';
  else if (prize.length < 2 || prize.length > 2000) e.prizeDescription = 'Prize description must be between 2 and 2000 characters.';

  if (!input.prizeValueUsd.trim()) {
    e.prizeValueUsd = 'State the prize value in USD.';
  } else if (parseUsdToCents(input.prizeValueUsd) === null) {
    e.prizeValueUsd = 'Prize value must be a plain amount in USD, such as 2500 or 2500.00.';
  }

  // Terms are required — either the organiser's own, or the template, explicitly.
  const url = input.organiserTermsUrl.trim();
  const text = input.organiserTermsText.trim();
  if (url) {
    let ok = false;
    try {
      const u = new URL(url);
      ok = u.protocol === 'https:';
    } catch {
      ok = false;
    }
    if (!ok) e.organiserTermsUrl = 'Terms URL must be a full https:// address.';
  } else if (text && text.length < 50) {
    e.organiserTermsText = 'Pasted terms look too short to be complete.';
  }

  if (!input.acceptedTerms) {
    e.acceptedTerms = 'You must accept the Organiser Terms to create a competition.';
  }

  const addr = input.acceptedByAddress.trim().toLowerCase();
  if (!addr) e.acceptedByAddress = 'Connect the wallet that will create the competition.';
  else if (!ADDRESS.test(addr)) e.acceptedByAddress = 'That is not a valid Sui address.';

  // Screening comes last so an excluded organiser still sees every other problem too — being
  // refused should not also mean being told one thing at a time.
  //
  // ⚠️ This screens on `all` scope only, via `isAdmissionExcluded`, and the distinction is
  // load-bearing. It previously used `exclusionFor(...) !== null`, which refuses `paid` scope too
  // — and `GB` is `paid`-scoped, so **every UK organiser was refused** by the gate that exists to
  // admit them (D-135: "expected mostly UK"). The scopes govern where a *participant* is; whether
  // a *business registered* somewhere may promote turns on that business's own licence, which is
  // what the admission review checks. See `isAdmissionExcluded` for the full reasoning.
  //
  // Participants in `paid` territories are still refused paid entry by the middleware. That gate
  // is untouched and must stay as it is.
  if (!e.organiserCountry && !e.organiserState) {
    if (isAdmissionExcluded(country, state || null)) {
      e.organiserCountry =
        'Competitions cannot be created from this jurisdiction. See Excluded Jurisdictions.';
    }
  }

  return e;
}

export function hasErrors(e: FieldErrors): boolean {
  return Object.keys(e).length > 0;
}

/**
 * Whether the Participant Terms template governs, because the organiser supplied nothing of
 * their own. The organiser is told this in the form, before accepting — the Organiser Terms
 * §3(f) require them to publish terms, and silently substituting a template without saying so
 * would leave them warranting a document they had never read.
 */
export function usesTemplateTerms(input: Pick<OnboardingInput, 'organiserTermsUrl' | 'organiserTermsText'>): boolean {
  return !input.organiserTermsUrl.trim() && !input.organiserTermsText.trim();
}
