// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * The onboarding gate is the thing that makes "the organiser is the operator" true rather than
 * merely written down. Each test below corresponds to a warranty in the Organiser Terms that
 * would otherwise be unbacked.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  validateOnboarding,
  parseUsdToCents,
  usesTemplateTerms,
  hasErrors,
  COMPETITION_TYPES,
  type OnboardingInput,
} from './onboarding';

/** A submission with nothing wrong with it. Each test breaks exactly one thing. */
function good(over: Partial<OnboardingInput> = {}): OnboardingInput {
  return {
    organiserLegalName: 'Acme Competitions Ltd',
    organiserCountry: 'RO',
    organiserState: '',
    organiserEmail: 'draws@acme.example',
    competitionType: 'paid_with_free_alternative',
    prizeDescription: 'A 2026 Mercedes-AMG GT 53',
    prizeValueUsd: '120000',
    organiserTermsUrl: 'https://acme.example/terms',
    organiserTermsText: '',
    acceptedTerms: true,
    acceptedByAddress: '0xda784b6c20c5995f6b719a20a26eddee5ec971c8ecec890e61c8b4634dd1715d',
    ...over,
  };
}

test('a complete, lawful submission passes', () => {
  assert.equal(hasErrors(validateOnboarding(good())), false);
});

test('every required field has its own message when missing', () => {
  // The spec requires a specific error per field. A single "invalid input" would satisfy a
  // naive reading and help nobody, so this asserts the fields are reported independently.
  const e = validateOnboarding(
    good({
      organiserLegalName: '',
      organiserCountry: '',
      organiserEmail: '',
      competitionType: '',
      prizeDescription: '',
      prizeValueUsd: '',
      acceptedTerms: false,
      acceptedByAddress: '',
    }),
  );
  for (const f of [
    'organiserLegalName',
    'organiserCountry',
    'organiserEmail',
    'competitionType',
    'prizeDescription',
    'prizeValueUsd',
    'acceptedTerms',
    'acceptedByAddress',
  ] as const) {
    assert.ok(e[f], `expected an error for ${f}`);
  }
  // ...and they are not all the same sentence.
  const messages = new Set(Object.values(e));
  assert.ok(messages.size >= 7, 'each field should explain its own problem');
});

test('a competition type outside the three lawful shapes is refused', () => {
  for (const bad of ['lottery', 'raffle', 'sweepstake', 'anything']) {
    const e = validateOnboarding(good({ competitionType: bad }));
    assert.ok(e.competitionType, `${bad} must be refused`);
  }
  for (const ok of COMPETITION_TYPES) {
    const e = validateOnboarding(good({ competitionType: ok }));
    assert.equal(e.competitionType, undefined, `${ok} must be accepted`);
  }
});

test('a US organiser must name a state', () => {
  const e = validateOnboarding(good({ organiserCountry: 'US', organiserState: '' }));
  assert.ok(e.organiserState, 'a US organiser with no state must be refused');
});

test('an organiser in a comprehensively sanctioned jurisdiction is refused', () => {
  // `all` scope only. No register entry and no licence cures a comprehensive sanction.
  for (const [cc, rr] of [['CU', ''], ['KP', '']] as const) {
    const e = validateOnboarding(good({ organiserCountry: cc, organiserState: rr }));
    assert.ok(e.organiserCountry, `${cc} must not be able to create a competition`);
  }
});

test('a paid-scoped organiser is NOT refused — that is a licence question, not a sanctions one', () => {
  // Changed 24 August 2026 by operator decision. This test previously asserted the opposite:
  // "US and GB are paid-restricted; both are refused as organisers". `GB` is `paid`-scoped, so
  // that rule refused every UK organiser — the exact market D-135 admits ("expected mostly UK") —
  // and the product had no addressable market while it stood.
  //
  // The scopes govern where a *participant* is. Whether a *business registered* somewhere may
  // promote turns on that business's own licence, which is what the admission review checks
  // against its register entry. Participants in `paid` territories are still refused paid entry
  // by the middleware; that gate is untouched.
  for (const [cc, rr] of [['GB', ''], ['US', 'NY'], ['CA', 'QC']] as const) {
    const e = validateOnboarding(good({ organiserCountry: cc, organiserState: rr }));
    assert.equal(
      e.organiserCountry,
      undefined,
      `${cc}${rr ? '-' + rr : ''} must be able to create once admitted`,
    );
  }
});

test('an organiser outside the list is not refused', () => {
  assert.equal(validateOnboarding(good({ organiserCountry: 'RO' })).organiserCountry, undefined);
  assert.equal(validateOnboarding(good({ organiserCountry: 'DE' })).organiserCountry, undefined);
});

test('acceptance is mandatory and is not implied by filling the form', () => {
  const e = validateOnboarding(good({ acceptedTerms: false }));
  assert.ok(e.acceptedTerms);
});

test('prize value parses to exact cents, and rubbish is refused', () => {
  assert.equal(parseUsdToCents('0'), 0n);
  assert.equal(parseUsdToCents('2500'), 250000n);
  assert.equal(parseUsdToCents('2500.5'), 250050n);
  assert.equal(parseUsdToCents('2500.55'), 250055n);
  assert.equal(parseUsdToCents('0.01'), 1n);
  // Money is never a float: .1 + .2 problems must be impossible by construction.
  assert.equal(parseUsdToCents('0.10'), 10n);
  for (const bad of ['', ' ', '1,000', '$100', '1e3', '-5', '1.234', 'abc', '1.']) {
    assert.equal(parseUsdToCents(bad), null, `${JSON.stringify(bad)} must not parse`);
  }
});

test('a malformed wallet address is refused', () => {
  for (const bad of ['abc', '0x', 'da784b', '0xZZ']) {
    assert.ok(validateOnboarding(good({ acceptedByAddress: bad })).acceptedByAddress, `${bad} refused`);
  }
});

test('an http terms URL is refused; https is accepted', () => {
  assert.ok(validateOnboarding(good({ organiserTermsUrl: 'http://acme.example/t' })).organiserTermsUrl);
  assert.equal(validateOnboarding(good({ organiserTermsUrl: 'https://acme.example/t' })).organiserTermsUrl, undefined);
});

test('supplying no terms is allowed and means the template governs', () => {
  const input = good({ organiserTermsUrl: '', organiserTermsText: '' });
  assert.equal(hasErrors(validateOnboarding(input)), false);
  assert.equal(usesTemplateTerms(input), true);
  assert.equal(usesTemplateTerms(good()), false);
});

test('all problems are reported at once, not one per submission', () => {
  const e = validateOnboarding(good({ organiserEmail: 'nope', prizeValueUsd: 'lots', acceptedTerms: false }));
  assert.ok(e.organiserEmail && e.prizeValueUsd && e.acceptedTerms);
});
