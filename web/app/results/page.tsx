// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { v3Fonts } from '../v3/fonts';
import { V3Crumbs, V3Footer, V3Nav } from '../v3/Chrome';
import s3 from '../v3.module.css';
import {
  delistedRaffleIds,
  readAllRaffles,
  readPlatform,
  type RaffleSummary,
} from '../chain/client';
import { readSettlements, type Settlement } from '../chain/settlements';
import { serverSuiClient } from '../chain/server';
import { ORIGINAL_PACKAGE_ID, DEPLOYMENT, STATE } from '../chain/deployments';

/**
 * Every draw this platform has run, in one list.
 *
 * The home page already shows completed draws, in a rail, beside the open ones — a shop window,
 * where a result is inventory. This is the other thing: the whole record, in one place,
 * addressable and countable, for a reader who wants to know not what is on sale but what this
 * platform has actually done.
 *
 * # The count is small and the page says so
 *
 * A sceptic will count the rows. If the page pads, hedges or hides the total, that is the moment
 * it loses them — and there is nothing to pad with, because every row here is a competition the
 * contract settled and no row can be manufactured.
 *
 * So the number is stated plainly, from the platform object's own counter, above the list rather
 * than beneath it. The honest position happens to be the strong one: publishing every draw is a
 * claim a platform publishing none cannot make at any size, and a short list is one that can be
 * checked end to end in an afternoon.
 *
 * # Every figure here is read, and an absence is visible
 *
 * The outcome of a competition comes from its object; the time it settled comes from the
 * transaction that settled it. Where a settling transaction was not read, the cell says so instead
 * of borrowing a number from the row next to it. Where the chain could not be reached at all, the
 * page renders a failure that looks nothing like an empty catalogue — a reader must never be
 * unable to tell "no draws yet" from "we could not ask".
 *
 * # Caching
 *
 * Sixty seconds, written as a literal because Next needs it as one, and handed to the chain reads
 * so the data cache entry is exactly as old as the render it feeds.
 *
 * A settled competition is immutable: its winning number and its digests will read the same in a
 * year. The window is not for the rows that exist, it is for the row that appears the moment a
 * competition draws, and a minute is short enough that this page is never the last place to know.
 */
export const revalidate = 60;

interface Ok {
  readonly ok: true;
  /** Settled competitions ProjectX still lists, newest settlement first. */
  readonly completed: readonly RaffleSummary[];
  /** Settled competitions withdrawn from ProjectX's listings. Counted, not listed. */
  readonly withheld: number;
  /** `raffles_created` from the platform object. `null` when that one read failed. */
  readonly created: number | null;
  /** False when the competition list hit its page cap, so no total may be derived from it. */
  readonly listComplete: boolean;
  /** `null` when the settlement read failed outright — which is not the same as no settlements. */
  readonly settlements: ReadonlyMap<string, Settlement> | null;
  readonly settlementsComplete: boolean;
}

type Loaded = Ok | { readonly ok: false; readonly detail: string };

/**
 * Read once per request.
 *
 * `generateMetadata` and the page body need the same figures and Next calls them separately, so
 * without this a shared link would cost two full reads of the chain and — worse — the search
 * result could quote a different count from the page it points at.
 */
