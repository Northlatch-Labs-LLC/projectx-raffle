// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * The excluded-jurisdictions list, as the middleware enforces it.
 *
 * # Why this file exists alongside the markdown
 *
 * `content/excluded-jurisdictions.md` is the canonical document: the legal page renders it
 * directly, so the prose a visitor reads is the file itself and cannot drift from it.
 *
 * The middleware cannot read that file. It runs on the edge runtime, which has no filesystem, so
 * the codes have to be compiled in. That leaves two representations of one list — exactly the
 * shape that goes quietly wrong.
 *
 * `excluded-jurisdictions.test.ts` closes it: it parses the markdown table at test time and
 * asserts this table matches it entry for entry, in both directions. Editing the document without
 * editing this file fails the suite, and so does the reverse. **The markdown is the source; this
 * is a mirror with an alarm on it.**
 *
 * # Scope
 *
 * `all`  — every action is refused, including reading the interface. Comprehensive sanctions.
 * `paid` — only value-in actions are refused: deposits here, paid entries on the draw service.
 *          Withdraw, claim and the free-entry route stay available. This is the whole point of
 *          the interim state: a person in a restricted region may always get their money out and
 *          may always enter free, whatever else is switched off.
 *
 * A `paid` restriction is **not** a statement that the person is doing something wrong. It is a
 * statement that no operator holding the relevant authorisation has been designated yet.
 */

export type ExclusionScope = 'all' | 'paid';

/**
 * Keyed by ISO 3166-1 alpha-2, or `CC-RR` for a sub-national region.
 *
 * Order is the document's order, not sorted, so a diff against the markdown reads straight down.
 */
export const EXCLUDED_JURISDICTIONS: ReadonlyArray<readonly [string, ExclusionScope]> = [
  ['CU', 'all'],
  ['IR', 'all'],
  ['KP', 'all'],
  ['SY', 'all'],
  ['UA-43', 'all'],
  ['UA-14', 'all'],
  ['UA-09', 'all'],
  ['US', 'paid'],
  ['GB', 'paid'],
  ['CA-QC', 'paid'],
  ['CA', 'paid'],
  ['AU', 'paid'],
  ['SG', 'paid'],
  ['CN', 'paid'],
  ['HK', 'paid'],
  ['JP', 'paid'],
  ['KR', 'paid'],
  ['TR', 'paid'],
] as const;

const BY_CODE: ReadonlyMap<string, ExclusionScope> = new Map(EXCLUDED_JURISDICTIONS);

/**
 * The scope that applies to a location, or `null` if nothing is restricted there.
 *
 * A region entry is checked before its country, so `CA-QC` can be stricter than `CA` — and if the
 * country itself carries the stricter scope, that wins. `all` always beats `paid`; the two are
 * never merged by position in the table.
 */
export function exclusionFor(
  country: string | null,
  region: string | null,
): ExclusionScope | null {
  if (!country) return null;
  const cc = country.toUpperCase();
  const rr = region ? region.toUpperCase() : null;

  const scopes: ExclusionScope[] = [];
  if (rr) {
    const regionScope = BY_CODE.get(`${cc}-${rr}`);
    if (regionScope) scopes.push(regionScope);
  }
  const countryScope = BY_CODE.get(cc);
  if (countryScope) scopes.push(countryScope);

  if (scopes.includes('all')) return 'all';
  if (scopes.includes('paid')) return 'paid';
  return null;
}

/** True when this location may not use the interface at all. */
export function isFullyExcluded(country: string | null, region: string | null): boolean {
  return exclusionFor(country, region) === 'all';
}

/**
 * True when this location may read the interface and withdraw, but may not deposit.
 *
 * Deliberately returns `true` for `all` as well: everything a `paid` exclusion forbids, an `all`
 * exclusion forbids too. A caller gating the deposit button must never have to remember that.
 */
export function isPaidExcluded(country: string | null, region: string | null): boolean {
  return exclusionFor(country, region) !== null;
}

/**
 * True when an **organiser registered here** may not be admitted to the platform at all.
 *
 * # This is a different question from `isPaidExcluded`, and conflating them broke the product
 *
 * The scopes govern **where a participant is**. `paid` means: someone sitting in this territory
 * may read the interface, enter free routes and claim, but may not pay to enter. It is a control
 * on the entrant, enforced at the edge by the middleware.
 *
 * Admission asks something else entirely: may this *business*, registered in this territory, be
 * allowed to promote competitions here at all. The answer turns on the organiser's own licence —
 * and under D-135 the organiser is required to be a legally registered raffle business, which is
 * precisely what the register name, registration number and manual read-back exist to check.
 * Northlatch is not the promoter; the organiser is.
 *
 * Until 24 August both validators screened organisers with `exclusionFor(...) !== null`, so a
 * **GB** applicant was refused — `GB` is `paid`-scoped. D-135 states the expected market is
 * "mostly UK", so the gate was refusing the entire addressable market of the product it gates,
 * and the refusal message ("while no operator is designated") described the opposite situation
 * from the one the organiser was in: they *are* the operator being designated.
 *
 * `all` still refuses, and always must. A comprehensively sanctioned jurisdiction is not a
 * licensing question, and no register entry cures it.
 *
 * **Settled by the operator, 24 August 2026.** Refuse `all`; admit `paid` subject to review.
 */
export function isAdmissionExcluded(country: string | null, region: string | null): boolean {
  return exclusionFor(country, region) === 'all';
}
