// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { useEffect, useState } from 'react';
import { SegmentReadout } from './SegmentDigits';
import { type RaffleSummary } from '../chain/client';
import { STATE } from '../chain/deployments';
import { formatMinor, soldPercent } from '../domain/raffle';

/**
 * The competition cards, and the one second clock behind them.
 *
 * These moved out of `app/page.tsx` unchanged when that page became a Server Component. The cards
 * themselves are not interactive — they are a link, some figures and a countdown — but the
 * countdown has to tick, and a tick is state. So the markup is rendered on the server into the
 * HTML, exactly as it was rendered in the browser before, and the same components then hydrate and
 * take over the clock.
 *
 * **Every figure on these cards is a prop read from chain by the page that renders them.** Nothing
 * here reads, derives or defaults a number; a card with no data is a card that is not rendered,
 * because the page has nothing to pass it.
 *
 * `renderedAtMs` is the server's clock at the moment the HTML was produced, and it is a prop rather
 * than a `Date.now()` for one reason: the first client render must be byte-identical to the server
 * render or React discards the tree it was handed and rebuilds it. Seeding from the prop and moving
 * to the browser's own clock in an effect is the only ordering with no mismatch in it. It also
 * means a page served from the ISR cache shows a countdown as old as that cache — up to the page's
 * revalidation window — for the one frame before hydration corrects it.
 */

/** Spoken forms for the countdown units, so the readout is legible to a screen reader. */
const UNIT_WORD: Record<string, string> = { d: 'days', h: 'hours', m: 'minutes', s: 'seconds' };

/**
 * The entrance stagger, as an inline custom property the stylesheet multiplies by 60ms.
 *
 * Capped, because an uncapped stagger is a bug waiting for inventory: the fortieth competition
 * would sit invisible for two and a half seconds while the page looked finished, and a reader
 * scrolling straight down would meet blank space. Six steps is enough to read as a sequence and
 * short enough that the last card is never the reason the page feels slow.
 */
const STAGGER_CAP = 6;
const step = (i: number) => ({ '--i': Math.min(i, STAGGER_CAP) }) as React.CSSProperties;

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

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
              {r.sold < r.minTickets ? (
                <>
                  This competition is refunding: it closed below its minimum of{' '}
                  {r.minTickets.toLocaleString()} paid tickets. Every entrant who paid can claim
                  in full.
                </>
              ) : (
                <>
                  This competition is refunding — the draw did not run. Every entrant can claim
                  in full.
                </>
              )}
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

/**
 * One band of unfinished competitions, with the clock that advances all of them.
 *
 * One interval per band rather than one per card: a page with three bands runs three timers instead
 * of one per competition, and every card in a band advances on the same tick, so two clocks on the
 * same screen can never show different seconds.
 */
export function LiveGrid({
  raffles, decimals, symbol, renderedAtMs, phase = 'open',
}: {
  raffles: readonly RaffleSummary[];
  decimals: number;
  symbol: string;
  /** The server's clock when this HTML was produced. See the note at the top of this file. */
  renderedAtMs: number;
  phase?: 'open' | 'awaiting-seal' | 'sealed';
}) {
  const [now, setNow] = useState(renderedAtMs);

  useEffect(() => {
    // Immediately, then every second. Without the first call the countdown would keep the server's
    // time — which may be as old as the cached page — for a whole second after hydration.
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <ul className="cgrid">
      {raffles.map((r, i) => (
        <LiveCard key={r.id} r={r} now={now} D={decimals} S={symbol} phase={phase} i={i} />
      ))}
    </ul>
  );
}

/**
 * Completed draws.
 *
 * A rail rather than a grid: results accumulate for the life of the protocol, so a grid pushes
 * everything below it further down the page every month. Focusable, so it scrolls by keyboard — a
 * scroll region only a trackpad can move is invisible to half its readers.
 *
 * No clock: a result does not change. It is here rather than in the page because it shares `step()`
 * and the card markup with the live cards, and one copy of a card is the only way two cards stay
 * the same card.
 */
export function ResultRail({
  raffles, decimals, symbol,
}: {
  raffles: readonly RaffleSummary[];
  decimals: number;
  symbol: string;
}) {
  return (
    <div className="crail" role="region" aria-label="Completed draws" tabIndex={0}>
      <ul className="crail-track">
        {raffles.map((r, i) => (
          <ResultCard key={r.id} r={r} D={decimals} S={symbol} i={i} />
        ))}
      </ul>
    </div>
  );
}
