// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isWrongChain, WRONG_CHAIN_MESSAGE } from './network';
import { SUI_CHAIN } from './deployments';

/**
 * The regression these tests exist for.
 *
 * On 8 August the guard compared a wallet's chains against the string `sui:$mainnet` — a template
 * literal that had been hand-edited while the network switch was removed, losing its braces. No
 * wallet reports that chain, so every connected wallet was told to switch networks and the entry
 * button was disabled for everybody. The site could not sell a ticket.
 *
 * `SUI_CHAIN` is pinned literally below, because the defect was a one-character typo in a string
 * no type system was ever going to reject.
 */

test('the chain identifier is exactly the wallet-standard mainnet string', () => {
  assert.equal(SUI_CHAIN, 'sui:mainnet');
});

test('a wallet on mainnet is not blocked', () => {
  assert.equal(isWrongChain(['sui:mainnet']), false);
});

test('a wallet on testnet is blocked — the reported bug, from the other side', () => {
  assert.equal(isWrongChain(['sui:testnet']), true);
});

test('devnet and localnet are blocked too', () => {
  assert.equal(isWrongChain(['sui:devnet']), true);
  assert.equal(isWrongChain(['sui:localnet']), true);
});

// === Failing open: every case where the wallet has told us nothing usable ==================

test('a wallet listing every chain it supports is not blocked', () => {
  // Some wallets publish their whole supported set rather than the active network. Mainnet is in
  // there, so there is no evidence of a mismatch and the sale must proceed.
  assert.equal(isWrongChain(['sui:mainnet', 'sui:testnet', 'sui:devnet', 'sui:localnet']), false);
});

test('no chains reported is not a mismatch', () => {
  assert.equal(isWrongChain([]), false);
  assert.equal(isWrongChain(undefined), false);
});

test('an unrecognised sui identifier is not a mismatch', () => {
  // `sui:unknown` is not one of the four standard chains. Absence of evidence, not evidence of a
  // wrong network — blocking here would repeat the 8 August defect with a different string.
  assert.equal(isWrongChain(['sui:unknown']), false);
});

test('a chain from another ecosystem is not a mismatch', () => {
  assert.equal(isWrongChain(['ethereum:1']), false);
});

test('testnet alongside an unknown chain is still a mismatch', () => {
  assert.equal(isWrongChain(['sui:unknown', 'sui:testnet']), true);
});

test('the mismatch message names mainnet in prose a reader can act on', () => {
  // It is rendered into a button. The bug shipped `Switch your wallet to Sui $mainnet`, so the
  // assertion is that no unexpanded template marker survives into copy an entrant reads.
  assert.ok(!WRONG_CHAIN_MESSAGE.includes('$'));
  assert.match(WRONG_CHAIN_MESSAGE, /Mainnet/);
});
