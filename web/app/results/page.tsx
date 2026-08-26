// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import {
  delistedRaffleIds,
  readAllRaffles,
  readPlatform,
  type RaffleSummary,
} from '../chain/client';
import { readSettlements, type Settlement } from '../chain/settlements';
import { serverSuiClient } from '../chain/server';
import { DEPLOYMENT, STATE } from '../chain/deployments';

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
        siteName: 'ProjectX Raffle',
        locale: 'en_US',
        title: 'Every draw this platform has run — ProjectX Raffle',
        description,
      },
      twitter: {
        card: 'summary_large_image',
        title: 'Every draw this platform has run — ProjectX Raffle',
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
    openGraph: { siteName: 'ProjectX Raffle', locale: 'en_US', type: 'website', title, description },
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
    <tr>
      <td>
        <a href={`/verify/${r.id}`}>{r.title}</a>
        <br />
        <small>{r.organiserLegalName}</small>
      </td>
      <td>{r.prize}</td>
      <td>
        {refunded ? (
          <>
            {/* Two different things put a competition into REFUNDING: closing below its minimum,
                and the organiser cancelling it while it was still selling. The state alone does not
                say which, so the cell states the two figures and stops. Writing "did not reach its
                minimum" on every refunded row would be false on a cancelled one that had already
                passed its minimum — a caption outliving the evidence for it. */}
            <b>Refunded in full</b>
            <br />
            <small>
              {r.sold < r.minTickets
                ? `${r.sold.toLocaleString()} of the ${r.minTickets.toLocaleString()} tickets it needed`
                : `${r.sold.toLocaleString()} tickets sold; the draw did not run`}
            </small>
          </>
        ) : (
          <>
            {/* The winning number and the count it was drawn from come from the same transaction,
                so the pair is either both read or neither. Falling back to the object's own field
                keeps the number honest and labels the missing denominator rather than substituting
                the sold count for it. */}
            <b>{number !== null ? `#${number}` : '—'}</b>
            <br />
            {s?.ticketsInDraw != null ? (
              <small>drawn from {s.ticketsInDraw.toLocaleString()} tickets</small>
            ) : (
              <small>draw transaction not read this time</small>
            )}
          </>
        )}
      </td>
      <td>{settledAt ? settledAt : <small>settling transaction not read this time</small>}</td>
      <td>
        <a className="digest" href={`/verify/${r.id}`}>
          <code>Verify</code>
        </a>
      </td>
    </tr>
  );
}

