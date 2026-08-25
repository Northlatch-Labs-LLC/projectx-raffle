// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { useCallback, useEffect, useState } from 'react';
import { ConnectButton, useSuiClient } from '@mysten/dapp-kit';
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';
import { StackStrip } from './components/StackStrip';
import { DrawArt } from './components/DrawArt';
import { HeroBackdrop } from './components/HeroBackdrop';
import { SegmentReadout } from './components/SegmentDigits';
import { delistedRaffleIds, readAllRaffles, readPlatform, type RaffleSummary } from './chain/client';
import { DEPLOYMENT, STATE } from './chain/deployments';
import { formatMinor, soldPercent } from './domain/raffle';

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/**
 * The entrance stagger, as an inline custom property the stylesheet multiplies by 60ms.
 *
 * Capped, because an uncapped stagger is a bug waiting for inventory: the fortieth competition
 * would sit invisible for two and a half seconds while the page looked finished, and a reader
 * scrolling straight down would meet blank space. Six steps is enough to read as a sequence and
 * short enough that the last card is never the reason the page feels slow.
 */
/** Spoken forms for the countdown units, so the readout is legible to a screen reader. */
const UNIT_WORD: Record<string, string> = { d: 'days', h: 'hours', m: 'minutes', s: 'seconds' };

const STAGGER_CAP = 6;
const step = (i: number) => ({ '--i': Math.min(i, STAGGER_CAP) }) as React.CSSProperties;

/**
 * Time left, down to the second.
 *
 * All four units, always. Showing only days and hours made a card that re-renders every second
 * change once an hour, so a live competition read as a static sticker beside a competition page
 * whose clock visibly ticks. The two now agree.
 */
