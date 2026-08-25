// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import 'server-only';

import { SuiClient } from '@mysten/sui/client';
import { verifyPersonalMessageSignature } from '@mysten/sui/verify';

/**
 * Authentication for the privileged server actions behind the admin queue.
 *
 * # Why this file has to exist
 *
 * The `/admin` and `/operator` pages have always been "cap-gated", but only in the browser: the
 * page reads whether the connected wallet owns a `PlatformCap` and renders accordingly. That is
 * sufficient for everything those pages did before, because every one of their actions was a Move
 * call and **the contract does the gating** — an attacker who forges the UI still cannot execute
 * `set_paused` without the capability object.
 *
 * The review queue is the first privileged surface where that reasoning does not carry. It reads
 * organiser applications: legal names, registration numbers, contact emails. A Next.js server
 * action is a public HTTP endpoint, and a client-side check protects nothing on the way in. Left
 * unauthenticated, `listApplications` would publish every applicant's details to anyone who
 * discovered the action id.
 *
 * # What is proven, and what each part stops
 *
 * 1. **A signature over a fresh challenge** — proves the caller controls the private key, rather
 *    than merely knowing an address. Sending someone else's address is the obvious attack and this
 *    is what refuses it.
 * 2. **The challenge carries a timestamp, checked against a window** — bounds replay. A captured
 *    signature stops working, rather than being a permanent credential.
 * 3. **The signer owns a `PlatformCap` on chain, read at the moment of the call** — this is the
 *    authority itself. Ownership is not cached: a capability transferred away must stop working
 *    immediately, and a check against a stored list would keep honouring it.
 *
 * The order matters. Signature first, because the chain read costs a round trip and an
 * unauthenticated caller should not be able to make us spend one.
 */

import {
  challengeMessage,
  applicantChallengeMessage,
  onboardingChallengeMessage,
  CHALLENGE_WINDOW_MS,
  type AdminCredential,
  type WalletCredential,
} from './admin-challenge';

export type { AdminCredential, WalletCredential };

export type AuthResult =
  | { ok: true; address: string; capId: string }
  | { ok: false; reason: string };

/**
 * Verify a credential and return the capability that authorises it.
 *
 * Every refusal returns the same shape and a message safe to show a caller. Nothing here reports
 * *which* step failed in a way that helps an attacker distinguish "no such cap" from "bad
 * signature" beyond what is unavoidable, and the detail goes to the server log instead.
 */
export async function authenticateAdmin(
  client: SuiClient,
  originalPackageId: string,
  cred: AdminCredential,
): Promise<AuthResult> {
  const address = cred.address?.trim().toLowerCase() ?? '';
  if (!/^0x[0-9a-f]{1,64}$/.test(address)) {
    return { ok: false, reason: 'Not a valid Sui address.' };
  }

  if (!Number.isFinite(cred.issuedAtMs)) {
    return { ok: false, reason: 'Challenge is malformed. Sign in again.' };
  }
  const age = Date.now() - cred.issuedAtMs;
  // Both directions. A future-dated challenge is either a clock problem or an attempt to mint a
  // credential that outlives the window, and neither should be accepted.
  if (age > CHALLENGE_WINDOW_MS || age < -CHALLENGE_WINDOW_MS) {
    return { ok: false, reason: 'Challenge expired. Sign in again.' };
  }

  if (!cred.signature) {
    return { ok: false, reason: 'Not signed.' };
  }

  let signer: string;
  try {
    const bytes = new TextEncoder().encode(challengeMessage(address, cred.issuedAtMs));
    // `{ address }` is not decoration. Without it a legacy zkLogin signature can verify to a
    // *derived* address that differs from the one it was issued for, which then fails the
    // `signer !== address` comparison below for the wrong reason — a real holder refused, and a
    // refusal whose message says "does not match" when the true cause is a signature scheme.
    // Passing it lets the SDK bind verification to the address being claimed, and it handles
    // personal-message intent wrapping and multisig internally.
    const key = await verifyPersonalMessageSignature(bytes, cred.signature, { address });
    signer = key.toSuiAddress().toLowerCase();
  } catch (err) {
    console.error('admin-auth: signature verification failed', err instanceof Error ? err.message : err);
    return { ok: false, reason: 'Signature could not be verified.' };
  }

  // The signature proves control of *some* key. This proves it is the key that claimed the
  // address, which is what the chain read below is then performed against.
  if (signer !== address) {
    console.error('admin-auth: signer does not match claimed address', { signer, address });
    return { ok: false, reason: 'Signature does not match the address.' };
  }

  let capId: string | null = null;
  try {
    const res = await client.getOwnedObjects({
      owner: address,
      filter: { StructType: `${originalPackageId}::raffle_v1::PlatformCap` },
      options: { showType: true },
    });
    capId = res.data[0]?.data?.objectId ?? null;
  } catch (err) {
    // A chain read failure is not an authorisation. Fail closed: an unreachable fullnode must
    // never widen access, and this is the branch where a "treat as authorised on error" shortcut
    // would be invisible until it mattered.
    console.error('admin-auth: capability read failed', err instanceof Error ? err.message : err);
    return { ok: false, reason: 'Could not verify your capability right now. Try again shortly.' };
  }

  if (!capId) {
    return { ok: false, reason: 'This address does not hold the platform capability.' };
  }

  return { ok: true, address, capId };
}

