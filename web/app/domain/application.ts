// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { isAdmissionExcluded } from '../lib/excluded-jurisdictions';
import { COMPETITION_TYPES } from './onboarding';

/**
 * Organiser applications — admission, which is a different question from onboarding.
 *
 * # Why this is not `onboarding.ts`
 *
 * `onboarding.ts` screens a *competition*: what is being run, what the prize is, who is
 * accountable for that draw. It runs on the way to `create_raffle_v2`, which aborts unless the
 * address is already admitted.
 *
 * This screens a *business*: whether an address should be admitted at all. It runs before anything
 * exists on chain, and it is the only form on the service an unapproved wallet can submit.
 * Collapsing the two — which is what the console did until now — makes admission circular: the
 * facts needed to approve someone were only obtainable from someone already approved.
 *
 * # What is actually being checked
 *
 * D-135 is the policy: only legally registered raffle businesses are admitted. D-140 names the
 * joint that policy hangs on — the contract binds admission to an *address* and cannot read a
 * company name, so the register and number captured here are the only thing that makes the manual
 * read-back in `ORGANISER-ADMISSION.md` §5 a check rather than a formality.
 *
 * Pure functions, no I/O. The browser runs these for feedback; the server runs them again before
 * writing, and the database's `CHECK` constraints run the same invariants a third time. The
 * browser copy is a convenience — the party being screened is the party running it.
 */

export interface ApplicationInput {
  walletAddress: string;
  organiserLegalName: string;
  registerName: string;
  registrationNumber: string;
  organiserCountry: string;
  organiserState: string;
  contactName: string;
  organiserEmail: string;
  websiteUrl: string;
  intendedCompetitionType: string;
  acceptedTerms: boolean;
}

/** Field name → message. Empty means valid. */
export type ApplicationErrors = Partial<Record<keyof ApplicationInput, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const COUNTRY = /^[A-Z]{2}$/;
const STATE = /^[A-Z0-9]{2,3}$/;
const ADDRESS = /^0x[0-9a-f]{1,64}$/;

/**
 * Registration numbers are not numbers.
 *
 * Companies House issues `12345678` and also `SC123456` and `NI012345`; other registers use
 * letters, dots and slashes. Anything narrower than this rejects legitimate applicants, and a
 * validator that refuses a real company is worse than one that accepts a malformed string a human
 * will read anyway — the approver checks it against the register regardless.
 */
const REGISTRATION = /^[A-Za-z0-9][A-Za-z0-9./ -]{0,62}[A-Za-z0-9]$/;

/**
 * Validate an application.
 *
 * Returns every problem at once. An applicant filling a long form should see all of it rather than
 * discovering one more failure per submission.
 */
export function validateApplication(input: ApplicationInput): ApplicationErrors {
  const e: ApplicationErrors = {};

  const addr = input.walletAddress.trim().toLowerCase();
  if (!addr) e.walletAddress = 'Connect the wallet you will create competitions from.';
  else if (!ADDRESS.test(addr)) e.walletAddress = 'That is not a valid Sui address.';

  const name = input.organiserLegalName.trim();
  if (!name) e.organiserLegalName = 'Your registered legal name is required.';
  else if (name.length < 2 || name.length > 200)
    e.organiserLegalName = 'Legal name must be between 2 and 200 characters.';

  const register = input.registerName.trim();
  if (!register) e.registerName = 'Name the register you are listed in, such as Companies House.';
  else if (register.length < 2 || register.length > 120)
    e.registerName = 'Register name must be between 2 and 120 characters.';

  const regNo = input.registrationNumber.trim();
  if (!regNo) e.registrationNumber = 'Your registration number is required — it is how we verify you.';
  else if (!REGISTRATION.test(regNo))
    e.registrationNumber = 'Registration number may use letters, digits, spaces, dots, slashes and hyphens.';

  const country = input.organiserCountry.trim().toUpperCase();
  if (!country) e.organiserCountry = 'Your country of registration is required.';
  else if (!COUNTRY.test(country))
    e.organiserCountry = 'Country must be a two-letter ISO code, such as GB or RO.';

  const state = input.organiserState.trim().toUpperCase();
  if (country === 'US' && !state) {
    e.organiserState = 'A US applicant must give a state — the excluded list is applied per state.';
  } else if (state && !STATE.test(state)) {
    e.organiserState = 'State must be a two or three character code, such as NY.';
  }

  const contact = input.contactName.trim();
  if (!contact) e.contactName = 'Give the name of the person we should deal with.';
  else if (contact.length < 2 || contact.length > 200)
    e.contactName = 'Contact name must be between 2 and 200 characters.';

  const email = input.organiserEmail.trim();
  if (!email) e.organiserEmail = 'A contact email is required — this is how we reach you about the outcome.';
  else if (!EMAIL.test(email)) e.organiserEmail = 'That does not look like an email address.';

  const site = input.websiteUrl.trim();
  if (site) {
    let ok = false;
    try {
      ok = new URL(site).protocol === 'https:';
    } catch {
      ok = false;
    }
    if (!ok) e.websiteUrl = 'Website must be a full https:// address, or left blank.';
  }

  if (!input.intendedCompetitionType) {
    e.intendedCompetitionType = 'Tell us how your competitions will be structured.';
  } else if (!(COMPETITION_TYPES as readonly string[]).includes(input.intendedCompetitionType)) {
    e.intendedCompetitionType =
      'That competition type is not supported. It must be free to enter, skill-based, or paid entry with a free alternative route.';
  }

  if (!input.acceptedTerms) {
    e.acceptedTerms = 'You must accept the Organiser Terms to apply.';
  }

  // Screening comes last so a refused applicant still sees every other problem — being turned away
  // should not also mean being told one thing at a time.
  //
  // `all` scope only. A `paid`-scoped applicant — which includes every GB and US business — is
  // admitted into the queue and decided by a human against their register entry and licence,
  // because that is the question `paid` scope actually raises. See `isAdmissionExcluded`.
  if (!e.organiserCountry && !e.organiserState) {
    if (isAdmissionExcluded(country, state || null)) {
      e.organiserCountry =
        'Competitions cannot be created from this jurisdiction. See Excluded Jurisdictions.';
    }
  }

  return e;
}

export function hasApplicationErrors(e: ApplicationErrors): boolean {
  return Object.keys(e).length > 0;
}

export const APPLICATION_STATUSES = ['pending', 'approved', 'rejected', 'withdrawn'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  pending: 'Awaiting review',
  approved: 'Approved',
  rejected: 'Not approved',
  withdrawn: 'Withdrawn',
};