const load = cache(async (): Promise<Loaded> => {
  const client = serverSuiClient(revalidate);
  try {
    const [list, hidden, platform, settled] = await Promise.all([
      readAllRaffles(client, DEPLOYMENT),
      // Fails open by design: an unreachable node hides nothing.
      delistedRaffleIds(client, DEPLOYMENT),
      // A failed counter leaves the page without a total rather than with a stale one.
      readPlatform(client, DEPLOYMENT.platformId).catch(() => null),
      // A failed settlement read leaves every "settled at" cell empty and labelled, never guessed.
      readSettlements(client).catch(() => null),
    ]);

    const completed: RaffleSummary[] = [];
    let withheld = 0;
    for (const r of list.raffles) {
      if (r.state !== STATE.DRAWN && r.state !== STATE.REFUNDING) continue;
      // Withdrawn from ProjectX's listings by an on-chain decision. Counted in the note beneath
      // the table rather than dropped silently: delisting governs promotion, and a total that
      // quietly disagrees with the platform's own counter is the concealment this page is against.
      if (hidden.has(r.id)) {
        withheld += 1;
        continue;
      }
      completed.push(r);
    }

    // Newest settlement first. A competition whose settling transaction was not read sorts to the
    // end rather than to the top, which is where a zero would have put it.
    const when = (r: RaffleSummary) => {
      const s = settled?.byRaffle.get(r.id);
      return s?.drawnAtMs ?? s?.sealedAtMs ?? 0;
    };
    completed.sort((a, b) => when(b) - when(a));

    return {
      ok: true,
      completed,
      withheld,
      created: platform ? platform.rafflesCreated : null,
      listComplete: list.complete,
      settlements: settled ? settled.byRaffle : null,
      settlementsComplete: settled ? settled.complete : false,
    };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
});

/**
 * Timestamps in UTC, and labelled as such — the same rule and the same reason as the verification
 * page. Formatted on the server, the zone would otherwise be whichever region the function happens
 * to run in, so a time would silently mean something other than what it says.
 */
const stamp = (ms: number | null | undefined) =>
  ms
    ? `${new Date(ms).toLocaleString('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'UTC',
      })} UTC`
    : null;

const OBJ = (id: string) => `https://suiscan.xyz/mainnet/object/${id}`;

export async function generateMetadata(): Promise<Metadata> {
  const result = await load();

  if (!result.ok) {
    const description =
      'The chain did not answer, so this page could not list the draws. The record is on Sui mainnet either way — this says nothing about how many draws there have been.';
    return {
      title: 'Every draw this platform has run',
      description,
      // A search engine must not keep a copy of a page describing an outage.
      robots: { index: false, follow: true },
      openGraph: {
        siteName: 'ProtocolX',
        locale: 'en_US',
        title: 'Every draw this platform has run — ProtocolX',
        description,
      },
      twitter: {
        card: 'summary_large_image',
        title: 'Every draw this platform has run — ProtocolX',
        description,
      },
    };
  }

  const n = result.completed.length + result.withheld;
  const created =
    result.created !== null ? ` ${result.created} competitions have been created in total.` : '';
  const title = 'Every draw this platform has run';
  const description =
    n === 0
      ? `No competition has settled yet, so this page lists none — and it says so rather than showing an example of what one would look like.${created} When the first one draws, the transaction that sealed its entrant list and the transaction that produced its winning number both appear here.`
      : `${n === 1 ? 'One draw' : `${n} draws`}, every one this platform has run, drawn and refunded alike.${result.completed.length > 0 ? ' Each links to the transaction that sealed its entrant list and the transaction that drew its winner on Sui mainnet.' : ''}${created}`;

  return {
    title,
    description,
    openGraph: { siteName: 'ProtocolX', locale: 'en_US', type: 'website', title, description },
    twitter: { card: 'summary_large_image', title, description },
  };
}

/**
 * The winning number, from the draw transaction if it was read and from the competition object
 * otherwise. Both are the same fact recorded twice by the same contract; neither is a substitute
 * for a figure that was never read, which is why this returns null rather than a dash.
 */
function winningNumber(r: RaffleSummary, s: Settlement | undefined): string | null {
  if (s?.winningTicket != null) return s.winningTicket.toLocaleString();
  if (r.winningTicket !== null && Number.isFinite(r.winningTicket)) {
    return r.winningTicket.toLocaleString();
  }
  return null;
}

/** One settled competition. Drawn and refunded are different outcomes, not different pages. */
function ResultRow({ r, s }: { r: RaffleSummary; s: Settlement | undefined }) {
  const refunded = r.state === STATE.REFUNDING;
  const settledAt = stamp(s?.drawnAtMs ?? s?.sealedAtMs);
  const number = winningNumber(r, s);

  return (
    <div className={s3.resultsRow}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className={s3.dotGreen} />
        <span>
          <Link className={`${s3.clamp2} ${s3.wrapAny}`} href={`/verify/${r.id}`} title={r.title} style={{ display: '-webkit-box' }}>{r.title}</Link>
          <br />
          <small style={{ color: 'var(--v3-soft)' }}>{r.organiserLegalName}</small>
        </span>
      </span>
      <span className={s3.mono} style={{ color: 'var(--v3-soft)', fontSize: 13 }}>
        <span className={s3.cellLabel}>SETTLED</span>
        {settledAt ?? 'settling tx not read this time'}
      </span>
      <span className={s3.mono}>
        <span className={s3.cellLabel}>ENTRIES</span>
        {refunded
          ? r.sold.toLocaleString()
          : s?.ticketsInDraw != null
            ? s.ticketsInDraw.toLocaleString()
            : r.sold.toLocaleString()}
      </span>
      <span className={s3.mono} style={{ color: refunded ? 'var(--v3-soft)' : 'var(--v3-gold)', fontSize: 13 }}>
        <span className={s3.cellLabel}>OUTCOME</span>
        {/* The ENTRIES cell beside this one already prints `sold`, which counts free entries
            too. The minimum is judged on PAID tickets (raffle_v1.move:544), so this cell names
            the minimum rather than comparing it against a number that includes free entries. */}
        {refunded
          ? (r.sold < r.minTickets
              ? `refunded · below the minimum of ${r.minTickets.toLocaleString()} paid tickets`
              : 'refunded · the draw did not run')
          : r.winner
            ? `${r.winner.slice(0, 8)}…${r.winner.slice(-4)}`
            : number !== null
              ? `ticket #${number}`
              : '—'}
      </span>
      <span style={{ fontSize: 13 }}>
        <span className={s3.cellLabel}>PRIZE</span>
        <span className={`${s3.mono} ${s3.clamp2} ${s3.wrapAny}`} style={{ display: '-webkit-box' }} title={refunded ? undefined : r.prize}>{refunded ? 'refunds · in full' : r.prize}</span>
      </span>
      <span style={{ textAlign: 'right' }}>
        <Link className={s3.mono} style={{ fontSize: 13 }} href={`/verify/${r.id}`}>check it yourself →</Link>
      </span>
    </div>
  );
}

export default async function ResultsPage() {
  const result = await load();

  if (!result.ok) {
    return (
      <div className={`${s3.page} ${v3Fonts}`}>
        <V3Nav active="results" />
        <V3Crumbs here="results" />
      <main id="main">
        <section className={s3.wrap} style={{ padding: '48px 32px 36px' }}>
          <p className={s3.kicker}>Results</p>
          <h1 className={s3.h1} style={{ fontSize: 'clamp(34px, 4.5vw, 54px)' }}>Every settled draw leaves <em className={s3.em}>a public record.</em></h1>
        </section>
        <section className={s3.wrap} style={{ paddingBottom: 88 }}>
          <div className={s3.panel} style={{ padding: '40px 44px' }}>
            <strong>Could not reach the network</strong>
            <details style={{ margin: '8px 0 12px', fontSize: 12, color: 'var(--v3-soft)' }}>
              <summary style={{ cursor: 'pointer' }}>technical detail</summary>
              <span className={s3.mono} style={{ fontSize: 11, overflowWrap: 'anywhere' }}>{result.detail}</span>
            </details>
            <p className={s3.body} style={{ margin: 0, color: 'var(--v3-soft)' }}>
              This page is empty because the chain did not answer, and that is not the same as
              there being no draws. Every result it lists is a public object on Sui mainnet and is
              still there. Try again in a moment, or read the records without this site:{' '}
              <a href={OBJ(ORIGINAL_PACKAGE_ID)} target="_blank" rel="noreferrer">the contract</a>
              {' · '}
              <a href={OBJ(DEPLOYMENT.platformId)} target="_blank" rel="noreferrer">the platform object</a>.
            </p>
          </div>
        </section>
        </main>
      <V3Footer lastSettlement={null} />
      </div>
    );
  }

  const { completed, withheld, created, listComplete, settlements, settlementsComplete } = result;
  const drawn = completed.filter((r) => r.state === STATE.DRAWN).length;
  const refunded = completed.filter((r) => r.state === STATE.REFUNDING).length;
  const finished = completed.length + withheld;
  const latest = completed.find((r) => r.state === STATE.DRAWN) ?? null;
  const latestS = latest ? settlements?.get(latest.id) : undefined;

  /** Created but not yet settled — only derived when both halves are known and the list is whole
   *  (a subtraction against a capped list is a number nobody can stand behind). */
  const running =
    created !== null && listComplete && created >= finished ? created - finished : null;

  return (
    <div className={`${s3.page} ${v3Fonts}`} style={{ display: 'flex', flexDirection: 'column' }}>
      <V3Nav active="results" />
      <V3Crumbs here="results" />
      <main id="main">

      <section className={s3.wrap} style={{ padding: '48px 32px 36px', width: '100%' }}>
        <p className={s3.kicker}>Results</p>
        <h1 className={s3.h1} style={{ fontSize: 'clamp(34px, 4.5vw, 54px)', marginBottom: 16 }}>
          Every settled draw leaves <em className={s3.em}>a public record.</em>
        </h1>
        <p className={s3.body} style={{ margin: '0 auto', maxWidth: '62ch' }}>
          {finished === 0
            ? 'None yet. This page shows real draws only — never examples. The first one appears here the moment it settles.'
            : `The sealed list, the number, the winner, the payout — read from Sui mainnet, not from our records. ${finished === 1 ? 'One competition has' : `${finished} competitions have`} settled on this contract: draws and refunds alike, nothing selected, nothing flattering.`}
        </p>
      </section>

      <section className={s3.wrap} style={{ padding: '0 32px 20px', width: '100%', display: 'flex', gap: 28, flexWrap: 'wrap', fontSize: 13, color: 'var(--v3-soft)' }}>
        <span><b className={s3.mono} style={{ color: 'var(--v3-ink)', fontSize: 16 }}>{created !== null ? created.toLocaleString() : '—'}</b> created{created === null && ' · counter not read this time — a failed read, not a zero'}</span>
        <span><b className={s3.mono} style={{ color: 'var(--v3-mint)', fontSize: 16 }}>{drawn.toLocaleString()}</b> drawn</span>
        <span><b className={s3.mono} style={{ color: 'var(--v3-green)', fontSize: 16 }}>{refunded.toLocaleString()}</b> refunded in full</span>
        {withheld > 0 && <span><b className={s3.mono} style={{ color: 'var(--v3-gold)', fontSize: 16 }}>{withheld.toLocaleString()}</b> settled but withdrawn from listings — records untouched on chain</span>}
        {running !== null && <span><b className={s3.mono} style={{ color: 'var(--v3-ink)', fontSize: 16 }}>{running.toLocaleString()}</b> yet to settle</span>}
      </section>

      <section className={s3.wrap} style={{ padding: '0 32px 56px', width: '100%' }}>
        {settlements === null && completed.length > 0 && (
          <p className={s3.body} style={{ color: 'var(--v3-gold)', fontSize: 14, margin: '0 0 12px' }}>
            The competitions below were read from chain, but the transactions that settled them
            were not — so times and draw denominators are missing rather than wrong.
          </p>
        )}
        {completed.length === 0 ? (
          <div className={s3.panel} style={{ padding: '40px 44px' }}>
            <h2 className={s3.h2} style={{ fontSize: 28, marginBottom: 14 }}>
              {withheld === 0 ? 'No draw has completed yet.' : 'Nothing is listed here right now.'}
            </h2>
            {withheld === 0 ? (
              <p className={s3.body} style={{ margin: 0, color: 'var(--v3-soft)' }}>
                There is nothing to list, so nothing is listed. When the first competition closes,
                two transactions appear here: the one that seals the entrant list, and the one that
                takes a number from Sui&rsquo;s own randomness and writes the winner — separate
                transactions with separate timestamps, and the second cannot precede the first.
              </p>
            ) : (
              <p className={s3.body} style={{ margin: 0, color: 'var(--v3-soft)' }}>
                {withheld === 1
                  ? 'The one competition that has settled has'
                  : `All ${withheld} competitions that have settled have`}{' '}
                been withdrawn from ProtocolX&rsquo;s listings. Withdrawal governs what this site
                promotes and changes nothing on chain — the entrant lists and the winning numbers
                are untouched, and still reachable by direct link.
              </p>
            )}
          </div>
        ) : (
          <div className={s3.resultsBox}>
            <div className={s3.resultsHead}>
              <span>COMPETITION</span><span>SETTLED</span><span>ENTRIES</span><span>WINNER</span><span>PAYOUT</span><span style={{ textAlign: 'right' }}>RECEIPT</span>
            </div>
            {completed.map((r) => (
              <ResultRow key={r.id} r={r} s={settlements?.get(r.id)} />
            ))}
            <div className={s3.resultsNote}>
              <span className={s3.dotGold} />Next settlement will appear here the moment it lands on chain.
            </div>
          </div>
        )}
        <p style={{ fontSize: 12.5, color: 'var(--v3-soft)', marginTop: 12, lineHeight: 1.6 }}>
          Times are UTC, taken from the transaction that settled each competition.
          {!listComplete &&
            ' The competition list reached its page limit, so older competitions may be missing from it — a limit of this page, not of the chain.'}
          {settlements !== null && !settlementsComplete &&
            ' The settlement read reached its page limit, so some times may be absent above.'}
          {withheld > 0 &&
            ` ${withheld === 1 ? 'One settled competition is' : `${withheld} settled competitions are`} not listed: withdrawn from ProtocolX's listings, records untouched on chain and reachable by direct link.`}
        </p>
      </section>

      <section className={`${s3.wrap} ${s3.grid2}`} style={{ padding: '0 32px 80px', width: '100%', flex: 1 }}>
        <div>
          <h2 className={s3.h2} style={{ fontSize: 36, marginBottom: 18 }}>
            Re-derive it yourself — <em className={s3.em}>tonight or in ten years.</em>
          </h2>
          <div style={{ display: 'grid', gap: 18 }}>
            <div className={s3.item} style={{ fontSize: 14.5 }}><span className={s3.itemNum}>01</span><span><strong>Open the receipt.</strong> Two transactions with two timestamps: the seal, then the draw — in that order, always.</span></div>
            <div className={s3.item} style={{ fontSize: 14.5 }}><span className={s3.itemNum}>02</span><span><strong>Check the sealed list.</strong> Every entry, paid and free, fixed at close — nothing added after, by construction.</span></div>
            <div className={s3.item} style={{ fontSize: 14.5 }}><span className={`${s3.itemNum} ${s3.gold}`}>03</span><span><strong>Re-run the derivation.</strong> Sui&rsquo;s random number against the sealed list lands on the same ticket, every time, for anyone.</span></div>
          </div>
          <div style={{ marginTop: 24 }}><Link href="/rules" style={{ fontSize: 15 }}>Read the full mechanism →</Link></div>
          <p className={s3.body} style={{ color: 'var(--v3-soft)', fontSize: 13.5, marginTop: 24 }}>
            Nothing on this page depends on ProtocolX being honest: every figure is read from public
            objects and events on Sui mainnet at render. If this site disappeared tomorrow, none of
            that would. <a href={OBJ(ORIGINAL_PACKAGE_ID)} target="_blank" rel="noreferrer">The contract</a>
            {' · '}<a href={OBJ(DEPLOYMENT.platformId)} target="_blank" rel="noreferrer">the platform object</a>.
          </p>
        </div>
        {latest && (
          <div className={s3.panel} style={{ padding: '32px 36px' }}>
            <div className={s3.receiptCard} style={{ padding: 24, fontSize: 12.5, lineHeight: 2 }}>
              <div className={s3.sealBar} style={{ top: -7, width: '28%' }} />
              <div className={s3.mono} style={{ color: 'var(--v3-mint)', letterSpacing: '0.16em', fontSize: 11, marginBottom: 10 }}>
                RECEIPT · {latest.id.slice(0, 6)}…{latest.id.slice(-4)}
              </div>
              <div className={s3.mono} style={{ color: 'var(--v3-soft)' }}>
                <div>seal_tx&nbsp;· {stamp(latestS?.sealedAtMs) ?? 'not read this time'} · <span className={s3.gold}>list fixed{latestS?.ticketsInDraw != null ? ` · n=${latestS.ticketsInDraw.toLocaleString()}` : ''}</span></div>
                <div>draw_tx&nbsp;· {stamp(latestS?.drawnAtMs) ?? 'not read this time'} · random → <span className={s3.ink}>{winningNumber(latest, latestS) ?? '—'}</span></div>
                {latest.winner && <div>winner&nbsp;&nbsp;· <span className={s3.gold}>{latest.winner.slice(0, 8)}…{latest.winner.slice(-4)}</span></div>}
                <div>payout&nbsp;&nbsp;· {latest.prize} · <span className={s3.green}>settled ✓</span></div>
                <div style={{ borderTop: '1px dashed var(--v3-soft-line)', marginTop: 8, paddingTop: 8, color: 'var(--v3-mint)' }}>derivation reproducible · forever</div>
              </div>
              <div className={s3.sealBar} style={{ bottom: -7, width: '28%' }} />
            </div>
            <div className={s3.receiptCaption}>READ FROM SUI MAINNET · NOT OUR RECORDS</div>
          </div>
        )}
      </section>

      </main>
      <V3Footer lastSettlement={latest?.title ?? null} />
    </div>
  );
}
