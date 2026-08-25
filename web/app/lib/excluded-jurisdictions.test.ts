// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * The exclusion list must match the published document — and the document must match the vault's.
 *
 * Two sites enforce one list. `content/excluded-jurisdictions.md` here and the copy under
 * `V1.0.1-Public/frontend-dashboard/content/` are the same file by intent, because each Vercel
 * project uploads only its own directory and neither can import across that boundary. That makes
 * them two copies of a legal promise, which is exactly the shape that goes wrong quietly.
 *
 * These tests are the alarm. The first set is the same drift check the vault runs; the last
 * asserts the two documents are byte-identical, so editing one and forgetting the other fails
 * here rather than on a regulator's desk.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

import {
  EXCLUDED_JURISDICTIONS,
  exclusionFor,
  isFullyExcluded,
  isPaidExcluded,
  type ExclusionScope,
} from './excluded-jurisdictions';

const HERE = join(import.meta.dirname, '..', '..', 'content', 'excluded-jurisdictions.md');

/** The vault's copy, reached by relative path within the monorepo. */
const VAULT_COPY = join(
  import.meta.dirname,
  '..', '..', '..', '..', '..',
  'V1.0.1-Public', 'frontend-dashboard', 'content', 'excluded-jurisdictions.md',
);

function parseDoc(path: string): Array<[string, ExclusionScope]> {
  const text = readFileSync(path, 'utf8');
  const rows: Array<[string, ExclusionScope]> = [];
  for (const line of text.split('\n')) {
    const m = /^\|\s*([A-Z]{2}(?:-[A-Z0-9]{2,3})?)\s*\|\s*(all|paid)\s*\|$/.exec(line.trim());
    if (m && m[1] && m[2]) rows.push([m[1], m[2] as ExclusionScope]);
  }
  return rows;
}

test('the document contains a machine-readable table at all', () => {
  assert.ok(parseDoc(HERE).length >= 10, 'expected the code table to be present and populated');
});

test('compiled list matches the published document exactly, in order', () => {
  assert.deepEqual(EXCLUDED_JURISDICTIONS.map(([c, s]) => [c, s]), parseDoc(HERE));
});

test('an `all` exclusion also blocks paid entry', () => {
  for (const cc of ['CU', 'IR', 'KP', 'SY']) {
    assert.equal(isPaidExcluded(cc, null), true, `${cc} must be refused a paid entry`);
  }
  assert.equal(isFullyExcluded('CU', null), true);
});

test('a paid-restricted country may still read the site and enter free', () => {
  assert.equal(isFullyExcluded('US', 'NY'), false);
  assert.equal(isPaidExcluded('US', 'NY'), true);
  assert.equal(isPaidExcluded('GB', null), true);
});

test('an unrestricted country is not excluded', () => {
  assert.equal(exclusionFor('RO', null), null);
});

test('a region entry does not leak to its whole country', () => {
  assert.equal(exclusionFor('UA', '43'), 'all');
  assert.equal(exclusionFor('UA', null), null);
});

test('the two sites publish byte-identical exclusion documents', () => {
  /*
    Skipped rather than failed when the vault tree is absent: this package is uploaded to Vercel
    on its own, so the sibling path does not exist in that build. It exists in the repository,
    which is where the check needs to fire — a developer editing one copy.
  */
  if (!existsSync(VAULT_COPY)) {
    console.warn('vault copy not present in this checkout — cross-site drift check skipped');
    return;
  }
  const digest = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');
  assert.equal(
    digest(HERE),
    digest(VAULT_COPY),
    'excluded-jurisdictions.md differs between raffle and vault — edit both, they are one promise',
  );
});
