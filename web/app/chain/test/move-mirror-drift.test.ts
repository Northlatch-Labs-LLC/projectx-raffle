// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEPLOYMENT, ORIGINAL_PACKAGE_ID, STATE } from '../deployments';

/**
 * Drift tests that assert web-side constants match the Move contract.
 *
 * These tests read the actual .move source files at runtime to ensure that constants
 * mirrored in the web layer stay in sync with the contract. When the contract changes,
 * these tests fail and force the web constants to be updated.
 */

const moveSource = (): string => 
  readFileSync(join(import.meta.dirname, '../../../../sui-contracts/sources/raffle_v1.move'), 'utf8');

/** Extract a constant value from the Move source: `const NAME: u64 = <expression>;` */
function moveConstant(name: string): number {
  const source = moveSource();
  const match = source.match(new RegExp(`const ${name}: u64 = ([^;]+);`));
  if (match?.[1] === undefined) throw new Error(`${name} is not declared in raffle_v1.move`);
  // Move writes `10_000`. Underscores are digit separators in both languages.
  const expression = match[1].replaceAll('_', '').trim();
  if (!/^[\d\s*+]+$/.test(expression)) {
    throw new Error(`${name} is not a plain arithmetic literal: ${expression}`);
  }
  return Number(new Function(`return ${expression}`)());
}

/** Extract a constant address from the Move source: `const NAME: address = @<hex>;` */
function moveAddress(name: string): string {
  const source = moveSource();
  const match = source.match(new RegExp(`const ${name}: address = @0x([0-9a-fA-F]+);`));
  if (match?.[1] === undefined) throw new Error(`${name} is not declared in raffle_v1.move`);
  return `0x${match[1]}`;
}

/** Extract an error constant from the Move source: `const EName: u64 = <number>;` */
function moveError(name: string): number {
  const source = moveSource();
  const match = source.match(new RegExp(`const E${name}: u64 = (\\d+);`));
  if (match?.[1] === undefined) throw new Error(`E${name} is not declared in raffle_v1.move`);
  return Number(match[1]);
}

/** Extract a state constant from the Move source: `const NAME: u8 = <number>;` */
function moveState(name: string): number {
  const source = moveSource();
  const match = source.match(new RegExp(`const ${name}: u8 = (\\d+);`));
  if (match?.[1] === undefined) throw new Error(`${name} is not declared in raffle_v1.move`);
  return Number(match[1]);
}

test('BPS_DENOMINATOR matches the contract', () => {
  // The web layer uses this implicitly in fee calculations
  assert.equal(10000, moveConstant('BPS_DENOMINATOR'));
});

test('MAX_FEE_BPS matches the contract', () => {
  // The web layer should validate fees don't exceed this
  assert.equal(1000, moveConstant('MAX_FEE_BPS'));
});

test('TICKETS_PER_FREE_ENTRY matches the contract', () => {
  // The web layer may use this for free entry calculations
  assert.equal(1, moveConstant('TICKETS_PER_FREE_ENTRY'));
});

test('schedule bounds match the contract', () => {
  // These are used for validating raffle schedules
  assert.equal(7 * 24 * 60 * 60 * 1000, moveConstant('MAX_OPERATOR_WINDOW_MS'));
  assert.equal(60 * 1000, moveConstant('MIN_OPERATOR_WINDOW_MS'));
  assert.equal(60 * 1000, moveConstant('MIN_SALES_WINDOW_MS'));
  assert.equal(60 * 1000, moveConstant('MIN_DRAW_GAP_MS'));
});

test('package IDs are valid 66-character hex strings', () => {
  // Package IDs must be exactly 66 characters starting with 0x
  assert.match(DEPLOYMENT.packageId, /^0x[0-9a-fA-F]{64}$/);
  assert.equal(DEPLOYMENT.packageId.length, 66);
  assert.match(ORIGINAL_PACKAGE_ID, /^0x[0-9a-fA-F]{64}$/);
  assert.equal(ORIGINAL_PACKAGE_ID.length, 66);
});

test('deployments.ts and the contract-side record agree on the deployed package', () => {
  // `sui-contracts/deployments/mainnet.json` is the contract side's own record of what is on
  // chain; `deployments.ts` is the web side's. They describe one deployment, so they are held
  // to agreement here — the same shape of drift the .move tests above close, one file over.
  const record = JSON.parse(
    readFileSync(join(import.meta.dirname, '../../../../sui-contracts/deployments/mainnet.json'), 'utf8'),
  ) as Record<string, unknown>;
  assert.equal(DEPLOYMENT.packageId, record.currentPackageId, 'current package id');
  assert.equal(ORIGINAL_PACKAGE_ID, record.originalPackageId, 'creation-era package id');
  assert.equal(DEPLOYMENT.packageDigest, record.currentPackageDigest, 'current package digest');
  assert.equal(DEPLOYMENT.digestSource, record.currentPackageDigestSource, 'digest provenance');
  assert.equal(DEPLOYMENT.digestCaptured, record.currentPackageDigestCapturedAt, 'digest capture date');
});

test('state constants match the contract', () => {
  assert.equal(STATE.OPEN, moveState('OPEN'));
  assert.equal(STATE.CLOSED, moveState('CLOSED'));
  assert.equal(STATE.DRAWN, moveState('DRAWN'));
  assert.equal(STATE.REFUNDING, moveState('REFUNDING'));
});

test('error codes match the contract', () => {
  // Test a sample of critical error codes that might be handled in the UI
  assert.equal(14, moveError('ZeroTickets'));
  assert.equal(15, moveError('SoldOut'));
  assert.equal(25, moveError('Deprecated'));
  
  // Test additional important error codes
  assert.equal(1, moveError('WrongVersion'));
  assert.equal(3, moveError('FeeTooHigh'));
  assert.equal(6, moveError('NotOpen'));
  assert.equal(7, moveError('NotClosed'));
  assert.equal(19, moveError('AlreadyClaimed'));
});

test('creator address matches the contract', () => {
  // The web layer may need to verify this for authenticity
  assert.equal('0x5c9b938b22076a4c6269cfa6d0ac104b6b51acfe981a55f00521be7e5de47674', moveAddress('CREATOR'));
});

test('module function names exist in the contract', () => {
  const source = moveSource();
  
  // These are entry functions the web layer calls
  const entryFunctions = [
    'create_raffle_v2',
    'buy_tickets',
    'record_free_entry',
    'close',
    'cancel',
    'cancel_before_close',
    'draw',
    'draw_permissionless',
    'claim_operator_proceeds',
    'claim_platform_fee',
    'claim_refund',
    'allow_organiser',
    'revoke_organiser',
    'set_fee_bps',
    'set_paused'
  ];
  
  for (const func of entryFunctions) {
    const pattern = new RegExp(`entry fun ${func}<T>\\(|public fun ${func}<T>\\(|entry fun ${func}\\(|public fun ${func}\\(`);
    assert.match(source, pattern, `Function ${func} not found in raffle_v1.move`);
  }
});

test('module names exist in the contract', () => {
  const source = moveSource();
  
  // The web layer references this module
  assert.match(source, /module projectx_raffle::raffle_v1/, 'Module projectx_raffle::raffle_v1 not found');
});