export type RaffleAuthResult =
  | { ok: true; raffleId: string; organiser: string }
  | { ok: false; reason: string };

/** The poll inside `waitForTransaction` is a loop that talks to a network, so it is bounded. */
const WAIT_TIMEOUT_MS = 20_000;

/**
 * Establish, from the chain alone, which competition a transaction created and who created it.
 *
 * # Why this replaced a signed credential
 *
 * Binding an onboarding record to a competition used to take the competition's id from the client
 * and a wallet signature beside it. Both halves were wrong, and each caused the other's damage:
 *
 * - **The id was believed.** The signature proved the caller owned the *record*; nothing proved
 *   they owned the *raffle*. A caller could file their own record and bind it to somebody else's
 *   unbound competition, and the disclosure block — whose entire purpose is to name the party
 *   accountable for a draw — would then publish the wrong organiser.
 * - **The signature was stale by construction.** It was signed before the wallet transaction and
 *   verified after it, so the wallet prompt, the user's attention and `waitForTransaction` all had
 *   to fit inside a five-minute window meant for a single request. Past that the binding silently
 *   failed and left exactly the unbound competition the first hole preys on.
 *
 * A digest closes both, because it is not a claim. `operator` is set to `ctx.sender()` inside
 * `create_raffle_v2`, so the transaction's sender **is** the on-chain organiser identity, and the
 * created object's id is the competition itself. Neither can be chosen by the caller, and neither
 * expires.
 *
 * # What is left, stated plainly
 *
 * The caller is not authenticated — this authenticates the *claim*, and the caller stays anonymous.
 * That is sound because the only binding anyone can produce is a record to a competition created by
 * that record's own accepting address: the `accepted_by_address` scope in `attachRaffleId` is the
 * other half of this check and neither works without the other. The residue is that someone holding
 * both a record id and a digest from the same organiser could bind an older draft of that
 * organiser's own records. Record ids are v4 UUIDs handed only to their submitter, and the outcome
 * names the same legal entity either way, so this is not traded for reintroducing an expiring
 * credential — which fails in the direction that leaves a competition unattributed.
 */
