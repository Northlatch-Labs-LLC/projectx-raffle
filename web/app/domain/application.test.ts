// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * Admission is the control that makes D-135 — only legally registered raffle businesses — a rule
 * rather than an intention. Each test below corresponds to a fact an approver relies on, and each
 * breaks exactly one thing about an otherwise valid application.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  validateApplication,
  hasApplicationErrors,
  type ApplicationInput,
} from './application';
import { COMPETITION_TYPES } from './onboarding';

/** An application with nothing wrong with it. */
function good(over: Partial<ApplicationInput> = {}): ApplicationInput {
  return {
    walletAddress: '0x0a4afbf53b53fe816401749354fb12b85dae5d70f5b5a02167498221c452a094',
    organiserLegalName: 'Acme Competitions Ltd',
    registerName: 'Companies House',
    registrationNumber: '09876543',
    organiserCountry: 'GB',
    organiserState: '',
    contactName: 'Jordan Ellis',
    organiserEmail: 'jordan@acmecompetitions.co.uk',
    websiteUrl: 'https://acmecompetitions.co.uk',
    intendedCompetitionType: 'paid_with_free_alternative',
    acceptedTerms: true,
    ...over,
  };
}

test('a complete application passes', () => {
  assert.equal(hasApplicationErrors(validateApplication(good())), false);
});

test('every field reports its own problem, not a shared one', () => {
  const e = validateApplication(
    good({
      organiserLegalName: '',
      registrationNumber: '',
      organiserEmail: '',
      contactName: '',
    }),
  );
  // Four distinct problems, four distinct messages. "Invalid input" tells an applicant nothing
  // and tells an auditor less.
  const messages = [e.organiserLegalName, e.registrationNumber, e.organiserEmail, e.contactName];
  assert.equal(messages.filter(Boolean).length, 4);
  assert.equal(new Set(messages).size, 4);
});

test('the wallet address must be a real Sui address', () => {
  assert.ok(validateApplication(good({ walletAddress: '' })).walletAddress);
  assert.ok(validateApplication(good({ walletAddress: 'not-an-address' })).walletAddress);
  assert.ok(validateApplication(good({ walletAddress: '0xZZZZ' })).walletAddress);
});

test('the register and the number are both required — one without the other verifies nothing', () => {
  assert.ok(validateApplication(good({ registerName: '' })).registerName);
  assert.ok(validateApplication(good({ registrationNumber: '' })).registrationNumber);
});

test('registration numbers that real registers issue are accepted', () => {
  // Companies House issues all three of these shapes. A validator that refuses a real company is
  // worse than one that accepts a string a human then checks against the register anyway.
  for (const n of ['09876543', 'SC123456', 'NI012345', 'HRB 12345', 'J12/345/2020']) {
    assert.equal(
      validateApplication(good({ registrationNumber: n })).registrationNumber,
      undefined,
      `${n} should be accepted`,
    );
  }
});

test('a US applicant must name a state, because the excluded list is applied per state', () => {
  assert.ok(validateApplication(good({ organiserCountry: 'US', organiserState: '' })).organiserState);
});

test('an excluded jurisdiction is refused', () => {
  // Cuba is comprehensively sanctioned — scope `all`.
  assert.ok(validateApplication(good({ organiserCountry: 'CU' })).organiserCountry);
});

test('a paid-scoped jurisdiction is admitted to the queue, because that is a licence question', () => {
  // GB is `paid`-scoped. Until 24 Aug this refused every UK applicant — the exact market D-135
  // names — because both validators screened on `exclusionFor(...) !== null`. Admission screens
  // on `all` only; the organiser's own licence is what the manual review checks.
  assert.equal(validateApplication(good({ organiserCountry: 'GB' })).organiserCountry, undefined);
  assert.equal(
    validateApplication(good({ organiserCountry: 'US', organiserState: 'NY' })).organiserCountry,
    undefined,
  );
});

test('a paid-scoped applicant is still screened on everything else', () => {
  // Admitting the jurisdiction must not become a bypass for the rest of the form.
  const e = validateApplication(good({ organiserCountry: 'GB', registrationNumber: '' }));
  assert.ok(e.registrationNumber);
});

test('only the three lawful competition shapes are accepted', () => {
  for (const t of COMPETITION_TYPES) {
    assert.equal(validateApplication(good({ intendedCompetitionType: t })).intendedCompetitionType, undefined);
  }
  assert.ok(validateApplication(good({ intendedCompetitionType: 'lottery' })).intendedCompetitionType);
  assert.ok(validateApplication(good({ intendedCompetitionType: '' })).intendedCompetitionType);
});

test('acceptance of the Organiser Terms is mandatory', () => {
  assert.ok(validateApplication(good({ acceptedTerms: false })).acceptedTerms);
});

test('a website is optional, but if given must be https', () => {
  assert.equal(validateApplication(good({ websiteUrl: '' })).websiteUrl, undefined);
  assert.ok(validateApplication(good({ websiteUrl: 'http://acme.co.uk' })).websiteUrl);
  assert.ok(validateApplication(good({ websiteUrl: 'acme.co.uk' })).websiteUrl);
});

test('an excluded applicant still sees every other problem', () => {
  // Being refused should not also mean being told one thing at a time.
  const e = validateApplication(good({ organiserCountry: 'CU', organiserEmail: '', contactName: '' }));
  assert.ok(e.organiserCountry);
  assert.ok(e.organiserEmail);
  assert.ok(e.contactName);
});

test('country is normalised, so a lower-case code is not a second way to be excluded', () => {
  // `cu` must be refused exactly as `CU` is. A screen that only matches upper case is a screen
  // with a trivial bypass.
  assert.ok(validateApplication(good({ organiserCountry: 'cu' })).organiserCountry);
  assert.equal(validateApplication(good({ organiserCountry: 'gb' })).organiserCountry, undefined);
});
