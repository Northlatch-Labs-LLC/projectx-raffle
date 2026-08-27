// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConnectButton, useCurrentAccount, useSignPersonalMessage } from '@mysten/dapp-kit';

import { V3Footer, V3Nav } from '../../v3/Chrome';
import { v3Fonts } from '../../v3/fonts';
import v3s from '../../v3.module.css';
import {
  validateApplication,
  hasApplicationErrors,
  type ApplicationInput,
  type ApplicationErrors,
} from '../../domain/application';
import { COMPETITION_TYPES, COMPETITION_TYPE_LABELS } from '../../domain/onboarding';
import { applyAsOrganiser, myApplication, type ApplicationStateView } from './actions';
import { applicantChallengeMessage, type WalletCredential } from '../../lib/admin-challenge';

/**
 * Apply to run competitions.
 *
 * # The step that did not exist
 *
 * Until now the console told an unapproved organiser "send us this address and we will confirm"
 * — with no form, no destination, and no record. The only contact route on the page sat inside an
 * interim notice that stopped rendering when `NEXT_PUBLIC_DRAW_CREATION` was set to `true`, so in
 * practice there was nowhere to apply at all.
 *
 * Worse, the facts an approver needs in order to decide were collected on the *create a
 * competition* form, which `create_raffle_v2` refuses unless the address is already admitted. The
 * information required to approve someone could only be submitted by someone already approved.
 * This page breaks that circle.
 *
 * # Nothing here grants anything
 *
 * Submitting writes one `pending` row. No chain transaction is built, nothing is executed, and the
 * allowlist is untouched until a human approves. That is why this is the one form on the service
 * an unapproved wallet may submit.
 *
 * It is not, however, anonymous. Submitting and reading both require a personal-message signature
 * proving the wallet is the caller's — a signature costs nothing and moves nothing, but without it
 * anyone could file an application under someone else's address (locking the real owner out, since
 * only one pending row per wallet is allowed) or read an applicant's legal name and refusal note
 * knowing only their on-chain address.
 */
