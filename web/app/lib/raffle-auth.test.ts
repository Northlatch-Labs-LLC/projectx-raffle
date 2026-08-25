// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * `authenticateRaffleCreation` is the only thing standing between a public server action and the
 * disclosure block that names who is accountable for a competition.
 *
 * It replaced a client-supplied competition id plus a wallet signature, which was two holes at
 * once: the signature proved the caller owned the *record* and nothing proved they owned the
 * *raffle*, and the signature was minted before the wallet prompt and checked after it, so its
 * five-minute window had to cover a human's attention span and left competitions unbound when it
 * did not. This function takes a digest and asks the chain instead.
 *
 * Every case below is a way that could go wrong silently. The client is injected, so none of them
 * touch a network — which is also what makes the fail-closed case testable at all.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { authenticateRaffleCreation } from './admin-auth';

const PKG = '0x44a9e92e005b9375750045304268ea57e86f8a16a68dfac41f593d771cf40a6a';
const RAFFLE = `${PKG}::raffle_v1::Raffle<0x2::sui::SUI>`;
const DIGEST = 'BDce2g9J6aMYfpu8JKbsW5bFrhZ9EJJfZD62dwvFoVvW';
const ORGANISER = '0x1111111111111111111111111111111111111111111111111111111111111111';

type Wait = (args: unknown) => Promise<unknown>;

/** Just enough of a SuiClient for this function; anything else it reached for would throw. */
function fake(waitForTransaction: Wait) {
  return { waitForTransaction } as unknown as Parameters<typeof authenticateRaffleCreation>[0];
}

function response(over: Record<string, unknown> = {}) {
  return {
    effects: { status: { status: 'success' } },
    transaction: { data: { sender: ORGANISER } },
    objectChanges: [
      { type: 'created', objectType: RAFFLE, objectId: '0xdeadbeef' },
      // A create produces an OperatorCap too. It must not be mistaken for the competition.
      { type: 'created', objectType: `${PKG}::raffle_v1::OperatorCap`, objectId: '0xcafe' },
    ],
    ...over,
  };
}

test('a well-formed creation yields the chain’s own raffle id and organiser', async () => {
  const res = await authenticateRaffleCreation(fake(async () => response()), PKG, DIGEST);
  assert.deepEqual(res, { ok: true, raffleId: '0xdeadbeef', organiser: ORGANISER });
});

test('a malformed digest is refused without spending a chain read', async () => {
  // The point of this case is the `called` flag, not the refusal. This action is reachable by
  // anyone, so a caller must not be able to make us query a fullnode with arbitrary junk.
  let called = false;
  const client = fake(async () => { called = true; return response(); });
  for (const bad of ['', 'not a digest', '0xdeadbeef', 'l0OI', 'x'.repeat(200)]) {
    const res = await authenticateRaffleCreation(client, PKG, bad);
    assert.equal(res.ok, false);
  }
  assert.equal(called, false, 'a malformed digest must never reach the network');
});

test('a competition from a foreign package is refused', async () => {
  // Anyone may publish a package with a module and struct of these names. A substring match on
  // `::raffle_v1::Raffle` would let a stranger's object be bound to a record on this platform.
  const foreign = '0x' + 'ab'.repeat(32);
  const res = await authenticateRaffleCreation(
    fake(async () =>
      response({ objectChanges: [
        { type: 'created', objectType: `${foreign}::raffle_v1::Raffle<0x2::sui::SUI>`, objectId: '0xbad' },
      ] })),
    PKG,
    DIGEST,
  );
  assert.equal(res.ok, false);
});

test('a struct whose name merely starts with Raffle is not a Raffle', async () => {
  const res = await authenticateRaffleCreation(
    fake(async () =>
      response({ objectChanges: [
        { type: 'created', objectType: `${PKG}::raffle_v1::RaffleTicket`, objectId: '0xbad' },
      ] })),
    PKG,
    DIGEST,
  );
  assert.equal(res.ok, false);
});

test('a transaction that created no competition is refused', async () => {
  const res = await authenticateRaffleCreation(
    fake(async () => response({ objectChanges: [] })), PKG, DIGEST,
  );
  assert.equal(res.ok, false);
});

test('two competitions in one transaction are refused rather than guessed between', async () => {
  const res = await authenticateRaffleCreation(
    fake(async () =>
      response({ objectChanges: [
        { type: 'created', objectType: RAFFLE, objectId: '0xaaa' },
        { type: 'created', objectType: RAFFLE, objectId: '0xbbb' },
      ] })),
    PKG,
    DIGEST,
  );
  assert.equal(res.ok, false);
});

test('a failed transaction authorises nothing', async () => {
  const res = await authenticateRaffleCreation(
    fake(async () => response({ effects: { status: { status: 'failure' } } })), PKG, DIGEST,
  );
  assert.equal(res.ok, false);
});

test('an unreachable fullnode fails closed', async () => {
  // The branch where a "treat as authorised on error" shortcut would be invisible until it
  // mattered. A node that cannot be reached is not evidence that the transaction happened.
  const res = await authenticateRaffleCreation(
    fake(async () => { throw new Error('ECONNREFUSED'); }), PKG, DIGEST,
  );
  assert.equal(res.ok, false);
});

test('a transaction naming no sender is refused', async () => {
  const res = await authenticateRaffleCreation(
    fake(async () => response({ transaction: undefined })), PKG, DIGEST,
  );
  assert.equal(res.ok, false);
});

test('the chain read is bounded', async () => {
  // CLAUDE.md requires every loop that talks to a network to be bounded, and `waitForTransaction`
  // polls. Its default is a minute; this asserts an explicit bound is passed rather than inherited.
  let seen: { timeout?: number } | undefined;
  await authenticateRaffleCreation(
    fake(async (args) => { seen = args as { timeout?: number }; return response(); }),
    PKG,
    DIGEST,
  );
  assert.equal(typeof seen?.timeout, 'number');
  assert.ok((seen?.timeout ?? 0) > 0);
});

test('the chain read asks for every field the checks then read', async () => {
  /*
    All three options are load-bearing, and each carries a check that silently becomes vacuous
    without it: `showEffects` for the success status, `showInput` for the sender, `showObjectChanges`
    for the created competition.

    This is the one thing the fake cannot catch on its own. It returns all three fields regardless
    of what was asked for, so dropping an option here passes every other test in this file and fails
    only against a real fullnode — a valid creation refused in production, with a green suite.
  */
  let seen: { options?: Record<string, boolean> } | undefined;
  await authenticateRaffleCreation(
    fake(async (args) => { seen = args as { options?: Record<string, boolean> }; return response(); }),
    PKG,
    DIGEST,
  );
  assert.deepEqual(seen?.options, {
    showObjectChanges: true,
    showInput: true,
    showEffects: true,
  });
});
