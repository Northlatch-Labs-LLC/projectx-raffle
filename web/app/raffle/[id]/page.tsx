// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
  useSuiClient,
} from '@mysten/dapp-kit';
import { V3Footer, V3Nav } from '../../v3/Chrome';
import { v3Fonts } from '../../v3/fonts';
import v3s from '../../v3.module.css';
import { StackStrip } from '../../components/StackStrip';
import {
  availableBulkOptions,
  clampQuantity,
  countdown,
  formatMinor,
  headroom,
  lineTotal,
  soldPercent,
} from '../../domain/raffle';
import {
  buildBuyTransaction,
  buildClaimRefund,
  readEntrant,
  readParticipants,
  isRaffleListed,
  readRaffle,
  stateName,
  ticketsOwnedBy,
  type ChainRaffle,
  type Participant,
} from '../../chain/client';
import { STATE, DEPLOYMENT, SUI_CHAIN, presentationFor } from '../../chain/deployments';
import { isWrongChain, WRONG_CHAIN_MESSAGE } from '../../chain/network';

export default function CompetitionPage() {
  const client = useSuiClient();

  const account = useCurrentAccount();
  const { mutateAsync: signAndExecute } = useSignAndExecuteTransaction();

  const deployment = DEPLOYMENT;
  const params = useParams<{ id: string }>();
  const raffleId = typeof params?.id === 'string' ? params.id : '';
  useEffect(() => {
    if (!raffleId) return;
    let live = true;
    fetch(`/api/competition/${raffleId}`)
      .then((r) => (r.ok ? r.json() : { record: null }))
      .then((j) => { if (live) setOrgRecord(j.record ?? null); })
      .catch(() => { if (live) setOrgRecord(null); });
    return () => { live = false; };
  }, [raffleId]);

  // Memoised because `load` lists it as a dependency: a fresh object here on every render meant a
  // fresh `load` on every render, and the `useEffect([load])` below re-fetched the raffle in a loop.
  const featured = useMemo(
    () => (raffleId ? { raffleId, ...presentationFor(raffleId) } : null),
    [raffleId],
  );

  const [raffle, setRaffle] = useState<ChainRaffle | null>(null);
  /*
    The organiser's onboarding record (R4). Fetched rather than read from chain because the chain
    holds only the legal name — the country, declared type, prize value and contact live in the
    onboarding database, where an email can be erased on request and a ledger entry could not be.

    `null` means genuinely not recorded: a competition created before the gate existed, or a
    database that could not be reached. The block below says so rather than inventing a value.
  */
  const [orgRecord, setOrgRecord] = useState<null | {
    organiserLegalName: string;
    organiserCountry: string;
    organiserState: string | null;
    organiserEmail: string;
    competitionTypeLabel: string;
    prizeDescription: string;
    prizeValueUsdCents: string;
    organiserTermsUrl: string | null;
    usesTemplate: boolean;
  }>(null);
  /** `true` until proven otherwise, so a slow read never implies a competition was withdrawn. */
  const [listed, setListed] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [owned, setOwned] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const [picked, setPicked] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [custom, setCustom] = useState('');
  const [digest, setDigest] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openRoute, setOpenRoute] = useState<string | null>(null);
  const [entrants, setEntrants] = useState<{ participants: Participant[]; totalTickets: number; complete: boolean } | null>(null);
  const [myEntry, setMyEntry] = useState<{ tickets: number; paidMinor: bigint | null; refunded: boolean } | null>(null);
  const [refunding, setRefunding] = useState(false);

  const load = useCallback(async () => {
    if (!deployment || !featured) { setRaffle(null); return; }
    try {
      setLoadError(null);
      const [r, isListed] = await Promise.all([
        readRaffle(client, featured.raffleId, featured),
        isRaffleListed(client, deployment, featured.raffleId),
      ]);
      setListed(isListed);
      setRaffle(r);
      // Only in refunding, and only for a connected wallet: this is two extra RPC reads whose one
      // use is deciding whether to offer this address its money back.
      setMyEntry(
        account && r.state === STATE.REFUNDING
          ? await readEntrant(client, featured.raffleId, account.address).catch(() => null)
          : null,
      );
      // Separate catch: the entrant list is derived from the event log, and an RPC that will
      // not serve events must not blank out a competition that reads perfectly well.
      readParticipants(client, deployment, featured.raffleId).then(setEntrants).catch(() => setEntrants(null));
      // Cleared when there is no account, not left as it was: disconnecting or switching wallets
      // otherwise carries the previous wallet's holding into `headroom`, which decides how many
      // tickets this wallet is offered.
      setOwned(
        account
          ? await ticketsOwnedBy(client, deployment, featured.raffleId, account.address).catch(() => 0)
          : 0,
      );
    } catch (e) {
      setRaffle(null);
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }, [client, deployment, featured, account]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const claimRefund = useCallback(async () => {
    if (!deployment || !featured || !account) return;
    setError(null); setRefunding(true);
    try {
      const res = await signAndExecute({
        transaction: buildClaimRefund(deployment, featured.raffleId, account.address),
        chain: SUI_CHAIN,
      });
      setDigest(res.digest);
      await load();
    } catch (e) {
      const detail =
        e instanceof Error
          ? [e.message, (e as { cause?: unknown }).cause ? String((e as { cause?: unknown }).cause) : '']
              .filter(Boolean).join(' — ')
          : JSON.stringify(e);
      setError(detail || 'The wallet returned an error with no message.');
      console.error('raffle: refund failed', e);
    } finally {
      setRefunding(false);
    }
  }, [deployment, featured, account, signAndExecute, load]);

  const buy = useCallback(async () => {
    if (!deployment || !featured || !raffle || !account) return;
    setError(null); setBusy(true);
    try {
      const tx = buildBuyTransaction({
        deployment,
        raffleId: featured.raffleId,
        tickets: quantity,
        ticketPriceMinor: raffle.spec.ticketPriceMinor,
      });
      // `chain` is optional in dapp-kit's types and omitting it is a common source of
      // "wrong network" failures: the wallet signs for whatever it happens to be on. Naming it
      // makes a mismatch an explicit wallet-side error instead of a silent wrong-chain signature.
      const res = await signAndExecute({ transaction: tx, chain: SUI_CHAIN });
      setDigest(res.digest);
      await load();
    } catch (e) {
      const detail =
        e instanceof Error
          ? [e.message, (e as { cause?: unknown }).cause ? String((e as { cause?: unknown }).cause) : '']
              .filter(Boolean).join(' — ')
          : JSON.stringify(e);
      setError(detail || 'The wallet returned an error with no message.');
      // Full object to the console: wallet errors frequently carry the useful part off `message`.
      console.error('raffle: entry failed', e);
    } finally {
      setBusy(false);
    }
  }, [deployment, featured, raffle, account, quantity, signAndExecute, load]);

  // --- nothing to show ---------------------------------------------------------------
  // `deployment` is a constant, so the "not deployed" arm this once carried could never be
  // reached — and it was where two of the four unexpanded `$mainnet` markers sat unnoticed.
  if (!featured || !raffle) {
    const why = !featured
      ? 'No competition is running on Sui mainnet yet.'
      : loadError ?? 'Could not read the competition.';
    return (
      <div className={`${v3s.page} ${v3Fonts}`}>
        <V3Nav />
        <main id="main">
          <section className="hero">
            <p className="promoter">ProtocolX</p>
            <h1>No competition is open right now.</h1>
            <p className="lede">{why}</p>
          </section>
          <section className="panel disclaimer">
            <p className="label">What that means</p>
            <ul>
              <li><strong>The contract is live.</strong> The platform exists on mainnet and anyone can read it, but it holds no competition to show you.</li>
              <li><strong>Nothing is being sold.</strong> This page will not offer tickets until a promoter creates a competition and the contract reports it open.</li>
            </ul>
          </section>
          <StackStrip />
        </main>
        <V3Footer lastSettlement={null} />
      </div>
    );
  }

  // --- a live competition ------------------------------------------------------------
  const { spec } = raffle;
  const remaining = spec.totalTickets - raffle.sold;
  const room = headroom(spec, owned, raffle.sold);
  const bulk = availableBulkOptions(remaining, room);
  const pct = soldPercent(raffle.sold, spec.totalTickets);
  const left = countdown(spec.closesAtMs, now);
  const total = lineTotal(quantity, spec.ticketPriceMinor);
  const D = deployment.decimals;
  const S = deployment.symbol;

  const unlocked = picked !== null && picked === spec.question.correctIndex;
  const wrong = picked !== null && !unlocked;
  const onSale = raffle.state === STATE.OPEN && now < spec.closesAtMs && remaining > 0;

  // A wallet connected to a different chain will fail at signing time with a message the entrant
  // cannot act on. Catch it before they press the button — but only when the wallet has actually
  // said it is elsewhere. See `chain/network.ts` for why this fails open.
  const chainMismatch = account != null && isWrongChain(account.chains);

  const blocker = chainMismatch
    ? WRONG_CHAIN_MESSAGE
    : !onSale
    ? `Not on sale — ${stateName(raffle.state)}`
    : !account ? 'Connect a wallet to enter'
    : room === 0 ? 'You hold the maximum'
    : quantity < 1 ? 'Choose a quantity'
    : null;

  return (
    <div className={`${v3s.page} ${v3Fonts}`}>
      <V3Nav />

      <main id="main">
        {/* Stated on the competition itself, not only by its absence from the homepage.
            The page keeps working: entrants who paid can still read their entry, the sealed list
            and the winning number, and can still claim a refund. Withdrawing a listing is ProtocolX
            declining to promote a competition — it is not the record being removed, and a reader
            who followed a link deserves to be told which of the two happened. */}
        {!listed && (
          <section className="panel delisted">
            <h2>Not listed by ProtocolX</h2>
            <p>
              This competition has been withdrawn from ProtocolX&rsquo;s listings and is no longer
              promoted here. It is still recorded on Sui, and nothing about it has been altered:
              the entrant list, the winning number and every transaction remain public and can be
              re-derived by anyone.
            </p>
            <p>
              If you entered, your entry and any refund you are owed are unaffected and remain
              claimable from this page.
            </p>
          </section>
        )}

        <section className="hero">
          <p className="promoter">A competition by <strong>{spec.organiserLegalName}</strong></p>
          <h1>{spec.title}</h1>
          <p className="lede">{spec.prizeDescription}</p>
          <ul className="tags">
            {spec.gasSponsored && <li className="badge cyan dot">No network fees — paid by the organiser</li>}
            {spec.freeRoutes.length > 0 && <li className="badge accent">Free entry available · same weight</li>}
            <li className="badge">Skill question required</li>
          </ul>
        </section>

        {/*
          Task R4 — the promoter disclosure, above the entry controls.

          Every value here is read from the competition's own on-chain record. Where the chain
          holds nothing, the row says so rather than being filled in with something plausible:
          competition type, organiser country and prize value are collected by the onboarding gate
          (R3), which is not built yet, so for competitions created before it they are genuinely
          unrecorded. Writing "not recorded" is the honest answer and it is also the visible
          reason the gate needs to exist — a fabricated country on a promoter disclosure would be
          worse than a blank one, and impossible to distinguish from a real one.

          The final sentence is not conditional on anything. It is the whole point of the block.
        */}
        <section className="panel disclosure" aria-label="Who runs this competition">
          <dl>
            <div>
              <dt>Organiser</dt>
              <dd>
                {spec.organiserLegalName || <em>not recorded</em>}
                {orgRecord ? (
                  <>
                    {' '}({orgRecord.organiserCountry}
                    {orgRecord.organiserState ? `-${orgRecord.organiserState}` : ''})
                    <br />
                    <a href={`mailto:${orgRecord.organiserEmail}`}>{orgRecord.organiserEmail}</a>
                  </>
                ) : (
                  <>
                    {' '}
                    <em>— country and contact not recorded for this competition</em>
                  </>
                )}
              </dd>
            </div>
            <div>
              <dt>Competition type</dt>
              <dd>
                {orgRecord
                  ? orgRecord.competitionTypeLabel
                  : <em>not recorded — declared by the organiser from now on</em>}
              </dd>
            </div>
            <div>
              <dt>Prize</dt>
              <dd>
                {spec.prizeDescription || <em>not recorded</em>}
                {orgRecord ? ` (stated value US$${(Number(orgRecord.prizeValueUsdCents) / 100).toLocaleString()})` : ''}
              </dd>
            </div>
            <div>
              <dt>Free entry route</dt>
              <dd>
                {spec.freeRoutes.length > 0
                  ? spec.freeRoutes.map((r) => r.label).join(' · ')
                  : <em>none offered for this competition</em>}
              </dd>
            </div>
            <div>
              <dt>Terms</dt>
              <dd>
                {orgRecord?.organiserTermsUrl ? (
                  <a href={orgRecord.organiserTermsUrl} target="_blank" rel="noreferrer">
                    The organiser&rsquo;s own terms
                  </a>
                ) : (
                  <a href="/legal/participant-terms">Participant Terms</a>
                )}
              </dd>
            </div>
          </dl>
          <p className="fine">
            This competition is run by the organiser named above. Northlatch Labs LLC provides the
            draw software only and is not the promoter, sponsor or operator.{' '}
            <a href="mailto:abuse@protocolx.io">Report a competition</a>.
          </p>
        </section>

        <section className="panel stats">
          <div className="stat">
            <span className="k">Per ticket</span>
            <span className="v big">{formatMinor(spec.ticketPriceMinor, D, S)}</span>
          </div>
          <div className="stat">
            <span className="k">Closes in</span>
            <span className="v big">{left ? `${left.d}d ${left.h}h ${left.m}m ${left.s}s` : 'Closed'}</span>
          </div>
          <div className="stat">
            <span className="k">Draw</span>
            <span className="v">{new Date(spec.drawAtMs).toLocaleString()}</span>
            {/* `draw_permissionless` waits for `draw_at_ms + operator_window_ms`
                (raffle_v1.move:596-600), not for the draw time. */}
            <small>
              {spec.organiserLegalName} has an exclusive window from this time. Once it passes,
              anyone can trigger the draw.
            </small>
          </div>
          {/* `sold` is every ticket in the draw, paid and free alike. The minimum is judged on
              PAID tickets only (`close`, raffle_v1.move:544 — `paid_tickets() >= min_tickets`),
              so this figure can pass the minimum while the paid count has not. The label says
              "taken" rather than "sold" for that reason, and the note below says the rest. */}
          <div className="stat wide">
            <span className="k">Tickets taken</span>
            <span className="v">{raffle.sold.toLocaleString()} / {spec.totalTickets.toLocaleString()} · {pct}%</span>
            <div className="bar-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="bar-fill" style={{ width: `${pct}%` }} />
            </div>
            <small>
              Paid and free entries together. The draw goes ahead only if at least{' '}
              {spec.minTickets.toLocaleString()} of them were <strong>paid for</strong> — free
              entries carry full weight in the draw but do not count toward that minimum, so this
              figure can pass it while the paid count has not. Below the minimum at close, every
              entrant who paid can claim a full refund from the contract on their own transaction.
            </small>
          </div>
        </section>

        {/* A refund is the only thing left to do here, so it goes above the entry flow rather
            than below it. Each case says which one applies, because "nothing here" and "you have
            already been paid" are very different things to read about your own money. */}
        {raffle.state === STATE.REFUNDING && (
          <section className="panel refund">
            {/* REFUNDING has two doors, and this panel used to state one of them
                unconditionally. `close` sends a competition here when the paid-ticket minimum
                was missed (raffle_v1.move:544-545); `cancel` and `cancel_before_close`
                (:551-578) also send it here from OPEN, at the organiser's choice and possibly
                well above the minimum — at which point "150 were needed and 400 sold" is
                self-contradicting nonsense to read about your own money. Branched on
                `sold < minTickets`, the same test `results/page.tsx` and `CompetitionGrid.tsx`
                already use. The test is a reading of the outcome, not the contract's own
                arithmetic — the contract compares PAID tickets and the client cannot read that
                figure — so the second arm describes what happened without asserting a cause the
                page cannot prove. */}
            <p className="label">
              {raffle.sold < spec.minTickets
                ? 'This competition closed under its minimum'
                : 'This competition is refunding'}
            </p>
            <h2>Every entrant who paid gets their money back.</h2>
            <p className="muted">
              {raffle.sold < spec.minTickets ? (
                <>
                  It needed {spec.minTickets.toLocaleString()} paid tickets and did not reach
                  them, so at close the contract moved to refunding instead of drawing.
                </>
              ) : (
                <>
                  The draw did not run. Above the minimum this state is reached only when the
                  organiser ends a competition before its entrant list is sealed — the contract
                  allows that nowhere else, and never once every ticket has sold.
                </>
              )}{' '}
              Each entrant claims their own — it is your transaction, it cannot be withheld, and
              there is no deadline.
            </p>

            {!account ? (
              <p className="muted">Connect the wallet you entered with to claim.</p>
            ) : myEntry === null ? (
              <p className="muted">
                This wallet has no entry in this competition. If you entered with another one,
                connect that instead.
              </p>
            ) : myEntry.paidMinor === null ? (
              <p className="muted">
                This entry&rsquo;s payment amount could not be read — reload to try again.
              </p>
            ) : myEntry.refunded ? (
              <p className="muted">
                Already refunded — {formatMinor(myEntry.paidMinor, D, S)} has been returned to this
                wallet. Nothing further is owed.
              </p>
            ) : myEntry.paidMinor === 0n ? (
              <p className="muted">
                This wallet entered free, so it paid nothing and there is nothing to refund. Its{' '}
                {myEntry.tickets.toLocaleString()} {myEntry.tickets === 1 ? 'entry' : 'entries'} carried
                the same weight as any paid one.
              </p>
            ) : (
              <>
                <p>
                  This wallet paid <strong>{formatMinor(myEntry.paidMinor, D, S)}</strong> for{' '}
                  {myEntry.tickets.toLocaleString()} {myEntry.tickets === 1 ? 'ticket' : 'tickets'}.
                </p>
                <button className="go" disabled={refunding} onClick={() => void claimRefund()}>
                  {refunding ? 'Confirm in your wallet…' : `Claim ${formatMinor(myEntry.paidMinor, D, S)}`}
                </button>
              </>
            )}
          </section>
        )}

        {/* The gate. No correct answer, no purchase step. */}
        <section className={`panel question ${unlocked ? 'right' : wrong ? 'wrong' : ''}`}>
          <p className="label">Step 1 · Skill question</p>
          <h2>{spec.question.prompt}</h2>
          <ul className="answers">
            {spec.question.answers.map((a, i) => {
              const chosen = picked === i;
              const cls = [chosen ? 'chosen' : '', chosen && unlocked ? 'is-right' : '', chosen && wrong ? 'is-wrong' : ''].filter(Boolean).join(' ');
              return (
                <li key={a}>
                  <button type="button" className={cls} onClick={() => setPicked(i)}>
                    <span className="idx">{i + 1}</span><span>{a}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {unlocked ? (
            <p className="verdict good">Correct. Choose how many tickets you would like.</p>
          ) : wrong ? (
            <p className="verdict bad">That is not the correct answer, so tickets cannot be bought. Have another look — you can change your choice.</p>
          ) : (
            <small className="warnline">Answer correctly to continue. Entry to this competition requires it.</small>
          )}
        </section>

        <section role="group" className={`panel tickets ${unlocked ? '' : 'locked'}`} aria-disabled={!unlocked}>
          <p className="label">Step 2 · How many tickets</p>
          {!unlocked ? (
            <p className="muted">Answer the question above correctly to continue.</p>
          ) : (
            <>
              <ul className="bulk">
                {bulk.map((n) => (
                  <li key={n}>
                    <button type="button" className={quantity === n && custom === '' ? 'on' : ''} onClick={() => { setQuantity(clampQuantity(n, room)); setCustom(''); }}>{n}</button>
                  </li>
                ))}
              </ul>
              <label className="custom">
                <span>Or enter an amount</span>
                <input
                  inputMode="numeric" placeholder={`1 – ${room}`} value={custom}
                  onChange={(e) => { setCustom(e.target.value); setQuantity(clampQuantity(Number(e.target.value.replace(/[^\d]/g, '')), room)); }}
                />
                <small>
                  Up to {spec.maxPerEntrant.toLocaleString()} each.
                  {owned > 0 && ` You hold ${owned.toLocaleString()}.`} {room.toLocaleString()} available to you now.
                </small>
              </label>
              <dl className="totals">
                <div><dt>Tickets</dt><dd>{quantity.toLocaleString()}</dd></div>
                <div><dt>Price each</dt><dd>{formatMinor(spec.ticketPriceMinor, D, S)}</dd></div>
                <div><dt>Network fee</dt><dd>{spec.gasSponsored ? 'Paid by the organiser' : 'Paid by you'}</dd></div>
                <div className="grand"><dt>Total</dt><dd>{formatMinor(total, D, S)}</dd></div>
              </dl>
              <button className="go" disabled={blocker !== null || busy} onClick={() => void buy()}>
                {busy ? 'Confirming…' : blocker ?? `Enter with ${quantity.toLocaleString()} ticket${quantity === 1 ? '' : 's'}`}
              </button>
              {/* The persuaded no-crypto visitor's wall is this button. The ramp lives exactly
                  where the block happens, and the free route is surfaced at the same moment. */}
              {!account && (
                <details className="muted" style={{ marginTop: 14, fontSize: 14, lineHeight: 1.6 }}>
                  <summary style={{ cursor: 'pointer' }}>First time? The three things you need</summary>
                  <ol style={{ margin: '10px 0 0', paddingLeft: 20 }}>
                    <li>
                      <strong>A Sui wallet</strong> — a free app that holds your coin and signs your
                      entry. Two common choices:{' '}
                      <a href="https://slush.app" target="_blank" rel="noreferrer">Slush</a> or{' '}
                      <a href="https://surf.tech" target="_blank" rel="noreferrer">Surf</a>. Setup
                      takes a few minutes; write the recovery phrase down on paper.
                    </li>
                    <li>
                      <strong>A little SUI</strong> — the coin tickets are priced in, bought on a
                      crypto exchange and sent to your wallet&rsquo;s address.
                    </li>
                    <li>
                      <strong>The answer</strong> — then connect, answer the question above, and enter.
                    </li>
                  </ol>
                  <p style={{ margin: '10px 0 0' }}>
                    No wallet at all? Every competition also has a free entry route with equal
                    weight — it is set out in <a href={`/rules?id=${raffleId}`}>this competition&rsquo;s rules</a>.
                  </p>
                </details>
              )}
            </>
          )}
        </section>

        {error && <section className="error"><strong>Could not enter</strong><p>{error}</p></section>}

        {digest && (
          <section className="done">
            <strong>You are in</strong>
            <dl>
              <div><dt>Transaction</dt><dd>
                <a className="digest" href={`https://suiscan.xyz/mainnet/tx/${digest}`} target="_blank" rel="noreferrer"><code>{digest}</code></a>
              </dd></div>
              <div><dt>Draw</dt><dd>{new Date(spec.drawAtMs).toLocaleString()}</dd></div>
            </dl>
          </section>
        )}

        {spec.freeRoutes.length > 0 && (
          <section className="panel routes">
            <p className="label">Enter for free</p>
            <h2>A free entry weighs exactly what a paid ticket weighs.</h2>
            <p className="muted">
              A free entry is one ticket, in the same sealed list, with the same weight in the
              draw — the contract adds exactly the weight a paid ticket adds. Free entries are
              recorded by {spec.organiserLegalName} after they process them; there is no
              self-service route, because recording an entry is an authority only the promoter
              holds.
            </p>
            <ul className="routelist">
              {spec.freeRoutes.map((r) => (
                <li key={r.kind}>
                  <button type="button" className="routehead" onClick={() => setOpenRoute(openRoute === r.kind ? null : r.kind)} aria-expanded={openRoute === r.kind}>
                    <span><b>{r.label}</b><small>{r.maxPerEntrant} free {r.maxPerEntrant === 1 ? 'entry' : 'entries'} per person · 1 ticket each</small></span>
                    <span className="chev">{openRoute === r.kind ? '−' : '+'}</span>
                  </button>
                  {openRoute === r.kind && <p className="routebody">{r.instructions}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="panel guarantee">
          <p className="label">The ProtocolX guarantee</p>
          <h2>The winning number cannot be steered, the draw cannot be repeated, and the result cannot be edited — not by the organiser, and not by us.</h2>
          {/*
            The one thing an organiser CAN do, stated where the promise is made rather than in a
            footnote. `record_free_entry` (raffle_v1.move:467) is gated on the OperatorCap the
            organiser holds, adds full-weight tickets at zero cost, and is capped per address by
            `max_per_entrant` — but nothing caps it per organiser. So the honest boundary is:
            they can enlarge the list, they cannot choose where the draw lands. Saying only the
            second half is what made the old headline false.
          */}
          <p className="caveat">
            <strong>One thing the organiser can do: record free entries.</strong> Recording a free
            entry is an authority {spec.organiserLegalName} holds, and a free entry weighs exactly
            what a paid ticket weighs. Each address is held to the same per-entrant cap you are,
            and nothing at all can be recorded once sales close — but the contract does not limit
            how many addresses an organiser may record entries for. So an organiser can add weight
            to the draw at no cost, including to addresses they control, and every share of the
            list gets smaller, yours included. What they cannot do is choose which entry the draw
            lands on. Free entries also cannot rescue a competition from its minimum: the refund
            test counts only tickets somebody paid for.
          </p>
          <ol className="guarantees">
            <li><div><b>The entrant list is sealed when sales close.</b> Nothing can be added afterwards — not a paid ticket, not a free entry — and the closing transaction is timestamped on chain.</div></li>
            <li><div><b>The winning number comes from the blockchain.</b> It does not exist until the draw transaction runs, so nobody can know it or steer it beforehand.</div></li>
            <li><div><b>Retrying is impossible, not merely unprofitable.</b> Sui refuses any transaction that places another command after one using randomness, so a “draw, and cancel it if I lose” attempt is rejected before it ever executes.</div></li>
            <li><div><b>The draw happens once.</b> A second attempt is rejected by the contract.</div></li>
            {/* Both branches of the rebase were right about a different half.
                `draw_permissionless` waits for `draw_at_ms + operator_window_ms` (:596-600) and
                the contract's own note at :594 is the liveness framing; `create_raffle_v2:373`
                additionally bounds that window at MAX_OPERATOR_WINDOW_MS, seven days. The
                ceiling is a protection the entrant paid for, so it is named here too. */}
            <li><div><b>The draw does not need the organiser.</b> They hold an exclusive window that starts at the draw time — fixed when the competition is created, and never longer than seven days. Once it passes, anyone can trigger the draw. An absent organiser delays a result — they cannot withhold one.</div></li>
          </ol>
          <p className="muted small">
            ProtocolX (operated by Northlatch Labs LLC) provides the draw software. We are not the promoter, we do not hold
            the prize, and we cannot alter a competition once it is running.
          </p>
        </section>

        <section className="panel entrants">
          <p className="label">Who is in the draw</p>
          <h2>
            {entrants === null
              ? 'The entrant list is read from the chain.'
              : entrants.participants.length === 0
                ? 'Nobody has entered yet.'
                : `${entrants.participants.length.toLocaleString()} ${entrants.participants.length === 1 ? 'entrant holds' : 'entrants hold'} ${entrants.totalTickets.toLocaleString()} ${entrants.totalTickets === 1 ? 'ticket' : 'tickets'}.`}
          </h2>
          <p className="muted">
            Rebuilt from every entry transaction on chain, not from a list we keep. Tickets are
            weight: hold ten of a hundred and you hold ten of the hundred numbers the draw can
            land on — one entrant record, ten places in the list. A free entry appears here
            identically.
          </p>
          {entrants && entrants.participants.length > 0 && (
            <>
              <div className="tablewrap">
                <table className="entranttable">
                  <thead>
                    {/* Not "Chance". A column of per-entrant percentages under that heading is
                        an odds table, which this product does not publish. Same number, named
                        for what the contract actually holds: a share of a sealed list. */}
                    <tr><th>Entrant</th><th className="num">Tickets</th><th className="num">Share of the list</th><th>Entered</th></tr>
                  </thead>
                  <tbody>
                    {entrants.participants.map((p) => {
                      const mine = account?.address === p.entrant;
                      const won = raffle.winner === p.entrant;
                      return (
                        <tr key={p.entrant} className={won ? 'won' : mine ? 'mine' : ''}>
                          <td>
                            <a href={`https://suiscan.xyz/mainnet/account/${p.entrant}`} target="_blank" rel="noreferrer"><code>{p.entrant.slice(0, 10)}…{p.entrant.slice(-6)}</code></a>
                            {mine && <span className="tag">you</span>}
                            {won && <span className="tag win">winner</span>}
                          </td>
                          <td className="num">{p.tickets.toLocaleString()}</td>
                          <td className="num">{entrants.totalTickets > 0 ? `${((p.tickets / entrants.totalTickets) * 100).toFixed(2)}%` : '—'}</td>
                          <td>{p.free ? 'Free entry' : formatMinor(p.paidMinor, deployment.decimals, deployment.symbol)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="muted small">
                {raffle.state === STATE.OPEN
                  ? 'Sales are open, so these shares move with every ticket sold. They are final only once the list is sealed.'
                  : 'Sales have closed. This list is sealed — nothing can be added to it.'}
                {!entrants.complete && ' Showing the earliest entries only; the list is longer than this page reads.'}
              </p>
            </>
          )}
        </section>

        <StackStrip />
      </main>
      <V3Footer lastSettlement={null} />
    </div>
  );
}