function timeLeft(toMs: number, now: number) {
  const ms = toMs - now;
  if (ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  return [
    [Math.floor(s / 86_400), 'd'],
    [Math.floor((s % 86_400) / 3_600), 'h'],
    [Math.floor((s % 3_600) / 60), 'm'],
    [s % 60, 's'],
  ] as const;
}

/**
 * A competition that has not finished, in any of the three phases before a result.
 *
 * The phase is passed in rather than re-derived here: the caller has already partitioned by it,
 * and deriving it twice is how the two halves come to disagree. It decides the badge, which clock
 * is counted down, and what the card invites you to do — a sealed competition that still says
 * "Open" above a countdown to a time that has passed is worse than not showing the card at all.
 */
function LiveCard({
  r, now, D, S, phase = 'open', i = 0,
}: {
  r: RaffleSummary; now: number; D: number; S: string;
  phase?: 'open' | 'awaiting-seal' | 'sealed';
  /** Stagger step for the entrance. Capped by `step()` so a long list does not crawl. */
  i?: number;
}) {
  const pct = soldPercent(r.sold, r.totalTickets);
  const countingTo = phase === 'sealed' ? r.drawAtMs : r.closesAtMs;
  const left = timeLeft(countingTo, now);
  const closingSoon = phase === 'open' && r.closesAtMs - now < 24 * 3_600_000;
  const badge =
    phase === 'sealed' ? 'Sealed' : phase === 'awaiting-seal' ? 'Sales closed' : closingSoon ? 'Closing soon' : 'Open';
  const clockLabel =
    phase === 'sealed' ? 'until the draw' : phase === 'awaiting-seal' ? 'sales have ended' : 'until sales close';
  const spentLabel = phase === 'sealed' ? 'drawing now' : 'closed';
  const cta =
    phase === 'open' ? 'Enter this competition' : 'See where this stands';

  return (
    <li className="ccard live" style={step(i)}>
      <a href={`/raffle/${r.id}`}>
        <header>
          <span className="cpromoter">{r.organiserLegalName}</span>
          <span className={`cbadge ${closingSoon ? 'soon' : ''}`}>
            <i aria-hidden="true" />
            {badge}
          </span>
        </header>

        <h3 className="ctitle">{r.title}</h3>
        <p className="cprize">{r.prize}</p>

        <div className="cclock">
          {left ? (
            // The readout is decorative markup around a real figure, so the accessible name lives
            // on the wrapper and the segments are hidden. Otherwise a screen reader reads dozens
            // of polygons instead of "04 hours".
            left.map(([v, u]) => (
              <span key={u} className="unit" aria-label={`${v} ${UNIT_WORD[u]}`}>
                <SegmentReadout value={String(v).padStart(2, '0')} urgent={closingSoon} />
                <em aria-hidden="true">{u}</em>
              </span>
            ))
          ) : (
            <span className="unit"><b>—</b><em>{spentLabel}</em></span>
          )}
          <span className="clabel">{clockLabel}</span>
        </div>

        <div className="cprogress" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
        <div className="cstats">
          <span><b>{r.sold.toLocaleString()}</b> of {r.totalTickets.toLocaleString()} sold</span>
          <span><b>{formatMinor(r.ticketPriceMinor, D, S)}</b> a ticket</span>
        </div>

        <span className="cgo">{cta}<i aria-hidden="true">→</i></span>
      </a>
    </li>
  );
}

function ResultCard({ r, D, S, i = 0 }: { r: RaffleSummary; D: number; S: string; i?: number }) {
  const refunded = r.state === STATE.REFUNDING;
  return (
    <li className={`ccard result ${refunded ? 'refunded' : ''}`} style={step(i)}>
      <a href={`/raffle/${r.id}`}>
        <header>
          <span className="cpromoter">{r.organiserLegalName}</span>
          <span className="cbadge done">{refunded ? 'Refunded' : 'Drawn'}</span>
        </header>

        {refunded ? (
          <>
            <h3 className="ctitle">{r.title}</h3>
            <p className="cprize">
              This competition did not reach its minimum of {r.minTickets.toLocaleString()}{' '}
              tickets, so every entrant is refunded in full.
            </p>
          </>
        ) : (
          <>
            <div className="cwin">
              <span className="cwin-label">Winning ticket</span>
              <span className="cwin-num">#{r.winningTicket ?? '—'}</span>
              <span className="cwin-of">drawn from {r.sold.toLocaleString()}</span>
            </div>
            <h3 className="ctitle small">{r.title}</h3>
            {r.winner && (
              <p className="cwinner">Won by <code>{short(r.winner)}</code></p>
            )}
          </>
        )}

        <div className="cstats">
          <span><b>{r.sold.toLocaleString()}</b> tickets</span>
          <span><b>{formatMinor(r.ticketPriceMinor, D, S)}</b> each</span>
        </div>
        <span className="cgo">See the entrant list<i aria-hidden="true">→</i></span>
      </a>
      {/* Outside the card's own anchor, because a link inside a link is invalid markup and the
          browser resolves it by discarding one of them.

          This is the only route to the verification page. Without it that page could be reached
          only by assembling its URL by hand from an address shown in shortened form — and a
          shortened address is a label rather than an address, so the attempt fails and the page
          looks broken when it is the link that was never built. */}
      {!refunded && (
        <a className="cverify" href={`/verify/${r.id}`}>
          Verify this draw
        </a>
      )}
    </li>
  );
}

export default function HomePage() {
  const client = useSuiClient();
  const deployment = DEPLOYMENT;

  const [list, setList] = useState<{ raffles: RaffleSummary[]; complete: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Raffles ProjectX no longer lists. Empty until read, so nothing is hidden while loading. */
  const [delisted, setDelisted] = useState<ReadonlySet<string>>(() => new Set());
  /** Competitions this platform has created. `null` until read — never shown as a placeholder. */
  const [drawCount, setDrawCount] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      setError(null);
      const [raffles, hidden, platform] = await Promise.all([
        readAllRaffles(client, deployment),
        delistedRaffleIds(client, deployment),
        // A failed read leaves the illustration without a number rather than with a stale one.
        readPlatform(client, deployment.platformId).catch(() => null),
      ]);
      setDelisted(hidden);
      setDrawCount(platform ? platform.rafflesCreated : null);
      setList(raffles);
    } catch (e) {
      setList(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [client, deployment]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Every competition lands in exactly one band, by partition rather than by independent filters.
  //
  // Filters let the same class of bug through twice. First a competition whose sales had ended but
  // whose list was not sealed matched neither "open" nor "results" and disappeared. Adding a filter
  // for that state fixed that state and no other: a sealed competition waiting for its draw time
  // then disappeared in exactly the same way, at exactly the moment its entrants most want to see
  // it. A partition cannot do that — anything the known cases miss falls to `other` and is still
  // rendered, so the failure is a band with an awkward heading rather than a vanished competition.
  const open: RaffleSummary[] = [];
  const awaitingSeal: RaffleSummary[] = [];
  const sealed: RaffleSummary[] = [];
  const done: RaffleSummary[] = [];
  const other: RaffleSummary[] = [];
  for (const r of list?.raffles ?? []) {
    // Withdrawn from ProjectX's listings by an on-chain, evented decision — never by a rule
    // inferred here. The competition, its sealed entrant list and its winning number are
    // untouched and still reachable by direct link, where a notice explains the withdrawal.
    // Delisting governs promotion; it does not remove a record.
    if (delisted.has(r.id)) continue;
    if (r.state === STATE.DRAWN || r.state === STATE.REFUNDING) done.push(r);
    else if (r.state === STATE.CLOSED) sealed.push(r);
    else if (r.state === STATE.OPEN) (now >= r.closesAtMs ? awaitingSeal : open).push(r);
    else other.push(r);
  }
  const D = deployment.decimals;
  const S = deployment.symbol;

  return (
    <>
      <SiteHeader action={<ConnectButton />} />
      <main className="home">
        {/* Two columns: the claim on one side, the mechanism and the way in on the other. Stacked,
            the sentence, the buttons and the illustration read as three unrelated blocks and the
            page had no focal point. Side by side the illustration sits next to the sentence it
            illustrates, and the controls sit with it rather than floating between paragraphs. */}
        <section className="hero homehero">
          <HeroBackdrop />

          <div className="homehero-grid">
            <div className="homehero-copy">
              <p className="eyebrow">Verifiable prize competitions</p>
              <h1>The draw happens <em>in public</em>.</h1>
              <p className="lede">
                Entries are recorded on a public ledger. When sales close the list is sealed, the
                winning number comes from the blockchain itself, and the result is there for anyone
                to check — including you.
              </p>
            </div>

            {/* Two audiences arrive here and the page previously offered neither of them an action:
                the hero was a sentence and an illustration. Someone looking for a competition needs
                the list, and an organiser — who is the one that pays — needs a way in that does not
                depend on noticing a nav item. The first control changes with inventory so it never
                points at an empty section.

                The illustration is captioned rather than left to be admired. It already performs
                the three beats in the order the contract runs them, so naming them turns a
                decoration into the shortest explanation of the product on the page. */}
            <div className="panel homehero-panel">
              <figure className="homeart-figure">
                <DrawArt className="homeart" drawNumber={drawCount} />
                <figcaption className="homeart-steps">
                  <span><b>1</b> Sales close, the list seals</span>
                  <span><b>2</b> Sui produces the number</span>
                  <span><b>3</b> Anyone re-derives it</span>
                </figcaption>
              </figure>

              <div className="herocta">
                {open.length > 0 ? (
                  <a className="go primary" href="#open">
                    {open.length === 1 ? 'See the open competition' : `See ${open.length} open competitions`}
                  </a>
                ) : (
                  <a className="go primary" href="/organiser">Run a competition</a>
                )}
                <a className="go ghost" href="/rules">How a draw works</a>
              </div>
            </div>
          </div>
        </section>

        {error ? (
          <section className="error">
            <strong>Could not reach the network</strong>
            <p>{error}</p>
          </section>
        ) : list === null ? (
          <section className="panel reading"><p className="muted">Reading competitions from chain…</p></section>
        ) : (
          <>
            {open.length > 0 ? (
              <section className="band" id="open">
                <div className="bandhead">
                  <h2>Open now</h2>
                  <p>{open.length === 1 ? 'One competition is' : `${open.length} competitions are`} taking entries.</p>
                </div>
                <ul className="cgrid">
                  {open.map((r, i) => <LiveCard key={r.id} r={r} now={now} D={D} S={S} i={i} />)}
                </ul>
              </section>
            ) : (
              <section className="panel empty">
                <h2>No competition is open right now.</h2>
                <p className="muted">
                  New competitions appear here the moment an organiser creates one, listed with
                  the prize, the ticket price and the number sold, straight from the contract.
                </p>
                <a className="go" href="/organiser">Run a competition</a>
              </section>
            )}

            <section className="band steps">
              <div className="bandhead">
                <h2>How a draw works</h2>
                <p>Three steps, each one a transaction anyone can look up.</p>
              </div>
              <ol className="steplist">
                <li>
                  <span className="stepnum">1</span>
                  <h3>Entries are recorded</h3>
                  <p>Every ticket is written to the chain as it is bought. A free entry is written the same way and carries the same weight.</p>
                </li>
                <li>
                  <span className="stepnum">2</span>
                  <h3>The list is sealed</h3>
                  <p>At the closing time the entrant list is fixed. Nothing can be added afterwards, and the sealing transaction is timestamped.</p>
                </li>
                <li>
                  <span className="stepnum">3</span>
                  <h3>A number is drawn</h3>
                  <p>The winning number comes from the network&rsquo;s own randomness. It does not exist until the draw runs, so nobody can know it beforehand.</p>
                </li>
              </ol>
            </section>

            {awaitingSeal.length > 0 && (
              <section className="band">
                <div className="bandhead">
                  <h2>Sales closed, awaiting the seal</h2>
                  <p>
                    {awaitingSeal.length === 1 ? 'One competition has' : `${awaitingSeal.length} competitions have`}{' '}
                    stopped taking entries. Sealing the list is a separate transaction and anyone
                    may send it — it does not wait for the organiser.
                  </p>
                </div>
                <ul className="cgrid">
                  {awaitingSeal.map((r, i) => <LiveCard key={r.id} r={r} now={now} D={D} S={S} phase="awaiting-seal" i={i} />)}
                </ul>
              </section>
            )}

            {sealed.length > 0 && (
              <section className="band">
                <div className="bandhead">
                  <h2>Sealed, waiting to draw</h2>
                  <p>
                    The entrant list is final and on chain. {sealed.length === 1 ? 'This draw runs' : 'These draws run'}{' '}
                    at the time the competition was created with — not before, and not at anyone&rsquo;s
                    discretion.
                  </p>
                </div>
                <ul className="cgrid">
                  {sealed.map((r, i) => <LiveCard key={r.id} r={r} now={now} D={D} S={S} phase="sealed" i={i} />)}
                </ul>
              </section>
            )}

            {other.length > 0 && (
              <section className="band">
                <div className="bandhead">
                  <h2>Other competitions</h2>
                  <p>
                    {other.length === 1 ? 'One competition is' : `${other.length} competitions are`} in a
                    state this page does not have a heading for. Listed anyway — open one to read its
                    state straight from the contract.
                  </p>
                </div>
                <ul className="cgrid">
                  {other.map((r, i) => <LiveCard key={r.id} r={r} now={now} D={D} S={S} i={i} />)}
                </ul>
              </section>
            )}

          </>
        )}

        {/* The organiser is who pays for this, and the site offered them one nav item and an empty
            state. The argument for them already existed further down as "the guarantee" — a list of
            what the contract refuses to do — but stated as a property of the software rather than
            as something worth buying. This puts the offer above it, and leaves the guarantee where
            it is to act as the proof.

            No regulatory claim is made here. It says what the mechanism does; their counsel can
            draw the conclusion. */}
        {/* The organiser is who pays for this, and the site offered them one nav item and an
            empty state. Stated full width and above the results, because it is the argument, and
            the draws below it are the evidence for that argument — in that order.

            No regulatory claim is made here. It says what the mechanism does; their counsel can
            draw the conclusion. */}
        <section className="panel orgpitch">
          <div className="orgpitch-copy">
            <p className="label">For competition organisers</p>
            <h2>Your competition. Your licence. Sui Mainnet Draw.</h2>
            <p>
              You already run the competition and own the customer. The part that costs you
              arguments — proving the draw was fair — is the part we replace. Entries are sealed
              the moment sales close, the winning number comes from Sui itself, and the result is
              re-derivable by anyone afterwards from a digest you can print in your own terms.
            </p>
          </div>
          <div className="herocta orgcta">
            <a className="go" href="/organiser">Start a competition</a>
            <a className="go ghost" href="/rules">Read the draw rules</a>
          </div>
        </section>

        {done.length > 0 && (
          <section className="band">
            <div className="bandhead">
              <h2>Results</h2>
              <p>
                Every completed draw, with the number that won it. Each links to its entrant list,
                sealed before the draw ran.
              </p>
            </div>
            {/* A rail rather than a grid: results accumulate for the life of the protocol, so a
                grid pushes everything below it further down the page every month. Focusable, so it
                scrolls by keyboard — a scroll region only a trackpad can move is invisible to half
                its readers. */}
            <div className="crail" role="region" aria-label="Completed draws" tabIndex={0}>
              <ul className="crail-track">
                {done.map((r, i) => <ResultCard key={r.id} r={r} D={D} S={S} i={i} />)}
              </ul>
            </div>
          </section>
        )}

        <section className="panel guarantee">
          <p className="label">The ProjectX guarantee</p>
          <h2>The draw cannot be influenced, repeated, or quietly edited.</h2>
          <ol className="guarantees">
            <li><b>Retrying is impossible.</b> Sui rejects any transaction that places another command after one using randomness, so a &ldquo;draw, and cancel it if I lose&rdquo; attempt never executes.</li>
            <li><b>The draw happens once.</b> A second attempt is rejected by the contract.</li>
            <li><b>A free entry weighs exactly what a paid ticket weighs.</b> Enforced by the contract, not promised by the promoter.</li>
            <li><b>Below its minimum, every entrant is refunded in full.</b> The contract holds the money until then, and the organiser cannot take it early.</li>
            <li><b>The draw does not need the organiser.</b> After the draw time, anyone can trigger it — absence delays a result, it cannot withhold one.</li>
          </ol>
        </section>

        <StackStrip />
        <SiteFooter />
      </main>
    </>
  );
}
