// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { useCallback, useState } from 'react';
import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
  useSignPersonalMessage,
} from '@mysten/dapp-kit';

import { buildSetOrganiserAllowed } from '../chain/client';
import { DEPLOYMENT, SUI_CHAIN } from '../chain/deployments';
import { isWrongChain, WRONG_CHAIN_MESSAGE } from '../chain/network';
import { challengeMessage, type AdminCredential } from '../lib/admin-challenge';
import { APPLICATION_STATUS_LABELS, type ApplicationStatus } from '../domain/application';
import {
  reviewQueue,
  verifyReadBack,
  recordApproval,
  rejectApplication,
  recordRevocation,
} from './applications-actions';

/**
 * The organiser review queue.
 *
 * # Why this replaces typing an address into a box
 *
 * Approval writes a wallet to the on-chain allowlist, permanently and publicly. Previously the
 * only way to do it was to paste an address — with nothing attached to it. The approver had no
 * entity name, no register, no jurisdiction and no record of what they were agreeing to, which
 * made D-135 ("only legally registered raffle businesses") an intention rather than a control.
 *
 * # The read-back, and the mistake the first version made
 *
 * D-140 names the weak joint: the contract binds admission to an *address* and cannot read a
 * company name, so nothing on chain checks that the organiser is who they claim. The only place it
 * gets checked is a human comparing the application against the register, and
 * `ORGANISER-ADMISSION.md` §5 says plainly that a manual step will be forgotten unless written
 * down.
 *
 * So Approve stays disabled until the reviewer types the registration number they found on the
 * register. **The first version then printed that number in the card directly above the field.**
 * The reviewer could read it off the screen and type it back without ever opening a register — the
 * control was decorative, in exactly the way this repository has documented before: a test whose
 * fixture zeroes the parameter under test proves nothing.
 *
 * The number is no longer shown. The card gives the legal name, the register and the jurisdiction
 * — enough to *find* the company — and the number must come from the register itself. A match is
 * then evidence that the applicant's claim and the public record agree, which is the whole
 * question. Found by CodeRabbit on PR #4.
 *
 * # Authentication
 *
 * Every server action authenticates a signed, time-bounded challenge whose signer is checked to
 * hold the `PlatformCap` on chain. The page's own cap check decides what is *displayed*; that one
 * decides what is *served*.
 *
 * The credential is minted per action rather than at sign-in. The window is five minutes and the
 * read-back deliberately sends the reviewer to an external register, which routinely takes longer
 * — the first version discarded their typed read-back and every pending note when it aged out.
 */

interface Row {
  id: string;
  walletAddress: string;
  organiserLegalName: string;
  registerName: string;
  // No registrationNumber. It is what the reviewer must obtain from the register, so it is never
  // sent to the browser — the server compares the typed value and returns only a verdict.
  organiserCountry: string;
  organiserState: string | null;
  contactName: string;
  organiserEmail: string;
  websiteUrl: string | null;
  intendedCompetitionType: string;
  status: ApplicationStatus;
  createdAt: string;
  reviewedNote: string | null;
  approvalTxDigest: string | null;
}

