// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useSuiClient } from '@mysten/dapp-kit';
import { SiteHeader } from '../../components/SiteHeader';
import { SiteFooter } from '../../components/SiteFooter';
import {
  RaffleNotFound,
  readRaffle,
  readVerification,
  stateName,
  type ChainRaffle,
  type Verification,
} from '../../chain/client';
import { DEPLOYMENT, STATE, presentationFor } from '../../chain/deployments';
import { formatMinor } from '../../domain/raffle';

/**
 * The public receipt for one competition.
 *
 * A live stream proves a number was read out. It cannot prove the entrant list was final before
 * the winning number existed, and that is the one thing anyone disputing a result will ask about.
 *
 * On this contract it is not a claim, it is two transactions. `close` seals the list; `draw` runs
 * against the sealed list and aborts unless the state is already CLOSED, so the draw cannot
 * precede the seal — not by policy, but because the second transaction would fail. This page puts
 * both on screen with their times and their links and lets the reader check the order themselves.
 *
 * Written for two people at once: someone who wants to know their entry counted, and someone who
 * thinks the whole thing is rigged. Every sentence that asserts a fact is followed by the
 * transaction that proves it, so neither has to take our word for anything.
 */

const short = (s: string, head = 10, tail = 6) =>
  s.length > head + tail + 1 ? `${s.slice(0, head)}…${s.slice(-tail)}` : s;

const stamp = (ms: number) =>
  ms ? new Date(ms).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'medium' }) : '—';

const TX = (d: string) => `https://suiscan.xyz/mainnet/tx/${d}`;
const OBJ = (id: string) => `https://suiscan.xyz/mainnet/object/${id}`;
const ACC = (a: string) => `https://suiscan.xyz/mainnet/account/${a}`;

