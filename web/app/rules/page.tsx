// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSuiClient } from '@mysten/dapp-kit';
import { v3Fonts } from '../v3/fonts';
import { V3Crumbs, V3Footer, V3Nav } from '../v3/Chrome';
import s3 from '../v3.module.css';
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
      <div className={`${s3.page} ${v3Fonts}`} style={{ display: 'flex', flexDirection: 'column' }}>
        <V3Nav active="rules" />
        <V3Crumbs here="rules" />
      <main id="main">

        <section className={`${s3.wrap} ${s3.grid2}`} style={{ padding: '48px 32px 40px', width: '100%' }}>
          <div>
            <p className={s3.kicker}>Competition rules</p>
            <h1 className={s3.h1} style={{ fontSize: 'clamp(34px, 4.3vw, 52px)', marginBottom: 18 }}>
              Rules are written <em className={s3.em}>per competition.</em>
            </h1>
            <p className={s3.body} style={{ margin: '0 auto 26px', maxWidth: '56ch' }}>
              Every competition sets its own price, limits, closing time and free entry routes, so
              its rules are generated from that competition&rsquo;s own settings rather than stated
              once here. Open a competition and follow its rules link.
            </p>
            <Link className={s3.btn} href="/competitions">See the competitions</Link>
          </div>
          <div className={s3.panel} style={{ aspectRatio: '4/3', position: 'relative', overflow: 'hidden' }}>
            {/* Vector illustration: this competition's settings flow into its generated rules —
                the document watermarked with the Draw Vault, not a letter. */}
            <svg viewBox="0 0 400 300" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden="true">
              <text x={32} y={26} fontSize={10} letterSpacing={2} fill="var(--v3-soft)" opacity={0.8} style={{ fontFamily: "var(--v3-mono), monospace" }}>THE COMPETITION&rsquo;S SETTINGS</text>
              {(['PRICE', 'CLOSE TIME', 'LIMITS', 'FREE ROUTE'] as const).map((label, i) => (
                <g key={label}>
                  <rect x={32} y={48 + i * 58} width={104} height={40} rx={8} fill={i === 3 ? 'var(--v3-mint-tint)' : 'var(--v3-glow)'} stroke="var(--v3-edge)" />
                  <text x={84} y={72 + i * 58} textAnchor="middle" fontSize={10} letterSpacing={1.2} fill={i === 3 ? 'var(--v3-mint)' : 'var(--v3-soft)'} style={{ fontFamily: "var(--v3-mono), monospace" }}>{label}</text>
                  <line x1={136} y1={68 + i * 58} x2={196} y2={i === 0 ? 92 : i === 1 ? 130 : i === 2 ? 168 : 206} stroke="var(--v3-edge)" strokeWidth="1.5" strokeDasharray="4 4" />
                </g>
              ))}
              <rect x={200} y={54} width={158} height={200} rx={12} fill="var(--v3-mint-tint)" stroke="var(--v3-edge-2)" />
              {/* the seal bar over the document's top edge — a list that closed */}
              <rect x={252} y={46} width={54} height={16} rx={8} fill="var(--v3-gold)" />
              {[88, 110, 132, 154, 176].map((y) => (
                <line key={y} x1={220} y1={y} x2={338} y2={y} stroke="var(--v3-edge)" strokeWidth="2" strokeLinecap="round" opacity={0.5} />
              ))}
              <g transform="translate(279 208) scale(0.09) translate(-256 -256)">
                <rect x="64" y="64" width="384" height="384" rx="92" fill="none" stroke="var(--v3-brand-vault)" strokeWidth="36" />
                <circle cx="172" cy="172" r="34" fill="var(--v3-brand-vault)" />
                <circle cx="340" cy="172" r="34" fill="var(--v3-brand-vault)" />
                <circle cx="172" cy="340" r="34" fill="var(--v3-brand-vault)" />
                <circle cx="340" cy="340" r="34" fill="var(--v3-brand-vault)" />
                <circle cx="256" cy="256" r="54" fill="var(--v3-brand-seal)" />
              </g>
              <text x={279} y={246} textAnchor="middle" fontSize={9} letterSpacing={1.6} fill="var(--v3-soft)" style={{ fontFamily: "var(--v3-mono), monospace" }}>GENERATED RULES</text>
            </svg>
          </div>
        </section>

        <section className={s3.wrap} style={{ padding: '24px 32px 88px', width: '100%', flex: 1 }}>
          <p className={s3.kicker}>What is the same for every competition</p>
          <h2 className={s3.h2} style={{ fontSize: 38, marginBottom: 32 }}>Five things no organiser <em className={s3.em}>can change.</em></h2>
          <div style={{ display: 'grid', gap: 14 }}>
            <div className={s3.invRow}>
              <span className={`${s3.invNum} ${s3.gold}`}>01</span>
              <div><strong style={{ fontSize: 16 }}>The entrant list is sealed when sales close.</strong><span style={{ fontSize: 14, color: 'var(--v3-soft)' }}> Nothing can be added afterwards — a late ticket is a failed transaction, not a policy breach.</span></div>
              <span className={s3.invMark} style={{ width: 14, height: 14, borderRadius: '50%', background: 'var(--v3-gold)' }} />
            </div>
            <div className={s3.invRow}>
              <span className={`${s3.invNum} ${s3.mint}`}>02</span>
              <div><strong style={{ fontSize: 16 }}>The winning number comes from the blockchain,</strong><span style={{ fontSize: 14, color: 'var(--v3-soft)' }}> and does not exist until the draw transaction runs — no one can know it early, including us.</span></div>
              <span className={s3.invMark}><span className={s3.dotGreen} style={{ background: 'var(--v3-mint)', width: 14, height: 14 }} /></span>
            </div>
            <div className={s3.invRow}>
              <span className={`${s3.invNum} ${s3.mint}`}>03</span>
              <div><strong style={{ fontSize: 16 }}>The draw happens once.</strong><span style={{ fontSize: 14, color: 'var(--v3-soft)' }}> A second attempt is rejected by the contract — &ldquo;draw again&rdquo; is not a request the machine understands.</span></div>
              <span className={`${s3.invMark} ${s3.mono} ${s3.mint}`} style={{ fontSize: 13 }}>×1</span>
            </div>
            <div className={s3.invRow}>
              <span className={`${s3.invNum} ${s3.green}`}>04</span>
              <div><strong style={{ fontSize: 16 }}>A free entry weighs exactly what a paid ticket weighs.</strong><span style={{ fontSize: 14, color: 'var(--v3-soft)' }}> Enforced by the contract, not by the promoter.</span></div>
              <span className={`${s3.invMark} ${s3.mono} ${s3.green}`} style={{ fontSize: 13 }}>=</span>
            </div>
            <div className={s3.invRow}>
              <span className={`${s3.invNum} ${s3.mint}`}>05</span>
              <div><strong style={{ fontSize: 16 }}>The draw does not need the organiser.</strong><span style={{ fontSize: 14, color: 'var(--v3-soft)' }}> They hold an exclusive window that starts at the draw time; once it passes, anyone can trigger the draw — an absent organiser delays a result, never withholds one.</span></div>
              <span className={s3.invMark} style={{ width: 14, height: 14, borderRadius: '50%', border: '1.5px solid var(--v3-mint)' }} />
            </div>
          </div>
        </section>

        </main>
      <V3Footer lastSettlement={null} />
      </div>
    );
  }

  // Every figure below is this raffle's, read from chain — not prose that can drift from it.
  const { spec } = raffle;
  const DECIMALS = deployment.decimals;
  const SYMBOL = deployment.symbol;

  return (
    <div className={`${s3.page} ${v3Fonts}`}>
      <V3Nav active="rules" />
      <V3Crumbs here="rules" />
      <main id="main">
      <main>
        <section className={s3.wrap} style={{ padding: '48px 32px 8px' }}>
          <p className={s3.kicker}>Competition rules</p>
          <h1 className={s3.h1} style={{ fontSize: 'clamp(30px, 4vw, 46px)', marginBottom: 14 }}>{spec.title}</h1>
          <p className={s3.body} style={{ margin: '0 auto', maxWidth: '62ch' }}>
            Promoted by <strong>{spec.organiserLegalName}</strong>. These rules are generated from
            this competition’s own settings, so they cannot describe something the contract does not do.
          </p>
        </section>

        <section className={`${s3.wrap} ${s3.prose}`} style={{ padding: '16px 32px 48px' }}>
          <h2>1 · The promoter</h2>
          <p>
            This competition is promoted and operated by <strong>{spec.organiserLegalName}</strong>,
            who is solely responsible for the prize, its delivery, and compliance with all applicable
            law and licensing. The draw software and infrastructure are provided by Northlatch Labs LLC (operating as ProtocolX), which is not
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
            <strong>The question is enforced by this website, not by the contract.</strong> A
            person able to interact with the competition contract directly, without using this
            website, can enter without answering — and their entry is valid under these rules.
            Either you answer correctly and enter here, or you transact with the contract yourself
            and take your place in the same draw.
          </p>

          <h2>3 · Tickets, price and limits</h2>
          <ul>
            <li>Ticket price: <strong>{formatMinor(spec.ticketPriceMinor, DECIMALS, SYMBOL)}</strong> each.</li>
            <li>Total tickets available: <strong>{spec.totalTickets.toLocaleString()}</strong>.</li>
            <li>Maximum per person: <strong>{spec.maxPerEntrant.toLocaleString()}</strong> tickets, across paid and free entries combined.</li>
            <li>Sales close: <strong>{new Date(spec.closesAtMs).toLocaleString()}</strong> (shown in your local time). No entry is accepted after this moment — the contract refuses it.</li>
            <li>Network fees: <strong>{spec.gasSponsored ? `paid by ${spec.organiserLegalName}` : 'paid by the entrant'}</strong>.</li>
          </ul>

          <h2>4 · Free entry</h2>
          {spec.freeRoutes.length === 0 ? (
            <p>This competition does not offer a free entry route.</p>
          ) : (
            <>
              <p>
                A free entry <strong>weighs exactly what a paid ticket weighs</strong>. One free
                entry is one ticket, placed in the same sealed list with the same weight. This is
                enforced by the contract, not by policy.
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

          <h2>5 · Minimum paid tickets, and what happens if they are not sold</h2>
          <p>
            The draw goes ahead only if at least <strong>{spec.minTickets.toLocaleString()} paid</strong>{' '}
            tickets are sold by the close. Free entries are full entries in the draw and carry the
            same weight as a paid ticket, but they do not count toward this minimum — the contract
            measures it on tickets somebody paid for, so that the party granting free entries
            cannot use them to convert an owed refund into a payout. If fewer paid tickets are
            sold, the competition does not run and{' '}
            <strong>every entrant who paid is refunded in full</strong>. The refund is a function of
            the contract that any entrant may call for themselves; it does not depend on the
            promoter processing it, and it cannot be withheld.
          </p>

          <h2>6 · The draw</h2>
          <p>The draw takes place at or after <strong>{new Date(spec.drawAtMs).toLocaleString()}</strong> (shown in your local time).</p>
          <ol>
            <li>When sales close, the list of entries is sealed. Nothing can be added or removed.</li>
            <li>The draw transaction obtains a random number from the Sui network’s randomness beacon. This number does not exist before the transaction executes and cannot be predicted or influenced by the promoter, by ProtocolX, or by any entrant.</li>
            <li>That number selects one ticket from the sealed list. Every ticket carries equal weight.</li>
            <li>The result is written on chain once. The contract rejects any further attempt to draw, so a draw cannot be repeated or replaced.</li>
            <li>If the promoter has not triggered the draw within their exclusive window, <strong>any person may trigger it</strong>. The result cannot be indefinitely withheld.</li>
          </ol>
          <p className="muted">
            There is no mechanism, for the promoter or for ProtocolX, to void a result and
            draw again. Because entry through this website is impossible without a correct answer,
            no winner can be disqualified on that ground afterwards — the check happens before the
            money, not after the draw.
          </p>

          <h2>7 · Verifying the result yourself</h2>
          <p>
            Every step above is a public transaction. Given the sealed entry list and the random
            number — both readable from the blockchain by anyone — the winning ticket is a
            calculation you can repeat independently, without trusting {spec.organiserLegalName} or
            ProtocolX. Nothing about the result rests on either party’s word.
          </p>

          <h2>8 · Prize</h2>
          <p>{spec.prizeDescription}</p>
          <p>
            The prize is provided and delivered by {spec.organiserLegalName}. ProtocolX never
            holds the prize and gives no warranty as to its description, condition or delivery.
          </p>

          <h2>9 · Eligibility and law</h2>
          <p>
            Eligibility, age limits, territorial restrictions, and all licensing and regulatory
            compliance are the responsibility of {spec.organiserLegalName}. Entrants should read the
            promoter’s own terms in addition to these rules.
          </p>
        </section>

        <section className={s3.wrap} style={{ padding: '0 32px 72px' }}>
          <div className={s3.panel} style={{ padding: '28px 32px' }}>
          <p className={s3.kicker}>What these rules rest on</p>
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
          </div>
        </section>
      </main>
      </main>
      <V3Footer lastSettlement={null} />
    </div>
  );
}