export function ApplicationQueue({ capId }: { capId: string | null }) {
  const account = useCurrentAccount();
  const { mutateAsync: signPersonalMessage } = useSignPersonalMessage();
  const { mutateAsync: signAndExecute } = useSignAndExecuteTransaction();

  // A marker only — never a stored credential. See `freshCred`.
  const [signedIn, setSignedIn] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [readBack, setReadBack] = useState<Record<string, string>>({});
  const [note, setNote] = useState<Record<string, string>>({});

  // The capability is read from mainnet regardless of where the wallet is pointed, so a signature
  // produced on another chain cannot execute against it. Guarding here means the reviewer is told
  // why, rather than meeting a generic failure after signing.
  const wrongChain = account != null && isWrongChain(account.chains);

  /**
   * Mint a credential for one call.
   *
   * Never cached. A credential taken at sign-in expires during the very workflow this queue asks
   * for — look the company up on a register, come back, type the number — and the reviewer would
   * lose everything they had typed to a re-authentication.
   */
  const freshCred = useCallback(async (): Promise<AdminCredential | null> => {
    if (!account) return null;
    const issuedAtMs = Date.now();
    const message = new TextEncoder().encode(challengeMessage(account.address, issuedAtMs));
    const { signature } = await signPersonalMessage({ message });
    return { address: account.address, issuedAtMs, signature };
  }, [account, signPersonalMessage]);

  /** A credential or a thrown error — approve needs one before signing and one after. */
  const requireCred = useCallback(async (): Promise<AdminCredential> => {
    const c = await freshCred();
    if (!c) throw new Error('no wallet connected');
    return c;
  }, [freshCred]);

  /** Load the queue. Used for both the initial sign-in and every refresh. */
  const load = useCallback(
    async (marker: string) => {
      setBusy(marker);
      setError(null);
      try {
        const cred = await freshCred();
        if (!cred) return false;
        const res = await reviewQueue(cred);
        if (!res.ok) {
          setError(res.reason);
          return false;
        }
        setRows(res.applications as Row[]);
        setSignedIn(true);
        return true;
      } catch (err) {
        console.error('queue: load failed', err);
        setError('Could not load the queue. The signature was refused or the request failed.');
        return false;
      } finally {
        setBusy(null);
      }
    },
    [freshCred],
  );

  /**
   * Approve: chain first, record second.
   *
   * If the transaction succeeds and the record fails, the organiser can create and the queue looks
   * stale — recoverable, and visible. Reversed, the queue would say someone is approved while the
   * contract refuses them, which is the one thing this record must never claim.
   */
  const approve = useCallback(
    async (row: Row) => {
      if (!capId || wrongChain) return;
      const typed = readBack[row.id]?.trim() ?? '';
      if (!typed) return;
      setError(null);
      setBusy(row.id);
      try {
        // Verified before anything is signed. The browser no longer holds the number, and an
        // on-chain grant must never be the thing that discovers a mismatch.
        const check = await verifyReadBack(await requireCred(), row.id, typed);
        if (!check.ok) {
          setError(check.reason);
          return;
        }
        if (!check.matches) {
          setError(
            'That registration number does not match this application. Check you have the right ' +
              'entity on the register before approving.',
          );
          return;
        }
        const tx = buildSetOrganiserAllowed(DEPLOYMENT, capId, row.walletAddress, true);
        const result = await signAndExecute({ transaction: tx, chain: SUI_CHAIN });
        const digest = result?.digest;
        if (!digest) {
          setError('The approval transaction returned no digest, so it was not recorded.');
          return;
        }
        const cred = await freshCred();
        if (!cred) {
          setError(
            `Approved on chain (${digest.slice(0, 8)}…) but the record could not be signed for. ` +
              'Re-run Approve to record it; the chain grant already stands.',
          );
          return;
        }
        const rec = await recordApproval(cred, row.id, digest, typed);
        if (!rec.ok) {
          // Do NOT refresh here. `load` clears the error, and this is the message that reports
          // the chain grant landing while the record did not — losing it would leave the
          // reviewer believing the decision was fully recorded.
          setError(rec.reason);
          return;
        }
        await load('refresh');
      } catch (err) {
        console.error('queue: approve failed', err);
        setError('The approval did not complete. Nothing was granted.');
      } finally {
        setBusy(null);
      }
    },
    [capId, wrongChain, readBack, signAndExecute, freshCred, requireCred, load],
  );

  const reject = useCallback(
    async (row: Row) => {
      const reason = note[row.id]?.trim();
      if (!reason) return;
      setError(null);
      setBusy(row.id);
      try {
        const cred = await freshCred();
        if (!cred) return;
        const res = await rejectApplication(cred, row.id, reason);
        if (!res.ok) {
          setError(res.reason);
          return;
        }
        await load('refresh');
      } catch (err) {
        // Without this the promise rejected out of `void reject(row)`, `busy` cleared, and the
        // reviewer was shown nothing at all — a decision that silently did not happen.
        console.error('queue: reject failed', err);
        setError('The decision was not recorded. Nothing was changed.');
      } finally {
        setBusy(null);
      }
    },
    [note, freshCred, load],
  );

  const revoke = useCallback(
    async (row: Row) => {
      if (!capId || wrongChain) return;
      const reason = note[row.id]?.trim();
      if (!reason) return;
      setError(null);
      setBusy(row.id);
      try {
        const tx = buildSetOrganiserAllowed(DEPLOYMENT, capId, row.walletAddress, false);
        const result = await signAndExecute({ transaction: tx, chain: SUI_CHAIN });
        // The first version recorded the revocation whether or not the transaction landed, so a
        // refused signature produced a record saying approval had been withdrawn while the
        // organiser could still create.
        if (!result?.digest) {
          setError('The revocation transaction returned no digest, so nothing was recorded.');
          return;
        }
        const cred = await freshCred();
        if (!cred) {
          setError('Revoked on chain, but the record could not be signed for. Re-run to record it.');
          return;
        }
        const res = await recordRevocation(cred, row.id, reason);
        if (!res.ok) {
          setError(res.reason);
          return;
        }
        await load('refresh');
      } catch (err) {
        console.error('queue: revoke failed', err);
        setError('The revocation did not complete.');
      } finally {
        setBusy(null);
      }
    },
    [capId, wrongChain, note, signAndExecute, freshCred, load],
  );

  if (!account) return null;

  if (!signedIn) {
    return (
      <section className="panel">
        <p className="label">Organiser applications</p>
        <p className="muted">
          The queue holds applicants&rsquo; contact details and registration numbers, so it is
          served only to a signed request from a capability holder. Signing costs nothing and moves
          nothing.
        </p>
        <button type="button" onClick={() => void load('signin')} disabled={busy === 'signin'}>
          {busy === 'signin' ? 'Waiting for signature…' : 'Sign in to the review queue'}
        </button>
        {error ? <p className="err" role="alert">{error}</p> : null}
      </section>
    );
  }

  const pending = (rows ?? []).filter((r) => r.status === 'pending');
  const decided = (rows ?? []).filter((r) => r.status !== 'pending');

  return (
    <section className="panel">
      <p className="label">Organiser applications</p>

      {wrongChain ? <p className="err" role="alert">{WRONG_CHAIN_MESSAGE}</p> : null}
      {error ? <p className="err" role="alert">{error}</p> : null}

      <div className="queue-head">
        <span className="muted">
          {pending.length} awaiting review · {decided.length} decided
        </span>
        <button type="button" onClick={() => void load('refresh')} disabled={busy === 'refresh'}>
          {busy === 'refresh' ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {pending.length === 0 ? (
        <p className="muted">Nothing is waiting for a decision.</p>
      ) : null}

      {pending.map((row) => {
        const typed = readBack[row.id]?.trim() ?? '';
        return (
          <article key={row.id} className="application">
            <header>
              <h3>{row.organiserLegalName}</h3>
              <span className="badge">{APPLICATION_STATUS_LABELS[row.status]}</span>
            </header>

            {/* Deliberately no registration number here. It is what the reviewer must obtain from
                the register, and printing it beside the field that asks for it turns the check
                into a copy. */}
            <dl>
              <div><dt>Register</dt><dd>{row.registerName}</dd></div>
              <div>
                <dt>Jurisdiction</dt>
                <dd>{row.organiserCountry}{row.organiserState ? `-${row.organiserState}` : ''}</dd>
              </div>
              <div><dt>Contact</dt><dd>{row.contactName} · {row.organiserEmail}</dd></div>
              {row.websiteUrl ? (
                <div>
                  <dt>Website</dt>
                  <dd><a href={row.websiteUrl} target="_blank" rel="noreferrer noopener">{row.websiteUrl}</a></dd>
                </div>
              ) : null}
              <div><dt>Intends to run</dt><dd>{row.intendedCompetitionType.replace(/_/g, ' ')}</dd></div>
              <div><dt>Wallet</dt><dd><code className="addr">{row.walletAddress}</code></dd></div>
              <div><dt>Applied</dt><dd>{new Date(row.createdAt).toLocaleString()}</dd></div>
            </dl>

            <div className="readback">
              <label>
                <span>Registration number, from the register</span>
                <input
                  value={readBack[row.id] ?? ''}
                  onChange={(e) => setReadBack((s) => ({ ...s, [row.id]: e.target.value }))}
                  placeholder="As shown on the register"
                />
                <small>
                  Look <strong>{row.organiserLegalName}</strong> up on {row.registerName} and enter
                  the number recorded there. It is not shown here on purpose — a match is evidence
                  that the applicant&rsquo;s claim and the public record agree, and that is the only
                  point at which the claimed identity is ever actually checked.
                </small>

              </label>
            </div>

            <div className="row-actions">
              <button
                type="button"
                className="primary"
                disabled={!typed || busy === row.id || !capId || wrongChain}
                onClick={() => void approve(row)}
                title={
                  wrongChain
                    ? WRONG_CHAIN_MESSAGE
                    : typed
                      ? 'Checks the number, then writes this address to the on-chain allowlist'
                      : 'Enter the registration number from the register first'
                }
              >
                {busy === row.id ? 'Working…' : 'Approve and register on chain'}
              </button>

              <label className="reject">
                <input
                  value={note[row.id] ?? ''}
                  onChange={(e) => setNote((s) => ({ ...s, [row.id]: e.target.value }))}
                  placeholder="Reason, shown to the applicant"
                />
                <button
                  type="button"
                  disabled={!note[row.id]?.trim() || busy === row.id}
                  onClick={() => void reject(row)}
                >
                  Decline
                </button>
              </label>
            </div>
          </article>
        );
      })}

      {decided.length > 0 ? (
        <details className="decided">
          <summary>{decided.length} decided</summary>
          {decided.map((row) => (
            <article key={row.id} className="application decided-row">
              <header>
                <h3>{row.organiserLegalName}</h3>
                <span className="badge">{APPLICATION_STATUS_LABELS[row.status]}</span>
              </header>
              <dl>
                <div><dt>Wallet</dt><dd><code className="addr">{row.walletAddress}</code></dd></div>
                {row.approvalTxDigest ? (
                  <div><dt>Approval tx</dt><dd><code>{row.approvalTxDigest}</code></dd></div>
                ) : null}
                {row.reviewedNote ? <div><dt>Note</dt><dd>{row.reviewedNote}</dd></div> : null}
              </dl>
              {row.status === 'approved' ? (
                <div className="row-actions">
                  <label className="reject">
                    <input
                      value={note[row.id] ?? ''}
                      onChange={(e) => setNote((s) => ({ ...s, [row.id]: e.target.value }))}
                      placeholder="Reason for withdrawing approval"
                    />
                    <button
                      type="button"
                      disabled={!note[row.id]?.trim() || busy === row.id || !capId || wrongChain}
                      onClick={() => void revoke(row)}
                    >
                      Withdraw approval
                    </button>
                  </label>
                  <p className="muted">
                    Stops this organiser starting anything new. Competitions they already created
                    are untouched — entrants have paid into those.
                  </p>
                </div>
              ) : null}
            </article>
          ))}
        </details>
      ) : null}
    </section>
  );
}