export default function VerifyPage() {
  const client = useSuiClient();
  const params = useParams<{ id: string }>();
  const raffleId = typeof params.id === 'string' ? params.id : '';

  const [raffle, setRaffle] = useState<ChainRaffle | null>(null);
  const [proof, setProof] = useState<Verification | null>(null);
  /**
   * Two failures that must never wear each other's message.
   *
   * `unreachable` means we could not ask. `missing` means we asked and the chain said there is no
   * such object — most often a truncated id, because the ids displayed on these pages are
   * abbreviated for reading and an abbreviation pasted into a URL is not an address.
   *
   * The first version of this page reported both as "the chain could not be reached", which turns
   * a mistyped link into a reported outage. On a page whose entire purpose is that an outage and
   * an observation never look alike, that was the wrong sentence in the wrong place.
   */
  const [failure, setFailure] = useState<
    { kind: 'missing' | 'unreachable' | 'malformed'; detail: string } | null
  >(null);

  const wellFormed = /^0x[0-9a-fA-F]{64}$/.test(raffleId);

  const load = useCallback(async () => {
    if (!raffleId) return;
    if (!wellFormed) {
      setFailure({
        kind: 'malformed',
        detail: `${raffleId.length} characters — a Sui object id is 0x followed by 64.`,
      });
      return;
    }
    try {
      setFailure(null);
      const [r, v] = await Promise.all([
        readRaffle(client, raffleId, presentationFor(raffleId)),
        readVerification(client, raffleId),
      ]);
      setRaffle(r);
      setProof(v);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setFailure({
        kind: e instanceof RaffleNotFound ? 'missing' : 'unreachable',
        detail: msg,
      });
    }
  }, [client, raffleId, wellFormed]);

  useEffect(() => {
    void load();
  }, [load]);

  if (failure) {
    return (
      <>
        <SiteHeader />
        <main className="home">
          <section className="panel">
            {failure.kind === 'unreachable' ? (
              <>
                <h1>We could not check this competition</h1>
                <p className="muted">
                  The chain did not answer, so nothing was verified either way. This says nothing
                  about the competition itself — the record is still on Sui, and this page will
                  read it as soon as the network responds. Try again in a moment.
                </p>
              </>
            ) : failure.kind === 'malformed' ? (
              <>
                <h1>That is not a full competition address</h1>
                {/* Describes the shape rather than quoting a real address. An illustration lifted
                    from a live competition reads as data, and a reader cannot tell which parts of a
                    page are real if some of it is only there to make a point. */}
                <p className="muted">
                  Addresses on these pages are shortened so they can be read, with the middle
                  replaced by an ellipsis. That shortened form is a label rather than an address, so
                  it cannot be pasted into a link. Use the <b>Verify this draw</b> button on a
                  competition, or copy the full address from a block explorer.
                </p>
              </>
            ) : (
              <>
                <h1>No competition at this address</h1>
                <p className="muted">
                  The chain answered, and there is no competition object at that address. The
                  address is well formed, so it is either from a different network or it was never
                  a competition. Nothing is wrong with the network or with this page.
                </p>
              </>
            )}
            <p className="hint">{failure.detail}</p>
            <div className="herocta orgcta">
              <a className="go" href="/">See competitions</a>
            </div>
          </section>
        </main>
        <SiteFooter />
      </>
    );
  }

  if (!raffle || !proof) {
    return (
      <>
        <SiteHeader />
        <main className="home">
          <section className="panel">
            <p className="muted">Reading this competition from the chain…</p>
          </section>
        </main>
        <SiteFooter />
      </>
    );
  }

  const D = DEPLOYMENT.decimals;
  const S = DEPLOYMENT.symbol;
  const sealedAt = proof.sealed?.atMs ?? 0;
  const drawnAt = proof.drawn?.atMs ?? 0;
  const orderHolds = sealedAt > 0 && drawnAt > 0 && drawnAt >= sealedAt;
  const gapMs = orderHolds ? drawnAt - sealedAt : 0;

  const winningTicket =
    proof.drawn && typeof proof.drawn.detail.winning_ticket !== 'undefined'
      ? String(proof.drawn.detail.winning_ticket)
      : null;
  const inDraw =
    proof.drawn && typeof proof.drawn.detail.total_tickets_in_draw !== 'undefined'
      ? String(proof.drawn.detail.total_tickets_in_draw)
      : null;

  return (
    <>
      <SiteHeader />
      <main className="home">
        <section className="hero">
          <p className="eyebrow">Public verification</p>
          <h1>{raffle.spec.title}</h1>
          <p className="lede">
            Run by {raffle.spec.organiserLegalName}. Everything below was read from Sui mainnet just
            now — not from our records. Every line links to the transaction that proves it.
          </p>
        </section>

        {/* The claim that matters, stated as an order of events rather than as an assurance. */}
        <section className={`panel proof ${orderHolds ? 'holds' : ''}`}>
          <p className="label">The question everybody asks</p>
          <h2>Was the entrant list final before the winning number existed?</h2>

          {orderHolds ? (
            <>
              <p className="verdict-line">
                <b>Yes.</b> The list was sealed at {stamp(sealedAt)} and the winner was drawn{' '}
                {gapMs >= 60_000
                  ? `${Math.round(gapMs / 60_000)} minutes later`
                  : `${Math.round(gapMs / 1000)} seconds later`}
                , in a separate transaction.
              </p>
              <p className="muted">
                The draw could not have run first. It reads the sealed list, and the contract
                rejects it unless sealing has already happened — so an earlier draw is not a rule
                somebody chose to follow, it is a transaction that would have failed.
              </p>
              <div className="prooflinks">
                <a className="digest" href={TX(proof.sealed!.digest)} target="_blank" rel="noreferrer">
                  <code>Sealed · {short(proof.sealed!.digest)}</code>
                </a>
                <a className="digest" href={TX(proof.drawn!.digest)} target="_blank" rel="noreferrer">
                  <code>Drawn · {short(proof.drawn!.digest)}</code>
                </a>
              </div>
            </>
          ) : (
            <p className="muted">
              This competition has not been drawn yet, so there is nothing to verify about a
              result. It is currently <b>{stateName(raffle.state)}</b>. This page will show the
              sealing and the draw as soon as each happens.
            </p>
          )}
        </section>

        {proof.drawn && (
          <section className="band">
            <div className="bandhead">
              <h2>The result</h2>
              <p>Drawn from Sui&rsquo;s own randomness at {stamp(drawnAt)}.</p>
            </div>
            <div className="panel stats">
              <div className="stat">
                <span className="k">Winning number</span>
                <span className="v big">#{winningTicket}</span>
                {inDraw ? <small>out of {inDraw} in the draw</small> : null}
              </div>
              <div className="stat wide">
                <span className="k">Winner</span>
                <span className="v">
                  <a className="digest" href={ACC(String(proof.drawn.detail.winner))} target="_blank" rel="noreferrer">
                    <code>{String(proof.drawn.detail.winner)}</code>
                  </a>
                </span>
                <small>The address the prize is owed to. Anyone can open it and read its history.</small>
              </div>
            </div>
          </section>
        )}

        <section className="band">
          <div className="bandhead">
            <h2>Everything that happened, in order</h2>
            <p>
              {proof.steps.length} transactions, oldest first. Each one is public and permanent.
              {!proof.complete && ' This list reached its page limit and may be partial.'}
            </p>
          </div>
          <ol className="timeline">
            {proof.steps.map((s, i) => (
              <li key={`${s.digest}-${i}`} className={`tl ${s.kind}`}>
                <span className="tl-when">{stamp(s.atMs)}</span>
                <span className="tl-what">
                  {s.kind === 'created' && 'Competition created'}
                  {s.kind === 'entry' &&
                    `${String(s.detail.tickets)} ${
                      s.detail.free ? 'free entries' : 'tickets'
                    } from ${short(String(s.detail.entrant))}`}
                  {s.kind === 'sealed' &&
                    `Entrant list sealed — ${String(s.detail.sold)} sold, minimum ${
                      s.detail.minimum_met ? 'met' : 'not met'
                    }`}
                  {s.kind === 'drawn' && `Winner drawn — number #${String(s.detail.winning_ticket)}`}
                  {s.kind === 'paid' &&
                    `Paid out ${formatMinor(BigInt(String(s.detail.amount ?? 0)), D, S)}`}
                </span>
                <a className="digest tl-link" href={TX(s.digest)} target="_blank" rel="noreferrer">
                  <code>{short(s.digest, 8, 6)}</code>
                </a>
              </li>
            ))}
          </ol>
        </section>

        <section className="panel guarantee">
          <p className="label">Check it without us</p>
          <h2>Nothing on this page depends on ProjectX being honest.</h2>
          <p className="muted">
            Every figure here is read from public objects on Sui mainnet. Open them on a block
            explorer and you will read exactly what this page reads. If this site disappeared
            tomorrow, the record would not.
          </p>
          <div className="prooflinks">
            <a className="digest" href={OBJ(raffleId)} target="_blank" rel="noreferrer">
              <code>This competition · {short(raffleId)}</code>
            </a>
            <a className="digest" href={OBJ(DEPLOYMENT.packageId)} target="_blank" rel="noreferrer">
              <code>The contract · {short(DEPLOYMENT.packageId)}</code>
            </a>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
