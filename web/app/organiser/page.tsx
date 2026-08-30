// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { submitOnboarding, linkCompetition } from './actions';
import {
  validateOnboarding,
  hasErrors,
  usesTemplateTerms,
  COMPETITION_TYPES,
  COMPETITION_TYPE_LABELS,
  type OnboardingInput,
  type FieldErrors,
} from '../domain/onboarding';
import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
  useSignPersonalMessage,
  useSuiClient,
} from '@mysten/dapp-kit';
import { V3Footer, V3Nav } from '../v3/Chrome';
import { v3Fonts } from '../v3/fonts';
import v3s from '../v3.module.css';
import { buildCreateRaffleTransaction, isOrganiserAllowed, readPlatform } from '../chain/client';
import { DEPLOYMENT, SUI_CHAIN } from '../chain/deployments';
import { isWrongChain, WRONG_CHAIN_MESSAGE } from '../chain/network';
import { RaffleError, formatMinor, MAX_DRAW_HORIZON_MS } from '../domain/raffle';
import { onboardingChallengeMessage, type WalletCredential } from '../lib/admin-challenge';

const HOUR = 3_600_000;

function toLocalInput(ms: number): string {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}
function fromLocalInput(v: string): number {
  const ms = new Date(v).getTime();
  return Number.isFinite(ms) ? ms : NaN;
}
/**
 * The ceiling the draw field carries, from the same constant `validateSpec` bounds against — so a
 * mistyped year is marked wrong in the field the organiser is looking at, next to the close it is
 * measured from. The refusal that counts is still `validateSpec`; this is a browser hint on a form
 * with no submit event, and it can be typed past. Undefined while the close is unreadable, because
 * a max computed from NaN is not a date.
 */
function drawMaxInput(closesAt: string): string | undefined {
  const c = fromLocalInput(closesAt);
  return Number.isFinite(c) ? toLocalInput(c + MAX_DRAW_HORIZON_MS) : undefined;
}
/** Decimal text to exact minor units. No float touches a price. */
function toMinor(text: string, decimals: number): bigint {
  const t = text.trim();
  if (!/^\d+(\.\d+)?$/.test(t)) throw new RaffleError('Ticket price must be a positive number.');
  const [whole, frac = ''] = t.split('.');
  if (frac.length > decimals) throw new RaffleError(`No more than ${decimals} decimal places.`);
  return BigInt(whole + frac.padEnd(decimals, '0'));
}

/**
 * Mirrors of the bounds in `raffle_v1::create_raffle_v2`.
 *
 * Duplicated deliberately so the form can reject a bad schedule before opening a wallet — but
 * duplication is why they drifted last time. Change one, change the other.
 */