export default function ApplyPage() {
  const account = useCurrentAccount();
  const { mutateAsync: signPersonalMessage } = useSignPersonalMessage();

  const [organiserLegalName, setLegalName] = useState('');
  const [registerName, setRegisterName] = useState('');
  const [registrationNumber, setRegNo] = useState('');
  const [organiserCountry, setCountry] = useState('');
  const [organiserState, setState] = useState('');
  const [contactName, setContactName] = useState('');
  const [organiserEmail, setEmail] = useState('');
  const [websiteUrl, setWebsite] = useState('');
  const [intendedCompetitionType, setType] = useState('');
  const [acceptedTerms, setAccepted] = useState(false);

  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<ApplicationErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [existing, setExisting] = useState<ApplicationStateView | null>(null);

  /**
   * Sign a fresh challenge for this address.
   *
   * Never cached. The window is five minutes and a long form routinely outlives it, so a
   * credential taken at page load would be stale exactly when the applicant finally presses
   * submit — which is the failure the review queue had.
   */
  const signFor = useCallback(async (): Promise<WalletCredential | null> => {
    if (!account) return null;
    const issuedAtMs = Date.now();
    const message = new TextEncoder().encode(applicantChallengeMessage(account.address, issuedAtMs));
    const { signature } = await signPersonalMessage({ message });
    return { address: account.address, issuedAtMs, signature };
  }, [account, signPersonalMessage]);

  const input: ApplicationInput = useMemo(
    () => ({
      walletAddress: account?.address ?? '',
      organiserLegalName,
      registerName,
      registrationNumber,
      organiserCountry,
      organiserState,
      contactName,
      organiserEmail,
      websiteUrl,
      intendedCompetitionType,
      acceptedTerms,
    }),
    [
      account, organiserLegalName, registerName, registrationNumber, organiserCountry,
      organiserState, contactName, organiserEmail, websiteUrl, intendedCompetitionType,
      acceptedTerms,
    ],
  );

  const problems = validateApplication(input);
  // Server-side problems outrank the local copy: the server is the gate, this is the preview.
  const errors: ApplicationErrors = { ...problems, ...serverErrors };
  const show = (k: keyof ApplicationInput) => (touched ? errors[k] : undefined);

  // What this wallet already has, so an applicant is never invited to apply twice.
  useEffect(() => {
    if (!account) {
      setExisting(null);
      return;
    }
    // Deliberately NOT fetched automatically. Reading an application requires a signature, and
    // prompting a wallet on page load — before the visitor has asked for anything — trains people
    // to approve signature requests they did not initiate. They ask for it instead.
    setExisting(null);
  }, [account]);

  const checkExisting = useCallback(async () => {
    setFailure(null);
    try {
      const cred = await signFor();
      if (!cred) return;
      setExisting(await myApplication(cred));
    } catch {
      setFailure('The signature was refused, so we could not look up your application.');
    }
  }, [signFor]);

  const submit = useCallback(async () => {
    setTouched(true);
    setFailure(null);
    setServerErrors({});
    if (!account) return;
    if (hasApplicationErrors(validateApplication(input))) return;

    setBusy(true);
    let cred: WalletCredential | null = null;
    try {
      cred = await signFor();
    } catch {
      // A refused signature is not a connection problem, and saying so sends the applicant to
      // check the wrong thing. `checkExisting` already separated these; this now matches it.
      setFailure('The signature was refused, so nothing was submitted. Approve it to apply.');
      setBusy(false);
      return;
    }
    try {
      if (!cred) {
        setFailure('Connect a wallet before submitting.');
        return;
      }
      const res = await applyAsOrganiser(input, cred);
      if (res.ok) {
        setSubmitted(true);
        return;
      }
      if ('errors' in res) setServerErrors(res.errors);
      else setFailure(res.failure);
    } catch (err) {
      // A thrown action means the request never completed. Say so plainly rather than leaving the
      // applicant unsure whether they have applied.
      console.error('apply: submit threw', err);
      setFailure('Your application was not submitted. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }, [account, input, signFor]);

  if (submitted) {
    return (
      <div className={`${v3s.page} ${v3Fonts}`}>
        <V3Nav />
        <main className="wrap">
          <section className="panel notice">
            <h1>Application received</h1>
            <p>
              We have your details and will review them against the register you named. You will
              hear from us at <strong>{organiserEmail}</strong>.
            </p>
            <p className="muted">
              Applications are reviewed by hand, not automatically, so a decision is not immediate;
              we would rather not quote a turnaround we have not committed to keeping.
            </p>
            <p className="muted">
              Approval binds to this wallet: <code>{account?.address}</code>. When it is granted,
              the organiser console opens for this address with nothing further to do — you will
              not need to reconnect or re-enter anything.
            </p>
            <p className="muted">
              Nothing has been created on chain, and nothing has been charged.
            </p>
          </section>
        </main>
        <V3Footer lastSettlement={null} />
      </div>
    );
  }

  return (
    <div className={`${v3s.page} ${v3Fonts}`}>
      <V3Nav />
      <main className="wrap">
        <section className="hero">
          <p className="promoter">Organisers</p>
          <h1>Apply to run competitions</h1>
          <p className="lede">
            Competitions on this service are run by their organiser, not by us. That is only true
            if there is a named, registered organiser behind each one — so admission is by
            application, and every applicant is checked against a company register before their
            wallet can create anything.
          </p>
        </section>

        {/* The sequence, stated before the form. An applicant should know what they are entering
            and how long it takes, not discover the shape of it one step at a time. */}
        <section className="panel steps">
          <h2>How admission works</h2>
          <ol>
            <li>
              <strong>You apply</strong> — this form. Your registered entity, the register you are
              listed in, and the wallet you will create from.
            </li>
            <li>
              <strong>We verify</strong> — we check your entity against the register you named and
              confirm the licence position for your jurisdiction.
            </li>
            <li>
              <strong>Your wallet is registered on chain</strong> — approval writes your address to
              the platform&rsquo;s allowlist. It is a public, permanent record that this address was
              admitted.
            </li>
            <li>
              <strong>You can create competitions</strong> — the console opens for your address.
              Until step 3 the contract refuses creation, whatever the interface shows.
            </li>
          </ol>
          <p className="muted">
            Read the <a href="/legal/organiser-terms">Organiser Terms</a> before applying. They set
            out what you warrant as the promoter of a competition.
          </p>
        </section>

        {!account ? (
          <section className="panel notice">
            <h2>Connect the wallet you will create from</h2>
            <p className="muted">
              Approval binds to a single address — the contract has no other way to know who you
              are. Connect the wallet you intend to use, not a personal one.
            </p>
            <ConnectButton />
          </section>
        ) : null}

        {existing && existing.status === 'pending' ? (
          <section className="panel notice">
            <h2>You already have an application with us</h2>
            <p className="muted">
              Submitted {new Date(existing.submittedAt ?? Date.now()).toLocaleDateString()} for{' '}
              <strong>{existing.organiserLegalName}</strong>. There is nothing more to do — we will
              email you the outcome. Applying again will be refused.
            </p>
          </section>
        ) : null}

        {existing && existing.status === 'approved' ? (
          <section className="panel notice">
            <h2>This wallet is already approved</h2>
            <p className="muted">
              <strong>{existing.organiserLegalName}</strong> is admitted. Go to the{' '}
              <a href="/organiser">organiser console</a> to create a competition.
            </p>
          </section>
        ) : null}

        {existing && existing.status === 'rejected' ? (
          <section className="panel notice">
            <h2>A previous application was not approved</h2>
            {existing.reviewedNote ? <p className="muted">Reason given: {existing.reviewedNote}</p> : null}
            <p className="muted">
              You may apply again below if the position has changed.
            </p>
          </section>
        ) : null}

        {existing && existing.status === 'withdrawn' ? (
          <section className="panel notice">
            <h2>Approval for this wallet was withdrawn</h2>
            {existing.reviewedNote ? <p className="muted">Reason given: {existing.reviewedNote}</p> : null}
            <p className="muted">
              You may apply again below if the position has changed. Competitions you already
              created are unaffected — withdrawal stops new ones only.
            </p>
          </section>
        ) : null}

        {existing && existing.status === 'unauthorised' ? (
          <section className="panel notice">
            <h2>We could not verify that wallet</h2>
            <p className="muted">
              The signature was refused or did not match the connected address. You can still apply
              below.
            </p>
          </section>
        ) : null}

        {existing && existing.status === 'unknown' ? (
          <section className="panel notice">
            <h2>We could not check your existing applications</h2>
            <p className="muted">
              You can still submit, but if you have applied before this may be refused as a
              duplicate. That is not a fault with your details.
            </p>
          </section>
        ) : null}

        {account && !existing ? (
          <section className="panel notice">
            <h2>Already applied with this wallet?</h2>
            <p className="muted">
              Check before filling the form in again. This asks your wallet for a signature so we
              can be sure the application is yours — it costs nothing and moves nothing.
            </p>
            <button type="button" onClick={() => void checkExisting()}>
              Check my application status
            </button>
          </section>
        ) : null}

        {account && existing?.status !== 'pending' && existing?.status !== 'approved' ? (
          <>
            <section className="panel form">
              <h2>Your organisation</h2>

              <label className="wide">
                <span>Registered legal name</span>
                <input
                  value={organiserLegalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="Exactly as it appears on the register"
                />
                <small>
                  This is checked against the register entry, and it is the name written on chain
                  when you create a competition. It cannot be changed afterwards.
                </small>
                {show('organiserLegalName') ? <em className="err">{show('organiserLegalName')}</em> : null}
              </label>

              <label>
                <span>Register</span>
                <input
                  value={registerName}
                  onChange={(e) => setRegisterName(e.target.value)}
                  placeholder="Companies House"
                />
                <small>Where your company is listed.</small>
                {show('registerName') ? <em className="err">{show('registerName')}</em> : null}
              </label>

              <label>
                <span>Registration number</span>
                <input
                  value={registrationNumber}
                  onChange={(e) => setRegNo(e.target.value)}
                  placeholder="09876543"
                />
                <small>The number we look you up by.</small>
                {show('registrationNumber') ? <em className="err">{show('registrationNumber')}</em> : null}
              </label>

              <label>
                <span>Country of registration</span>
                <input
                  value={organiserCountry}
                  onChange={(e) => setCountry(e.target.value.toUpperCase())}
                  maxLength={2}
                  placeholder="GB"
                />
                <small>Two-letter code. Decides which rules apply to you.</small>
                {show('organiserCountry') ? <em className="err">{show('organiserCountry')}</em> : null}
              </label>

              <label>
                <span>State or province {organiserCountry === 'US' ? '' : '(if applicable)'}</span>
                <input
                  value={organiserState}
                  onChange={(e) => setState(e.target.value.toUpperCase())}
                  maxLength={3}
                  placeholder="NY"
                />
                <small>Required for US registrations — rules are applied per state.</small>
                {show('organiserState') ? <em className="err">{show('organiserState')}</em> : null}
              </label>

              <label>
                <span>Website (optional)</span>
                <input
                  value={websiteUrl}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://"
                />
                {show('websiteUrl') ? <em className="err">{show('websiteUrl')}</em> : null}
              </label>
            </section>

            <section className="panel form">
              <h2>Contact</h2>

              <label>
                <span>Your name</span>
                <input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Who we deal with"
                />
                {show('contactName') ? <em className="err">{show('contactName')}</em> : null}
              </label>

              <label>
                <span>Email</span>
                <input
                  value={organiserEmail}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                />
                <small>We send the outcome here; this address is not published. If you are approved, the contact email you give when creating a competition IS published on that competition&rsquo;s page — entrants must be able to reach the promoter.</small>
                {show('organiserEmail') ? <em className="err">{show('organiserEmail')}</em> : null}
              </label>
            </section>

            <section className="panel form">
              <h2>What you intend to run</h2>
              <label className="wide">
                <span>Competition structure</span>
                <select
                  value={intendedCompetitionType}
                  onChange={(e) => setType(e.target.value)}
                >
                  <option value="">Choose…</option>
                  {COMPETITION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {COMPETITION_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
                <small>
                  These are the three lawful shapes this service hosts. Each competition declares
                  its own structure when you create it; this tells us what to check for.
                </small>
                {show('intendedCompetitionType') ? (
                  <em className="err">{show('intendedCompetitionType')}</em>
                ) : null}
              </label>
            </section>

            <section className="panel form">
              <h2>Wallet and terms</h2>
              <p className="muted">
                Approval binds to this address. The contract has no other way to identify you, so
                make sure it is the one you will create from.
              </p>
              <p className="addr"><code>{account.address}</code></p>
              {show('walletAddress') ? <em className="err">{show('walletAddress')}</em> : null}

              <label className="check">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAccepted(e.target.checked)}
                />
                <span>
                  I have read and accept the <a href="/legal/organiser-terms">Organiser Terms</a>,
                  and I am authorised to bind the entity named above.
                </span>
              </label>
              <small className="muted">
                Your acceptance is recorded against a cryptographic hash of the exact document
                shown to you today, so a later edit cannot change what you agreed to.
              </small>
              {show('acceptedTerms') ? <em className="err">{show('acceptedTerms')}</em> : null}
            </section>

            {failure ? (
              <section className="panel notice error" role="alert">
                <p>{failure}</p>
              </section>
            ) : null}

            <section className="panel actions">
              <button
                type="button"
                onClick={() => void submit()}
                disabled={busy}
                className="primary"
              >
                {busy ? 'Submitting…' : 'Submit application'}
              </button>
              <p className="muted">
                Nothing is created on chain and nothing is charged. Your wallet signs a message
                to prove the application is yours — it costs nothing and moves nothing. This
                sends your details to us for review.
              </p>
            </section>
          </>
        ) : null}
      </main>
      <V3Footer lastSettlement={null} />
    </div>
  );
}
