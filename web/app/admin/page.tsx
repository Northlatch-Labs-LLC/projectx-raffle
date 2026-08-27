// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
  useSuiClient,
} from '@mysten/dapp-kit';
import { V3Footer, V3Nav } from '../v3/Chrome';
import { v3Fonts } from '../v3/fonts';
import v3s from '../v3.module.css';
import {
  buildSetFeeBps,
  buildSetPaused,
  buildWithdrawPlatform,
  buildSetOrganiserAllowed,
  findPlatformCap,
  readPlatform,
  reverseName,
} from '../chain/client';
import { DEPLOYMENT, SUI_CHAIN } from '../chain/deployments';
import { isWrongChain, WRONG_CHAIN_MESSAGE } from '../chain/network';
import { formatMinor } from '../domain/raffle';
import { ApplicationQueue } from './ApplicationQueue';

/** The contract's own ceiling. Anything above it is rejected on chain, so the form stops first. */
const MAX_FEE_BPS = 1_000;

export default function AdminPage() {
  const client = useSuiClient();
  const [myName, setMyName] = useState<string | null>(null);

  const deployment = DEPLOYMENT;
  const account = useCurrentAccount();
  // A label for the connected wallet, nothing more. Identity stays the address —
  // a name can be re-pointed by its holder and expires on a date this app does not track.
  useEffect(() => {
    let live = true;
    setMyName(null);
    if (!account) return;
    void reverseName(client, account.address).then((v) => live && setMyName(v));
    return () => {
      live = false;
    };
  }, [client, account]);

  const { mutateAsync: signAndExecute } = useSignAndExecuteTransaction();

  const [cap, setCap] = useState<string | null>(null);
  const [platform, setPlatform] = useState<{
    feeBps: number;
    paused: boolean;
    rafflesCreated: number;
    treasury: bigint | null;
  } | null>(null);
  const [feeInput, setFeeInput] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [digest, setDigest] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!deployment) return;
    const p = await readPlatform(client, deployment.platformId).catch(() => null);
    setPlatform(p);
    if (p && feeInput === '') setFeeInput(String(p.feeBps));
    setCap(account ? await findPlatformCap(client, deployment, account.address).catch(() => null) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, deployment, account]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const run = useCallback(
    async (label: string, make: () => ReturnType<typeof buildSetPaused>) => {
      setBusy(label);
      setError(null);
      setDigest(null);
      try {
        const res = await signAndExecute({ transaction: make(), chain: SUI_CHAIN });
        setDigest(res.digest);
        await refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(null);
      }
    },
    [signAndExecute, refresh],
  );

  // Admission is per-address. Held as raw text and validated rather than trusted: approving a
  // mistyped address hands creation rights to a stranger, and the organiser cannot undo it from
  // their side.
  const [orgInput, setOrgInput] = useState('');
  const org = orgInput.trim().toLowerCase();
  const orgValid = /^0x[0-9a-f]{64}$/.test(org);

  const feeBps = Number(feeInput);
  const feeValid = Number.isInteger(feeBps) && feeBps >= 0 && feeBps <= MAX_FEE_BPS;
  const D = deployment?.decimals ?? 9;
  const S = deployment?.symbol ?? 'SUI';
  // The cap is read from mainnet regardless of where the wallet is pointed, so holding it is not
  // on its own enough to make these buttons work — the signature has to be a mainnet one.
  const wrongChain = account != null && isWrongChain(account.chains);
  const canAct = cap !== null && !wrongChain;

  return (
    <div className={`${v3s.page} ${v3Fonts}`}>
      <V3Nav />
      <main>
        <section className="hero">
          <p className="promoter">Platform admin</p>
          <h1>Platform settings</h1>
          <p className="lede">
            The fee ProtocolX takes, whether new competitions may be created, and the platform
            treasury. Everything here needs the PlatformCap.
          </p>
        </section>

        {!deployment ? (
          <section className="panel">
            <p className="muted">The raffle contract is not deployed on mainnet.</p>
          </section>
        ) : (
          <>
            <section className="panel stats">
              <div className="stat">
                <span className="k">Platform fee</span>
                <span className="v big">
                  {platform ? `${(platform.feeBps / 100).toFixed(1)}%` : '—'}
                </span>
                <small>Snapshotted into each competition at creation.</small>
              </div>
              <div className="stat">
                <span className="k">New competitions</span>
                <span className="v big">
                  {platform ? (platform.paused ? 'Paused' : 'Open') : '—'}
                </span>
              </div>
              <div className="stat">
                <span className="k">Created</span>
                <span className="v big">{platform ? platform.rafflesCreated.toLocaleString() : '—'}</span>
              </div>
              <div className="stat">
                <span className="k">Your wallet</span>
                <span className="v">
                  {!account ? 'Not connected' : cap ? 'Holds the PlatformCap' : 'No PlatformCap'}
                </span>
                {account && <small className="mono">{myName ?? account.address}</small>}
              </div>
            </section>

            {wrongChain ? (
              <section className="panel">
                <p className="muted">{WRONG_CHAIN_MESSAGE}. These settings belong to the mainnet platform.</p>
              </section>
            ) : account && !cap ? (
              <section className="panel">
                <p className="muted">
                  This wallet does not hold the PlatformCap, so the settings below cannot be
                  changed from here. Connect the wallet that does.
                </p>
              </section>
            ) : null}

            <section className="panel form">
              <p className="label wide">Platform fee</p>
              <label>
                <span>Fee in basis points</span>
                <input
                  value={feeInput}
                  onChange={(e) => setFeeInput(e.target.value.replace(/[^\d]/g, ''))}
                  inputMode="numeric"
                />
                <small>
                  {feeValid ? `${(feeBps / 100).toFixed(1)}% of ticket revenue.` : `0 to ${MAX_FEE_BPS}.`}{' '}
                  100 bps is 1%. The contract caps this at {MAX_FEE_BPS / 100}%.
                </small>
              </label>
              <button
                className="go"
                disabled={!canAct || !feeValid || busy !== null || platform?.feeBps === feeBps}
                onClick={() => canAct && cap && void run('fee', () => buildSetFeeBps(deployment, cap, feeBps))}
              >
                {busy === 'fee'
                  ? 'Confirm in your wallet…'
                  : wrongChain
                    ? WRONG_CHAIN_MESSAGE
                    : !cap
                    ? 'Requires the PlatformCap'
                    : platform?.feeBps === feeBps
                      ? 'Already set to this'
                      : `Set the fee to ${(feeBps / 100).toFixed(1)}%`}
              </button>
              <small className="warnline wide">
                Each competition keeps the fee that applied on the day it was created. Changing it
                affects competitions created from now on, never one already running.
              </small>
            </section>

            {/* The reviewed path. Applications arrive here with the entity behind them, so an
                approval is the outcome of a check rather than a pasted address. The raw control
                below is kept deliberately — see the note on it. */}
            <ApplicationQueue capId={cap} />

            <section className="panel">
              <p className="label">Organisers — direct control</p>
              <p className="muted">
                Approve or revoke an address without an application. Kept for the cases the queue
                cannot cover — an organiser admitted before applications existed, or a revocation
                that has to happen faster than a review. Everything else should go through the
                queue above, where the entity is on the record.
              </p>
              <label>
                <span>Organiser address</span>
                <input
                  value={orgInput}
                  onChange={(e) => setOrgInput(e.target.value)}
                  placeholder="0x…"
                  spellCheck={false}
                  autoComplete="off"
                />
                <small>
                  {orgInput === ''
                    ? 'The Sui address the organiser creates from. They are shown theirs on the organiser page.'
                    : orgValid
                      ? 'Valid address. Approving grants it the right to create competitions.'
                      : 'Not a Sui address — expected 0x followed by 64 hex characters.'}
                </small>
              </label>
              <div className="opgrid">
                <button
                  className="go"
                  disabled={!canAct || !orgValid || busy !== null}
                  onClick={() =>
                    canAct && cap && void run('allow', () => buildSetOrganiserAllowed(deployment, cap, org, true))
                  }
                >
                  {busy === 'allow'
                    ? 'Confirm in your wallet…'
                    : wrongChain
                      ? WRONG_CHAIN_MESSAGE
                      : !cap
                        ? 'Requires the PlatformCap'
                        : 'Approve this organiser'}
                </button>
                <button
                  className="go ghost"
                  disabled={!canAct || !orgValid || busy !== null}
                  onClick={() =>
                    canAct && cap && void run('revoke', () => buildSetOrganiserAllowed(deployment, cap, org, false))
                  }
                >
                  {busy === 'revoke' ? 'Confirm in your wallet…' : 'Withdraw approval'}
                </button>
              </div>
              <small className="warnline wide">
                Withdrawing approval stops an organiser starting anything new. It does not touch
                competitions they already created — entrants have paid into those, and their entries
                and refunds stay claimable.
              </small>
            </section>

            <section className="panel">
              <p className="label">New competitions</p>
              <div className="opgrid">
                <button
                  className="go"
                  disabled={!canAct || busy !== null || platform?.paused === false}
                  onClick={() => canAct && cap && void run('open', () => buildSetPaused(deployment, cap, false))}
                >
                  {busy === 'open' ? 'Confirm…' : platform?.paused === false ? 'Already open' : 'Allow new competitions'}
                </button>
                <button
                  className="go"
                  disabled={!canAct || busy !== null || platform?.paused === true}
                  onClick={() => canAct && cap && void run('pause', () => buildSetPaused(deployment, cap, true))}
                >
                  {busy === 'pause' ? 'Confirm…' : platform?.paused === true ? 'Already paused' : 'Pause new competitions'}
                </button>
              </div>
              <small className="warnline">
                Pausing stops new competitions being created. It cannot touch one already running:
                a lever that froze live competitions would make ProtocolX a party to somebody else’s
                promotion, and their entrants would have to trust us not to pull it.
              </small>
            </section>

            <section className="panel">
              <p className="label">Treasury</p>
              <p className="muted">
                Fees collected from completed competitions accumulate here and can be withdrawn to
                the wallet holding the PlatformCap.
              </p>
              <div className="opgrid">
                <button
                  className="go"
                  disabled={!canAct || busy !== null || !platform?.treasury || platform.treasury === 0n}
                  onClick={() =>
                    canAct &&
                    cap &&
                    account &&
                    platform?.treasury &&
                    void run('withdraw', () =>
                      buildWithdrawPlatform(deployment, cap, platform.treasury!, account.address),
                    )
                  }
                >
                  {busy === 'withdraw'
                    ? 'Confirm…'
                    : platform && platform.treasury === null
                      ? <span className="mono muted">not measured</span>
                      : platform?.treasury
                        ? `Withdraw ${formatMinor(platform.treasury, D, S)}`
                        : 'Nothing to withdraw'}
                </button>
              </div>
            </section>
          </>
        )}

        {error && (
          <section className="error">
            <strong>Failed</strong>
            <p>{error}</p>
          </section>
        )}
        {digest && (
          <section className="done">
            <strong>Done</strong>
            <dl>
              <div>
                <dt>Transaction</dt>
                <dd>
                  <a
                    className="digest"
                    href={`https://suiscan.xyz/mainnet/tx/${digest}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <code>{digest}</code>
                  </a>
                </dd>
              </div>
            </dl>
          </section>
        )}

      </main>
      <V3Footer lastSettlement={null} />
    </div>
  );
}