export async function authenticateRaffleCreation(
  client: SuiClient,
  originalPackageId: string,
  digest: string,
): Promise<RaffleAuthResult> {
  // Base58, 32 bytes. Checked before spending a round trip, so an anonymous caller cannot make us
  // query a fullnode with arbitrary junk.
  if (typeof digest !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{40,50}$/.test(digest)) {
    return { ok: false, reason: 'Not a valid transaction digest.' };
  }

  let tx;
  try {
    tx = await client.waitForTransaction({
      digest,
      timeout: WAIT_TIMEOUT_MS,
      options: { showObjectChanges: true, showInput: true, showEffects: true },
    });
  } catch (err) {
    // Fail closed. A fullnode that has not indexed the transaction, or cannot be reached, is not
    // evidence that the transaction happened — and must never be treated as authorisation.
    console.error('raffle-auth: transaction read failed', err instanceof Error ? err.message : err);
    return { ok: false, reason: 'The competition could not be read from the chain yet.' };
  }

  if (tx.effects?.status?.status !== 'success') {
    return { ok: false, reason: 'That transaction did not succeed on chain.' };
  }

  const sender = tx.transaction?.data?.sender?.trim().toLowerCase();
  if (!sender) {
    return { ok: false, reason: 'That transaction names no sender.' };
  }

  // Anchored to the original package id, not a bare `::raffle_v1::Raffle` substring. Anyone may
  // publish a package with a module and struct of the same name, and a substring match would let a
  // competition from a foreign contract be bound to a record on this platform.
  const prefix = `${originalPackageId}::raffle_v1::Raffle`;
  const created = (tx.objectChanges ?? []).filter(
    (c): c is Extract<typeof c, { type: 'created' }> =>
      c.type === 'created' && (c.objectType === prefix || c.objectType.startsWith(`${prefix}<`)),
  );

  if (created.length !== 1) {
    // Zero is the ordinary case for a digest that is real but is not a creation. More than one is
    // ambiguous, and guessing which competition a record describes is exactly the kind of silent
    // wrong answer this whole path exists to prevent.
    return { ok: false, reason: 'That transaction did not create exactly one competition.' };
  }

  return { ok: true, raffleId: created[0].objectId, organiser: sender };
}

export type WalletAuthResult =
  | { ok: true; address: string }
  | { ok: false; reason: string };

/**
 * Prove that a caller controls the wallet address they are acting on.
 *
 * No capability, no chain read — this is *only* the "is this your address" question, which is the
 * whole of what an applicant needs to establish. `authenticateAdmin` answers a strictly stronger
 * question and is not interchangeable with it.
 *
 * # What it closes
 *
 * Both applicant actions previously took a bare address from the client and believed it. That was
 * two holes:
 *
 * - **Write.** An attacker could submit an application naming a victim's address. The partial
 *   unique index permits one `pending` row per wallet, so the victim would then be unable to apply
 *   at all — a denial of service that also plants false entity details under their address.
 * - **Read.** `myApplication` returned the registered legal name and any reviewer refusal note to
 *   anyone who knew an on-chain address. Addresses are public by construction, so that is not a
 *   lookup requiring any privilege.
 *
 * The signature is bound to a distinct purpose string, so a reviewer's queue signature cannot be
 * replayed here and vice versa.
 */
export async function authenticateOnboarding(cred: WalletCredential): Promise<WalletAuthResult> {
  return verifyFor(cred, onboardingChallengeMessage, 'onboarding');
}

export async function authenticateWallet(cred: WalletCredential): Promise<WalletAuthResult> {
  return verifyFor(cred, applicantChallengeMessage, 'wallet');
}

/** Shared verification. The purpose function is what keeps signatures from crossing contexts. */
async function verifyFor(
  cred: WalletCredential,
  message: (address: string, issuedAtMs: number) => string,
  label: string,
): Promise<WalletAuthResult> {
  const address = cred?.address?.trim().toLowerCase() ?? '';
  if (!/^0x[0-9a-f]{1,64}$/.test(address)) {
    return { ok: false, reason: 'Not a valid Sui address.' };
  }

  if (!Number.isFinite(cred.issuedAtMs)) {
    return { ok: false, reason: 'Signature request was malformed. Please try again.' };
  }
  const age = Date.now() - cred.issuedAtMs;
  if (age > CHALLENGE_WINDOW_MS || age < -CHALLENGE_WINDOW_MS) {
    return { ok: false, reason: 'Signature expired. Please try again.' };
  }

  if (!cred.signature) {
    return { ok: false, reason: 'Not signed.' };
  }

  let signer: string;
  try {
    const bytes = new TextEncoder().encode(message(address, cred.issuedAtMs));
    const key = await verifyPersonalMessageSignature(bytes, cred.signature, { address });
    signer = key.toSuiAddress().toLowerCase();
  } catch (err) {
    console.error(`${label}-auth: verification failed`, err instanceof Error ? err.message : err);
    return { ok: false, reason: 'Signature could not be verified.' };
  }

  if (signer !== address) {
    console.error(`${label}-auth: signer does not match claimed address`, { signer, address });
    return { ok: false, reason: 'Signature does not match the address.' };
  }

  return { ok: true, address };
}