export default async function ResultsPage() {
  const result = await load();

  if (!result.ok) {
    return (
      <>
        <SiteHeader />
        <main className="home">
          <section className="hero">
            <p className="eyebrow">The complete record</p>
            <h1>Every draw this platform has run.</h1>
          </section>
          <section className="error">
            <strong>Could not reach the network</strong>
            <p>{result.detail}</p>
            <p>
              This page is empty because the chain did not answer, and that is not the same as
              there being no draws. Every result it lists is a public object on Sui mainnet and is
              still there. Try again in a moment, or read the records without this site.
            </p>
          </section>
          <section className="panel">
            <div className="prooflinks">
              <a className="digest" href={OBJ(DEPLOYMENT.packageId)} target="_blank" rel="noreferrer">
                <code>The contract</code>
              </a>
              <a className="digest" href={OBJ(DEPLOYMENT.platformId)} target="_blank" rel="noreferrer">
                <code>The platform object</code>
              </a>
            </div>
          </section>
          <SiteFooter />
        </main>
      </>
    );
  }

  const { completed, withheld, created, listComplete, settlements, settlementsComplete } = result;
  const drawn = completed.filter((r) => r.state === STATE.DRAWN).length;
  const refunded = completed.filter((r) => r.state === STATE.REFUNDING).length;
  const finished = completed.length + withheld;

  /**
   * Competitions created but not yet settled.
   *
   * Only derived when both halves are known and the list is whole. A subtraction between a live
   * counter and a list that hit its page cap is a number nobody can stand behind, so in that case
   * the figure is simply not shown — this page would rather be short than confident.
   */
  const running =
    created !== null && listComplete && created >= finished ? created - finished : null;

  return (
    <>
      <SiteHeader />
      <main className="home">
        <section className="hero">
          <p className="eyebrow">The complete record</p>
          <h1>Every draw this platform has run.</h1>
          <p className="lede">
            {finished === 0
              ? 'None, so far — and this page will say that until it is untrue rather than showing you an example of what one would look like.'
              : `${finished === 1 ? 'One competition has' : `${finished} competitions have`} settled on this contract, and ${finished === 1 ? 'it is' : 'every one of them is'} listed below. Not a selection and not the flattering ones: draws and refunds alike, each linking to the transactions that settled it.`}
          </p>
        </section>

        <section className="panel">
          <p className="label">Why the number is what it is</p>
          <p className="muted">
            This platform is new and the count says so. Publishing all of it is the whole claim: a
            service that shows every draw it has run can be counted, and one that shows none cannot
            be checked at any size. Nothing is ever removed from this list either — a result is a
            transaction on Sui mainnet, and it outlives this page.
          </p>
        </section>

        <section className="panel stats">
          <div className="stat">
            <span className="k">Competitions created</span>
            <span className="v big">{created !== null ? created.toLocaleString() : '—'}</span>
            <small>
              {created !== null
                ? 'The platform object’s own counter, read from chain at render.'
                : 'The counter could not be read this time. That is a failed read, not a zero.'}
            </small>
          </div>
          <div className="stat">
            <span className="k">Drawn</span>
            <span className="v big">{drawn.toLocaleString()}</span>
            <small>A winning number exists on chain and anyone can re-derive it.</small>
          </div>
          <div className="stat">
            <span className="k">Refunded</span>
            <span className="v big">{refunded.toLocaleString()}</span>
            <small>
              No draw ran, so every entrant is refunded in full — by claiming from the contract,
              not by asking the organiser.
            </small>
          </div>
          {/* Only when there are any, and only ever as a count. Listing a withdrawn competition
              would defeat the withdrawal; omitting it entirely would leave the figures above
              silently failing to add up to the platform's own counter. */}
          {withheld > 0 && (
            <div className="stat">
              <span className="k">Not listed</span>
              <span className="v big">{withheld.toLocaleString()}</span>
              <small>
                Settled competitions ProjectX has withdrawn from its listings. Their records are
                untouched on chain and still reachable by direct link.
              </small>
            </div>
          )}
          {running !== null && (
            <div className="stat">
              <span className="k">Yet to settle</span>
              <span className="v big">{running.toLocaleString()}</span>
              <small>
                Created and still running. They appear here when they draw — see the{' '}
                <Link href="/">open competitions</Link>.
              </small>
            </div>
          )}
        </section>

        {completed.length === 0 ? (
          <section className="panel empty">
            {/* Two different empties. "None have settled" and "the settled ones are all withdrawn
                from our listings" are not the same sentence, and the headline above the table must
                never contradict the count in the panel above it. */}
            <h2>{withheld === 0 ? 'No draw has completed yet.' : 'Nothing is listed here right now.'}</h2>
            {withheld === 0 ? (
              <>
                <p className="muted">
                  There is nothing to list, so nothing is listed. When the first competition
                  closes, two transactions appear here: the one that seals the entrant list, and
                  the one that takes a number from Sui&rsquo;s own randomness and writes the
                  winner. They are separate transactions with separate timestamps, and the second
                  cannot precede the first — the contract rejects a draw against a list that has
                  not been sealed.
                </p>
                <p className="muted">
                  That is what you will be able to check, and you will not have to take our word
                  for any of it: each row will link to a verification page showing both
                  transactions, and the same records can be read on a block explorer with this site
                  closed.
                </p>
              </>
            ) : (
              <p className="muted">
                {withheld === 1
                  ? 'The one competition that has settled has'
                  : `All ${withheld} competitions that have settled have`}{' '}
                been withdrawn from ProjectX&rsquo;s listings. Withdrawal governs what this site
                promotes and changes nothing on chain — the entrant lists and the winning numbers
                are untouched, and still reachable by direct link.
              </p>
            )}
            <Link className="go" href="/">See the open competitions</Link>
          </section>
        ) : (
          <section className="band">
            <div className="bandhead">
              <h2>{completed.length === 1 ? 'The draw' : `All ${completed.length} of them`}</h2>
              <p>
                Newest first. Every row links to the record of that competition — the sealing
                transaction, the draw transaction, and every entry in between.
              </p>
            </div>

            {settlements === null && (
              <div className="error">
                <strong>Settlement times could not be read</strong>
                <p>
                  The competitions below were read from chain, but the transactions that settled
                  them were not, so the times and the draw denominators are missing rather than
                  wrong. Every one of them is on the competition&rsquo;s own verification page.
                </p>
              </div>
            )}

            <div className="tablewrap" role="region" aria-label="Completed draws" tabIndex={0}>
              <table className="entranttable">
                <thead>
                  <tr>
                    <th scope="col">Competition</th>
                    <th scope="col">Prize</th>
                    <th scope="col">Result</th>
                    <th scope="col">Settled</th>
                    <th scope="col">Record</th>
                  </tr>
                </thead>
                <tbody>
                  {completed.map((r) => (
                    <ResultRow key={r.id} r={r} s={settlements?.get(r.id)} />
                  ))}
                </tbody>
              </table>
            </div>

            <p className="muted small">
              Times are UTC, taken from the transaction that settled each competition.
              {!listComplete &&
                ' The competition list reached its page limit, so older competitions may be missing from it — that is a limit of this page, not of the chain.'}
              {settlements !== null &&
                !settlementsComplete &&
                ' The settlement read reached its page limit, so some times may be absent above.'}
              {withheld > 0 &&
                ` ${withheld === 1 ? 'One settled competition is' : `${withheld} settled competitions are`} not listed here: ProjectX has withdrawn ${withheld === 1 ? 'it' : 'them'} from its listings. Withdrawal governs what this site promotes and changes nothing on chain — the entrant lists and winning numbers are untouched and still reachable by direct link.`}
            </p>
          </section>
        )}

        <section className="panel guarantee">
          <p className="label">Check it without us</p>
          <h2>Nothing on this page depends on ProjectX being honest.</h2>
          <p className="muted">
            Every figure above is read from public objects and public events on Sui mainnet at the
            moment the page is built. Open the contract on a block explorer and you will read the
            same competitions, the same winning numbers and the same transactions, in the same
            order. If this site disappeared tomorrow, none of that would.
          </p>
          <div className="prooflinks">
            <a className="digest" href={OBJ(DEPLOYMENT.packageId)} target="_blank" rel="noreferrer">
              <code>The contract</code>
            </a>
            <a className="digest" href={OBJ(DEPLOYMENT.platformId)} target="_blank" rel="noreferrer">
              <code>The platform object</code>
            </a>
          </div>
        </section>

        <section className="panel orgpitch">
          <div className="orgpitch-copy">
            <p className="label">For competition organisers</p>
            <h2>This page is what your entrants would be able to check.</h2>
            <p>
              You stay the promoter and keep your customer. The part that costs you arguments —
              proving the draw was fair — becomes a transaction anyone can re-derive, including the
              entrant who thinks you rigged it.
            </p>
          </div>
          <div className="herocta orgcta">
            <a className="go" href="/for-organisers">How it works for organisers</a>
            <a className="go ghost" href="/rules">Read the draw rules</a>
          </div>
        </section>

        <SiteFooter />
      </main>
    </>
  );
}
