// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSuiClient } from '@mysten/dapp-kit';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { readRaffle, type ChainRaffle } from '../chain/client';
import { DEPLOYMENT, presentationFor } from '../chain/deployments';
import { formatMinor } from '../domain/raffle';

/**
 * The rules a competition is actually run under.
 *
 * Written against the raffle's own configuration rather than as static prose, so the page cannot
 * drift from the contract it describes. Where a rule is the organiser's, it says so; where it is
 * enforced by the contract, it says that instead — the distinction is the point of the page.
 */
export default function RulesPage() {
  const client = useSuiClient();
  const [raffle, setRaffle] = useState<ChainRaffle | null>(null);
  const [raffleId, setRaffleId] = useState<string | null>(null);

  const deployment = DEPLOYMENT;

  // Which competition's rules these are. Read after mount so the static prerender and the first
  // client render cannot disagree about it.
  useEffect(() => {
    setRaffleId(new URLSearchParams(window.location.search).get('id'));
  }, []);

  useEffect(() => {
    if (!raffleId) { setRaffle(null); return; }
    readRaffle(client, raffleId, presentationFor(raffleId))
      .then(setRaffle)
      .catch(() => setRaffle(null));
  }, [client, raffleId]);

  if (!raffle) {
    return (
      <>
        <SiteHeader />
        <main>
          <section className="hero">
            <p className="promoter">Competition rules</p>
            <h1>Rules are written per competition.</h1>
            <p className="lede">
              Every competition sets its own price, limits, closing time and free entry routes, so
              its rules are generated from that competition’s own settings rather than stated once
              here. Open a competition and follow its rules link.
            </p>
            <Link className="go" href="/">See the competitions</Link>
          </section>
          <section className="panel guarantee">
            <p className="label">What is the same for every competition</p>
            <ol className="guarantees">
              <li><div><b>The entrant list is sealed when sales close.</b> Nothing can be added afterwards.</div></li>
              <li><div><b>The winning number comes from the blockchain,</b> and does not exist until the draw transaction runs.</div></li>
              <li><div><b>The draw happens once.</b> A second attempt is rejected by the contract.</div></li>
              <li><div><b>A free entry weighs exactly what a paid ticket weighs.</b> That is enforced by the contract, not by the promoter.</div></li>
              <li><div><b>The draw does not need the organiser.</b> After the draw time, anyone can trigger it.</div></li>
            </ol>
          </section>
          <SiteFooter />
        </main>
      </>
    );
  }

  // Every figure below is this raffle's, read from chain — not prose that can drift from it.
  const { spec } = raffle;
  const DECIMALS = deployment.decimals;
  const SYMBOL = deployment.symbol;

  return (
    <>
      <SiteHeader />
      <main>
        <section className="hero">
          <p className="promoter">Competition rules</p>
          <h1>{spec.title}</h1>
          <p className="lede">
            Promoted by <strong>{spec.organiserLegalName}</strong>. These rules are generated from
            this competition’s own settings, so they cannot describe something the contract does not do.
          </p>
        </section>

        <section className="panel rules">
          <h2>1 · The promoter</h2>
          <p>
            This competition is promoted and operated by <strong>{spec.organiserLegalName}</strong>,
            who is solely responsible for the prize, its delivery, and compliance with all applicable
            law and licensing. ProjectX Protocol supplies the draw software and infrastructure, is not
            the promoter, does not hold the prize, and has no ability to select or alter the winner.
          </p>

          <h2>2 · Entry through this website requires a correct answer</h2>
          <p>
            The option to buy tickets does not appear until the skill question is answered
            correctly. An incorrect answer cannot become an entry, so no entry bought here is ever
            in doubt on that ground. You may reconsider your answer as many times as you wish
            before buying.
          </p>
          <p>
            <strong>The contract does not record or check answers.</strong> A person able to
            interact with the competition contract directly, without using this website, can enter
            without answering — and their entry is valid.{' '}
            {spec.organiserLegalName} regards the ability to do that as satisfying the skill
            requirement more than the question does. Either you answer correctly and enter here, or
            you transact with the contract yourself and take your place in the same draw.
          </p>

          <h2>3 · Tickets, price and limits</h2>
          <ul>
            <li>Ticket price: <strong>{formatMinor(spec.ticketPriceMinor, DECIMALS, SYMBOL)}</strong> each.</li>
            <li>Total tickets available: <strong>{spec.totalTickets.toLocaleString()}</strong>.</li>
            <li>Maximum per person: <strong>{spec.maxPerEntrant.toLocaleString()}</strong> tickets, across paid and free entries combined.</li>
            <li>Sales close: <strong>{new Date(spec.closesAtMs).toLocaleString()}</strong>. No entry is accepted after this moment — the contract refuses it.</li>
            <li>Network fees: <strong>{spec.gasSponsored ? `paid by ${spec.organiserLegalName}` : 'paid by the entrant'}</strong>.</li>
          </ul>

          <h2>4 · Free entry</h2>
          {spec.freeRoutes.length === 0 ? (
            <p>This competition does not offer a free entry route.</p>
          ) : (
            <>
              <p>
                A free entry carries <strong>exactly the same chance of winning</strong> as a paid
                ticket. One free entry is one ticket, placed in the same sealed list with the same
                weight. This is enforced by the contract, not by policy.
              </p>
              {spec.freeRoutes.map((r) => (
                <div key={r.kind} className="ruleblock">
                  <h3>{r.label}</h3>
                  <p>{r.instructions}</p>
                  <p className="muted">
                    Limit: {r.maxPerEntrant} free {r.maxPerEntrant === 1 ? 'entry' : 'entries'} per person for this competition.
                  </p>
                </div>
              ))}
            </>
          )}

          <h2>5 · Minimum tickets, and what happens if they are not sold</h2>
          <p>
            The draw goes ahead only if at least <strong>{spec.minTickets.toLocaleString()}</strong> tickets
            are sold by the close. If fewer are sold, the competition does not run and{' '}
            <strong>every entrant is refunded in full</strong>. The refund is a function of the
            contract that any entrant may call for themselves; it does not depend on the promoter
            processing it, and it cannot be withheld.
          </p>

          <h2>6 · The draw</h2>
          <p>The draw takes place at or after <strong>{new Date(spec.drawAtMs).toLocaleString()}</strong>.</p>
          <ol>
            <li>When sales close, the list of entries is sealed. Nothing can be added or removed.</li>
            <li>The draw transaction obtains a random number from the Sui network’s randomness beacon. This number does not exist before the transaction executes and cannot be predicted or influenced by the promoter, by ProjectX Protocol, or by any entrant.</li>
            <li>That number selects one ticket from the sealed list. Every ticket has an equal chance.</li>
            <li>The result is written on chain once. The contract rejects any further attempt to draw, so a draw cannot be repeated or replaced.</li>
            <li>If the promoter has not triggered the draw within their exclusive window, <strong>any person may trigger it</strong>. The result cannot be indefinitely withheld.</li>
          </ol>
          <p className="muted">
            There is no mechanism, for the promoter or for ProjectX Protocol, to void a result and
            draw again. Because entry through this website is impossible without a correct answer,
            no winner can be disqualified on that ground afterwards — the check happens before the
            money, not after the draw.
          </p>

          <h2>7 · Verifying the result yourself</h2>
          <p>
            Every step above is a public transaction. Given the sealed entry list and the random
            number — both readable from the blockchain by anyone — the winning ticket is a
            calculation you can repeat independently, without trusting {spec.organiserLegalName} or
            ProjectX Protocol. Nothing about the result rests on either party’s word.
          </p>

          <h2>8 · Prize</h2>
          <p>{spec.prizeDescription}</p>
          <p>
            The prize is provided and delivered by {spec.organiserLegalName}. ProjectX Protocol never
            holds the prize and gives no warranty as to its description, condition or delivery.
          </p>

          <h2>9 · Eligibility and law</h2>
          <p>
            Eligibility, age limits, territorial restrictions, and all licensing and regulatory
            compliance are the responsibility of {spec.organiserLegalName}. Entrants should read the
            promoter’s own terms in addition to these rules.
          </p>
        </section>

        <section className="panel disclaimer">
          <p className="label">What these rules rest on</p>
          <ul>
            <li>
              <strong>These rules describe <code>raffle_v1</code> as deployed on Sui mainnet.</strong>{' '}
              This competition is a public object on that chain, and the contract that runs the
              draw is published there. Both can be read without this website:{' '}
              <a className="digest" href={`https://suiscan.xyz/mainnet/object/${raffle.id}`} target="_blank" rel="noreferrer"><code>this competition</code></a>
              {' · '}
              <a className="digest" href={`https://suiscan.xyz/mainnet/object/${deployment.packageId}`} target="_blank" rel="noreferrer"><code>the contract</code></a>.
            </li>
            <li><strong>These rules are not legal advice</strong> and have not been reviewed by a lawyer. A promoter must have their own counsel review them before running a real competition.</li>
          </ul>
        </section>

        <SiteFooter />
      </main>
    </>
  );
}