const MIN_SALES_WINDOW_MS = 60_000;
const MIN_DRAW_GAP_MS = 60_000;
const MIN_OPERATOR_WINDOW_MS = 60_000;
const MAX_OPERATOR_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export default function OrganiserPage() {
  const client = useSuiClient();
  const account = useCurrentAccount();
  const { mutateAsync: signAndExecute } = useSignAndExecuteTransaction();
  const { mutateAsync: signPersonalMessage } = useSignPersonalMessage();

  const deployment = DEPLOYMENT;
  const now = useMemo(() => Date.now(), []);

  const [platform, setPlatform] = useState<{ feeBps: number; paused: boolean; rafflesCreated: number } | null>(null);
  const [platformError, setPlatformError] = useState<string | null>(null);
  /** `null` while unknown — distinct from `false`, which is a definite refusal. */
  const [admitted, setAdmitted] = useState<boolean | null>(null);

  const [legalName, setLegalName] = useState('');
  // Empty, deliberately. These fields were pre-filled with an invented competition — a Land Rover,
  // 50,000 tickets, a 5,000 minimum — and every one of them is written into the contract at
  // creation and can never be changed. An organiser who pressed create without editing them would
  // have published a prize they do not have, under their own legal name, permanently.
  //
  // A default is safe where it describes the mechanism and dangerous where it describes the offer.
  // The operator window below keeps its default for exactly that reason; these cannot.
  const [title, setTitle] = useState('');
  const [prize, setPrize] = useState('');
  const [price, setPrice] = useState('');
  const [totalTickets, setTotalTickets] = useState('');
  const [minTickets, setMinTickets] = useState('');
  const [maxPerEntrant, setMaxPerEntrant] = useState('');
  const [opensAt, setOpensAt] = useState(toLocalInput(now));
  const [closesAt, setClosesAt] = useState(toLocalInput(now + 72 * HOUR));
  const [drawAt, setDrawAt] = useState(toLocalInput(now + 73 * HOUR));
  const [windowHours, setWindowHours] = useState('1');

  // Onboarding (spec R3). Collected before anything is signed and recorded before the chain
  // transaction is built, so a competition cannot exist without an organiser behind it.
  const [orgCountry, setOrgCountry] = useState('');
  const [orgState, setOrgState] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [compType, setCompType] = useState('');
  const [prizeUsd, setPrizeUsd] = useState('');
  const [orgTermsUrl, setOrgTermsUrl] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [onbErrors, setOnbErrors] = useState<FieldErrors>({});

  const [busy, setBusy] = useState(false);
  const [digest, setDigest] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);
  // Kept separate from `txError`. The competition exists on chain by the time this can be set, so
  // presenting it as a creation failure would be false; what failed is the record behind it.
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    if (!deployment) { setPlatform(null); return; }
    readPlatform(client, deployment.platformId)
      .then((p) => { setPlatform(p); setPlatformError(null); })
      .catch((e) => { setPlatform(null); setPlatformError(e instanceof Error ? e.message : String(e)); });
  }, [client, deployment]);

  // Admission is per-address, so it is re-read whenever the connected wallet changes. Without the
  // reset an organiser switching from an admitted account to an unadmitted one would keep seeing
  // the previous answer and be invited to build a competition they cannot create.
  useEffect(() => {
    if (!deployment || !account) { setAdmitted(null); return; }
    let live = true;
    setAdmitted(null);
    isOrganiserAllowed(client, deployment, account.address)
      .then((ok) => { if (live) setAdmitted(ok); })
      .catch(() => { if (live) setAdmitted(false); });
    return () => { live = false; };
  }, [client, deployment, account]);

  /**
   * A fresh signature proving this wallet is the caller's.
   *
   * Minted per call, never stored: the window is five minutes and filling in a competition takes
   * longer, so a credential taken at page load would be stale exactly when it is needed.
   */
  const signOnboarding = useCallback(async (): Promise<WalletCredential | null> => {
    if (!account) return null;
    const issuedAtMs = Date.now();
    const message = new TextEncoder().encode(onboardingChallengeMessage(account.address, issuedAtMs));
    const { signature } = await signPersonalMessage({ message });
    return { address: account.address, issuedAtMs, signature };
  }, [account, signPersonalMessage]);

  const D = deployment?.decimals ?? 9;
  const S = deployment?.symbol ?? 'SUI';

  const built = useMemo(() => {
    try {
      if (!deployment) throw new RaffleError('The draw contract is not deployed.');
      const ticketPriceMinor = toMinor(price, D);
      const total = Number(totalTickets), min = Number(minTickets), cap = Number(maxPerEntrant);
      const o = fromLocalInput(opensAt), c = fromLocalInput(closesAt), dr = fromLocalInput(drawAt);
      // Mirrors what create_raffle_v2 asserts, so a mistake is caught before a wallet is opened
      // rather than as an abort code afterwards. It has to be kept in step with the contract:
      // between the 11 Aug upgrade and this edit it still mirrored v1, which meant a valid-looking
      // schedule passed here and aborted after the organiser had already signed.
      if (ticketPriceMinor <= 0n) throw new RaffleError('Ticket price must be greater than zero.');
      if (!Number.isInteger(total) || total < 1) throw new RaffleError('Total tickets must be at least 1.');
      if (!Number.isInteger(min) || min < 1 || min > total) throw new RaffleError('Minimum must be between 1 and the total — otherwise the competition could never succeed.');
      if (!Number.isInteger(cap) || cap < 1 || cap > total) throw new RaffleError('Maximum per entrant must be between 1 and the total.');
      if (!legalName.trim() || !title.trim() || !prize.trim()) throw new RaffleError('Legal name, title and prize are all required.');
      if (!(o < c)) throw new RaffleError('Sales must close after they open.');
      if (!(c >= Date.now() + MIN_SALES_WINDOW_MS))
        throw new RaffleError('Sales must still be running at least a minute from now — otherwise the competition is closed before anyone can enter it.');
      if (!(dr >= c + MIN_DRAW_GAP_MS))
        throw new RaffleError('The draw must be at least a minute after sales close. Sealing the entrant list is a separate transaction, and somebody has to make it first.');
      if (dr > c + MAX_DRAW_HORIZON_MS)
        throw new RaffleError('The draw must be within a year of the close — check the year on the draw date.');
      const win = Math.max(0, Number(windowHours)) * HOUR;
      if (!(win >= MIN_OPERATOR_WINDOW_MS))
        throw new RaffleError('Your exclusive window to run the draw must be at least a minute.');
      if (win > MAX_OPERATOR_WINDOW_MS)
        throw new RaffleError('Your exclusive window cannot exceed 7 days. Beyond that nobody else could ever run the draw, so an organiser who disappeared would strand the entrants’ money.');
      return { ok: true as const, ticketPriceMinor, total, min, cap, o, c, dr };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
  }, [deployment, price, D, totalTickets, minTickets, maxPerEntrant, legalName, title, prize, opensAt, closesAt, drawAt, windowHours]);

  // Memoised because `create` and `signOnboarding` list it as a dependency — a fresh object every
  // render would rebuild both callbacks every render.
  const onboarding: OnboardingInput = useMemo(() => ({
    organiserLegalName: legalName,
    organiserCountry: orgCountry,
    organiserState: orgState,
    organiserEmail: orgEmail,
    competitionType: compType,
    prizeDescription: prize,
    prizeValueUsd: prizeUsd,
    organiserTermsUrl: orgTermsUrl,
    organiserTermsText: '',
    acceptedTerms: accepted,
    acceptedByAddress: account?.address ?? '',
  }), [legalName, orgCountry, orgState, orgEmail, compType, prize, prizeUsd, orgTermsUrl, accepted, account?.address]);
  // Same rules the server runs. This copy is feedback; the server's copy is the gate.
  const onboardingProblems = validateOnboarding(onboarding);

  const create = useCallback(async () => {
    if (!built.ok || !deployment || !account) return;
    setBusy(true); setTxError(null); setLinkError(null); setOnbErrors({});
    try {
      /*
        The gate, in the only order that is safe.

        The organiser record is written BEFORE the chain transaction is built. If it were the
        other way round, a failed write would leave a competition live on chain with no organiser
        behind it — no named operator, no accepted terms, nothing to put in the disclosure block.
        That is precisely the state R3 exists to make impossible.

        The reverse failure is harmless: a record with no competition is an abandoned draft.

        The server re-runs every validation rule. The client already ran them for feedback, but
        the client is the party being screened.
      */
      // One signature proves the wallet before anything is written. It costs nothing and moves
      // nothing; without it this action wrote an append-only acceptance row naming any address a
      // caller chose.
      const onbCred = await signOnboarding();
      if (!onbCred) {
        setTxError('Connect a wallet before creating a competition.');
        return;
      }
      const recorded = await submitOnboarding(
        { ...onboarding, acceptedByAddress: account.address },
        onbCred,
      );
      if (!recorded.ok) {
        if ('errors' in recorded) {
          setOnbErrors(recorded.errors);
          setTxError('Your organiser details were refused. Nothing was signed.');
        } else {
          setTxError(recorded.failure);
        }
        return;
      }

      const tx = buildCreateRaffleTransaction({
        deployment,
        sender: account.address,
        organiserLegalName: legalName,
        title,
        prize,
        ticketPriceMinor: built.ticketPriceMinor,
        totalTickets: built.total,
        minTickets: built.min,
        maxPerEntrant: built.cap,
        opensAtMs: built.o,
        closesAtMs: built.c,
        drawAtMs: built.dr,
        operatorWindowMs: Math.max(0, Number(windowHours)) * HOUR,
      });
      const res = await signAndExecute({ transaction: tx, chain: SUI_CHAIN });
      setDigest(res.digest);

      /*
        Bind the record to the competition it produced. A failure here does not undo anything —
        the competition exists and the acceptance is stored — but the disclosure block would show
        "not recorded", so it is reported rather than swallowed.

        Only the digest is sent. The server reads the created competition's id and its organiser
        from the chain itself, which is why nothing is signed here: `onbCred` was signed before the
        wallet prompt, and reusing it after the prompt, the organiser's attention and the wait for
        indexing meant a five-minute credential window had to cover all three. Past it the binding
        failed silently and the competition went live unattributed.
      */
      const linked = await linkCompetition(recorded.recordId, res.digest);
      if (!linked.ok) {
        console.error('raffle: could not link competition to organiser record', linked.reason);
        setLinkError(linked.reason);
      }
    } catch (e) {
      const d = e instanceof Error ? [e.message, (e as { cause?: unknown }).cause ? String((e as { cause?: unknown }).cause) : ''].filter(Boolean).join(' — ') : JSON.stringify(e);
      setTxError(d || 'The wallet returned an error with no message.');
      console.error('raffle: create failed', e);
    } finally { setBusy(false); }
  }, [built, deployment, account, legalName, title, prize, windowHours, signAndExecute, signOnboarding, onboarding]);

  /*
    Task R7 — interim mode.

    Public competition creation is closed until the organiser onboarding gate (R3) exists: a named
    organiser, a declared competition type, a screened country, and a stored acceptance of the
    Organiser Terms. Until every competition carries that record, the disclosure block on a
    competition page cannot be filled honestly, so no new competition may be created.

    This is a first-class blocker, checked ahead of the wallet and ahead of the form, because it
    is a policy decision rather than a transient chain state. The on-chain allowlist already
    refuses an unadmitted address; this refuses everyone at the interface, which is the stricter
    of the two and the one that can be lifted the moment R3 ships.

    Fails closed: only the exact string 'true' opens it. Unset, misspelled, '1', 'TRUE' all keep
    creation shut — a typo in an environment variable must not be able to open a legal gate.
  */
  const publicCreationOpen = process.env.NEXT_PUBLIC_DRAW_CREATION === 'true';

  const blocker =
    !publicCreationOpen
      ? 'New competitions are closed while organiser onboarding is being completed'
    : platform === null ? (platformError ?? 'Reading the platform…')
    : platform.paused ? 'The platform is not accepting new competitions'
    : !account ? 'Connect a wallet to create'
    : isWrongChain(account.chains) ? WRONG_CHAIN_MESSAGE
    : hasErrors(onboardingProblems) ? 'Complete the organiser details above'
    : !built.ok ? 'Fix the problem above'
    : null;

  // An unadmitted address never reaches the creation form.
  //
  // The contract refuses it regardless — `create_raffle_v2` aborts with `EOrganiserNotAllowed` —
  // so this is not the security boundary. It is the difference between a console that tells an
  // organiser what to do next and one that invites them to fill in a competition it already knows
  // it cannot create. The identity fields they would have filled in here now live on
  // /organiser/apply, which an unapproved wallet can actually submit.
  // `admitted` is `null` only while the chain read is IN FLIGHT. A failed read sets `false`, via
  // the catch on the effect above — so a node outage renders "Admission required" rather than a
  // spinner. That is the fail-closed direction and is deliberate, but it does mean the panel can
  // state a refusal it has not actually observed; the lede below is worded not to.
  //
  // Either way, anything other than a confirmed `true` withholds the creation form: an unresolved
  // read is not evidence of admission, and rendering the form invites an organiser to fill in a
  // competition the contract will refuse.
  //
  // `!account` is in this condition, and that is the point of this change. It used to read
  // `account && admitted !== true`, so the branch fired only AFTER a wallet was connected — which
  // means the one visitor who has learned nothing yet, the disconnected stranger arriving from an
  // advert, fell straight through to the creation form below. They met eighteen fields under
  // "Create a competition", a blocker reading "Connect a wallet to create", and no mention
  // anywhere that admission exists. The wall arrived at the moment they connected, after they had
  // filled the thing in. The comment further down already says admission should be "stated before
  // the form, not discovered at signing"; it simply was not true of the disconnected case.
  //
  // Three states share this panel and conflating them misleads in three different directions, so
  // they are named rather than inferred from a two-armed ternary:
  //
  //   disconnected — no wallet, so admission is UNKNOWN. Must not imply a refusal it has not
  //                  observed, and must not imply an approval either. An already-approved
  //                  organiser lands here too, and the copy has to be true for them as well.
  //   refused      — a definite `false`. Also where a failed chain read lands, fail-closed.
  //   checking     — the read is in flight with a wallet connected.
  const stage = !account ? 'disconnected' : admitted === false ? 'refused' : 'checking';

  if (!account || admitted !== true) {
    return (
      <div className={`${v3s.page} ${v3Fonts}`}>
        <V3Nav />
        <main>
          <section className="hero">
            <p className="promoter">Organiser console</p>
            <h1>
              {stage === 'disconnected'
                ? 'Approved organisers only'
                : stage === 'refused'
                  ? 'Admission required'
                  : 'Checking your admission…'}
            </h1>
            <p className="lede">
              {stage === 'disconnected'
                ? 'Competitions are created by approved organisers only, and approval binds to a single wallet address. Connect the wallet you were approved with, or apply below.'
                : stage === 'refused'
                  ? 'Competitions are created by approved organisers only. Approval binds to a wallet address, and this one is not on the platform allowlist.'
                  : 'Checking whether this wallet is on the platform allowlist.'}
            </p>
          </section>

          <section className="panel notice">
            <h2>Apply to run competitions</h2>
            <p className="muted">
              Every competition here names its organiser as the promoter, so we verify each one
              against a company register before their wallet can create anything. The application
              takes a few minutes.
            </p>
            <p className="actions">
              <a className="primary" href="/organiser/apply">Start an application</a>
            </p>
            {/* Only shown once there is an address to show. Printing this header with nothing
                under it was the disconnected case's other small lie. */}
            {account ? (
              <>
                <p className="muted">This is the address that would be approved:</p>
                <p className="addr"><code>{account.address}</code></p>
              </>
            ) : null}
            <p className="muted">
              Approval takes effect immediately and does not require you to reconnect. Read the{' '}
              <a href="/legal/organiser-terms">Organiser Terms</a> before you apply.
            </p>
          </section>
        </main>
        <V3Footer lastSettlement={null} />
      </div>
    );
  }

  // While public creation is closed, `blocker` above refuses every caller on the flag alone, so
  // the form below cannot be submitted by anyone who reaches it. Rendering all eighteen fields
  // under an H1 reading "Create a competition", with a note in the middle saying creation is shut,
  // reads as a mockup rather than a business — and it was the point organisers left from. The page
  // states the position once and sends them to /organiser/apply, which does accept a submission.
  //
  // Placed after the admission branch above so a connected wallet keeps the refusal it gets today.
  if (!publicCreationOpen) {
    return (
      <div className={`${v3s.page} ${v3Fonts}`}>
        <V3Nav />
        <main>
          <section className="hero">
            <p className="promoter">Organiser console</p>
            <h1>New competitions are not open yet</h1>
            <p className="lede">
              Every competition on this service must name its organiser, declare how it is
              structured, and record the organiser&rsquo;s acceptance of the{' '}
              <a href="/legal/organiser-terms">Organiser Terms</a> before entries can be taken. Those
              are checked by hand against a company register, so competitions are created by
              approved organisers only and this console opens once an application is approved.
            </p>
          </section>

          <section className="panel notice">
            <h2>Apply to run competitions</h2>
            <p className="muted">
              Every competition here names its organiser as the promoter, so we verify each one
              against a company register before their wallet can create anything. The application
              takes a few minutes.
            </p>
            <p className="actions">
              <a className="primary" href="/organiser/apply">Start an application</a>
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
      <main>
        <section className="hero">
          <p className="promoter">Organiser console</p>
          <h1>Create a competition</h1>
          <p className="lede">
            These values are written into the contract and cannot be changed afterwards. Entrants
            buy against exactly what you enter here.
          </p>
        </section>

        {/* Admission is stated before the form, not discovered at signing.
            Without this an unapproved organiser fills in a legal name, a prize, a price and a
            schedule, presses create, and gets an abort code — their first impression of the
            platform being a failed transaction they cannot diagnose. It also solves the practical
            problem in the other direction: we cannot approve an address until we know it, and this
            is where they find it. */}
        {/* The creation form is rendered only for an admitted address.
            Before 24 August it rendered for everyone, and the identity fields it collects were the
            same ones an approver needs in order to decide — which made admission circular, since
            `create_raffle_v2` refuses an unadmitted caller. Those fields now live on
            /organiser/apply, where a wallet with no approval can actually submit them.
            The contract refuses regardless; this stops the interface inviting work that cannot
            succeed. */}
        {account && admitted === true && (
          <>
            <section className="panel notice admitted">
              <h2>Approved to create competitions</h2>
              <p className="muted">
                This address is on the platform allowlist. The details below are written into the
                contract for <em>this competition</em> and cannot be changed after it is created.
              </p>
            </section>
          </>
        )}

        <section className="panel stats">
          <div className="stat">
            <span className="k">Platform</span>
            <span className="v">{platform ? (platform.paused ? 'Closed to new competitions' : 'Open') : platformError ? 'Unreadable' : '…'}</span>
          </div>
          <div className="stat">
            <span className="k">Platform fee</span>
            <span className="v big">{platform ? `${(platform.feeBps / 100).toFixed(1)}%` : '—'}</span>
            <small>Snapshotted into your competition when it is created. It cannot be raised afterwards.</small>
          </div>
          <div className="stat">
            <span className="k">Competitions created</span>
            <span className="v">{platform ? platform.rafflesCreated.toLocaleString() : '—'}</span>
          </div>
        </section>

        <section className="panel form">
          <label className="wide">
            <span>Organiser legal name</span>
            <input value={legalName} onChange={(e) => setLegalName(e.target.value)} placeholder="Your registered legal entity" />
            <small>The legal entity promoting this competition, exactly as registered. Written on chain at creation and <strong>never changeable afterwards</strong>, so a wrong name here is permanent.</small>
          </label>

          {/*
            Spec R3 — the onboarding gate.

            These are the facts that make "the organiser is the operator" a true statement rather
            than a line in a footer. None of them is optional, and the country is screened against
            the same excluded-jurisdictions list the geoblock enforces.
          */}
          <label>
            <span>Your country</span>
            <input
              value={orgCountry}
              onChange={(e) => setOrgCountry(e.target.value.toUpperCase().slice(0, 2))}
              placeholder="GB"
              aria-invalid={Boolean(onbErrors.organiserCountry)}
            />
            <small>Two-letter code. Decides which rules apply to you and whether you may create at all.</small>
            {onbErrors.organiserCountry ? <em className="err">{onbErrors.organiserCountry}</em> : null}
          </label>
          <label>
            <span>Your state {orgCountry === 'US' ? '(required)' : '(US only)'}</span>
            <input
              value={orgState}
              onChange={(e) => setOrgState(e.target.value.toUpperCase().slice(0, 3))}
              placeholder="NY"
              aria-invalid={Boolean(onbErrors.organiserState)}
            />
            {onbErrors.organiserState ? <em className="err">{onbErrors.organiserState}</em> : null}
          </label>
          <label>
            <span>Contact email</span>
            <input
              type="email"
              value={orgEmail}
              onChange={(e) => setOrgEmail(e.target.value)}
              placeholder="draws@yourcompany.example"
              aria-invalid={Boolean(onbErrors.organiserEmail)}
            />
            <small>Published on the competition page so entrants can reach you.</small>
            {onbErrors.organiserEmail ? <em className="err">{onbErrors.organiserEmail}</em> : null}
          </label>
          <label>
            <span>How is it structured?</span>
            <select
              value={compType}
              onChange={(e) => setCompType(e.target.value)}
              aria-invalid={Boolean(onbErrors.competitionType)}
            >
              <option value="">Choose one…</option>
              {COMPETITION_TYPES.map((t) => (
                <option key={t} value={t}>{COMPETITION_TYPE_LABELS[t]}</option>
              ))}
            </select>
            <small>
              These are the only three shapes the Organiser Terms permit. A competition structured
              as a lottery where that is unlawful cannot be run here.
            </small>
            {onbErrors.competitionType ? <em className="err">{onbErrors.competitionType}</em> : null}
          </label>
          <label>
            <span>Prize value (USD)</span>
            <input
              value={prizeUsd}
              onChange={(e) => setPrizeUsd(e.target.value)}
              placeholder="2500"
              inputMode="decimal"
              aria-invalid={Boolean(onbErrors.prizeValueUsd)}
            />
            {onbErrors.prizeValueUsd ? <em className="err">{onbErrors.prizeValueUsd}</em> : null}
          </label>
          <label className="wide">
            <span>Your competition terms (optional)</span>
            <input
              value={orgTermsUrl}
              onChange={(e) => setOrgTermsUrl(e.target.value)}
              placeholder="https://yourcompany.example/competition-terms"
              aria-invalid={Boolean(onbErrors.organiserTermsUrl)}
            />
            <small>
              {usesTemplateTerms({ organiserTermsUrl: orgTermsUrl, organiserTermsText: '' })
                ? 'Leave blank and our Participant Terms template governs your competition — you are warranting those terms, so read them first.'
                : 'Your own terms will be linked from the competition page instead of the template.'}{' '}
              <a href="/legal/participant-terms" target="_blank" rel="noreferrer">Read the template</a>
            </small>
            {onbErrors.organiserTermsUrl ? <em className="err">{onbErrors.organiserTermsUrl}</em> : null}
          </label>
          <label className="wide accept">
            <span className="acceptrow">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
                aria-invalid={Boolean(onbErrors.acceptedTerms)}
              />
              <span>
                I have read and accept the{' '}
                <a href="/legal/organiser-terms" target="_blank" rel="noreferrer">Organiser Terms</a>.
                I am the sole operator of this competition, I hold the prize, and I am responsible
                for its legality everywhere it is offered. I consent to my legal name, country and
                contact being published on the competition page. Northlatch Labs LLC provides the
                draw software only.
              </span>
            </span>
            <small>
              Recorded with a timestamp and a hash of the exact version of the Organiser Terms
              shown above, so what you accepted stays provable if the document later changes.
            </small>
            {onbErrors.acceptedTerms ? <em className="err">{onbErrors.acceptedTerms}</em> : null}
          </label>
          <label className="wide">
            <span>Title</span>
            <input value={title}
                    placeholder="What entrants are competing for" onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="wide">
            <span>Prize description</span>
            <input value={prize}
                    placeholder="What the winner receives, and how it reaches them" onChange={(e) => setPrize(e.target.value)} />
          </label>
          <label>
            <span>Ticket price ({S})</span>
            <input value={price}
                    placeholder="e.g. 1" onChange={(e) => setPrice(e.target.value)} />
            <small>Up to {D} decimal places.</small>
          </label>
          <label>
            <span>Total tickets</span>
            <input value={totalTickets}
                    placeholder="Total tickets available" onChange={(e) => setTotalTickets(e.target.value.replace(/[^\d]/g, ''))} />
          </label>
          <label>
            <span>Minimum paid tickets to go ahead</span>
            <input value={minTickets}
                    placeholder="Below this, everyone is refunded" onChange={(e) => setMinTickets(e.target.value.replace(/[^\d]/g, ''))} />
            <small>
              Yours to choose, anywhere from 1 to {totalTickets || 'the total'}. The contract
              counts <b>paid</b> tickets against this figure — free entries you record are full
              entries in the draw but do not count toward it, so you cannot grant your way past
              your own minimum. Below it at close, the contract refunds every entrant who paid.
              Set it to <b>1</b> for no real minimum — the competition then goes ahead on any
              paid sale at all.
            </small>
          </label>
          <label>
            <span>Maximum per entrant</span>
            <input value={maxPerEntrant}
                    placeholder="Most one entrant may buy" onChange={(e) => setMaxPerEntrant(e.target.value.replace(/[^\d]/g, ''))} />
            <small>
              Yours too, 1 to {totalTickets || 'the total'}. Set it to <b>{totalTickets || 'the total'}</b> for
              no cap, letting one entrant buy every ticket.
            </small>
          </label>
          <label>
            <span>Sales open</span>
            <input type="datetime-local" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} />
          </label>
          <label>
            <span>Sales close</span>
            <input type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
          </label>
          <label>
            <span>Draw</span>
            <input type="datetime-local" max={drawMaxInput(closesAt)} value={drawAt} onChange={(e) => setDrawAt(e.target.value)} />
          </label>
          <label>
            <span>Your exclusive draw window (hours)</span>
            <input value={windowHours} onChange={(e) => setWindowHours(e.target.value.replace(/[^\d]/g, ''))} />
            <small>After this passes, anyone may trigger the draw. Your absence delays a result; it cannot prevent one.</small>
          </label>
        </section>

        {built.ok ? (
          <section className="readouts">
            <div className="readout">
              <span className="k">Maximum gross</span>
              <span className="v big">{formatMinor(built.ticketPriceMinor * BigInt(built.total), D, S)}</span>
              <small>
                {price} × {built.total.toLocaleString()} tickets, if every one sells. The platform
                fee comes from this, never from the prize.
              </small>
            </div>
            <div className="readout">
              <span className="k">Minimum to go ahead</span>
              <span className="v big">{formatMinor(built.ticketPriceMinor * BigInt(built.min), D, S)}</span>
              <small>
                {price} × your minimum of {built.min.toLocaleString()} <b>paid</b> tickets. Free
                entries do not count toward it. Below this at close, the contract refunds every
                entrant who paid.
              </small>
            </div>
          </section>
        ) : (
          <section className="error"><strong>Not ready</strong><p>{built.error}</p></section>
        )}

        <button className="go" disabled={blocker !== null || busy} onClick={() => void create()}>
          {busy ? 'Confirm in your wallet…' : blocker ?? 'Create competition on chain'}
        </button>

        {txError && <section className="error"><strong>Could not create</strong><p>{txError}</p></section>}

        {digest && (
          <section className="done">
            <strong>Created on chain</strong>
            <dl>
              <div><dt>Transaction</dt><dd>
                <a className="digest" href={`https://suiscan.xyz/mainnet/tx/${digest}`} target="_blank" rel="noreferrer"><code>{digest}</code></a>
              </dd></div>
            </dl>
            <p>
              The <strong>OperatorCap</strong> for this competition is now in your wallet. It is the
              only authority that can record free entries, trigger the draw within your window, and
              claim the proceeds. Do not transfer it to anyone you would not trust with the competition.
            </p>
            {linkError && (
              <p className="unlinked">
                <strong>Your organiser details are not yet linked to this competition.</strong>{' '}
                {linkError} The competition is live and your acceptance is stored, but until this is
                linked its page will show the organiser as not recorded. Send us the transaction
                digest above at <a href="mailto:contact@projectxprotocol.dev">contact@projectxprotocol.dev</a>{' '}
                and we will attach it.
              </p>
            )}
          </section>
        )}

        <section className="panel disclaimer">
          <p className="label">What the contract guarantees, and what stays yours</p>
          <ul>
            <li><strong>The contract holds the money and the result.</strong> Ticket revenue sits in escrow until the competition finishes, the entrant list is sealed by a separate transaction once sales close — anyone may send it — and the winner is drawn on chain where anyone can check it.</li>
            <li><strong>You remain the promoter.</strong> The prize is yours to hold and deliver, and the competition is run in your name — shown to every entrant, on chain, exactly as you enter it here.</li>
            <li><strong>The skill question and free entry routes are yours to set.</strong> They describe how you run the competition around the draw, so they are configured with your competition rather than fixed by the contract.</li>
            <li><strong>Take your own legal advice.</strong> You are the promoter under the competition law that applies to you, so the rules, eligibility and prize delivery are your responsibility. We provide the draw; the promotion is yours.</li>
          </ul>
        </section>
      </main>
      <V3Footer lastSettlement={null} />
    </div>
  );
}
