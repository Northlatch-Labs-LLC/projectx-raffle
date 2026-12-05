// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
import { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { V3Footer, V3Nav } from '../../v3/Chrome';
import { v3Fonts } from '../../v3/fonts';
import v3s from '../../v3.module.css';
import {
  RaffleNotFound,
  readRaffle,
  readVerification,
  stateName,
  type ChainRaffle,
  type Verification,
} from '../../chain/client';
import { serverSuiClient } from '../../chain/server';
import { ORIGINAL_PACKAGE_ID, DEPLOYMENT, presentationFor } from '../../chain/deployments';
import { fetchLivePackageDigest, comparePackageDigest } from '../../chain/package-digest';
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
 *
 * # Why this renders on the server
 *
 * It did not until 25 August 2026, and that made the argument above unshareable. Every share
 * surface — a chat unfurl, a search result, an answer engine, a forum preview — reads the HTML and
 * does not run JavaScript, so a link to the one page that answers "was it rigged" previewed as a
 * blank card and indexed as the sentence "Reading this competition from the chain…". The page that
 * exists to be sent to a sceptic could not survive being sent to one.
 *
 * The reads are the same two reads, from the same module, in the same order.
 *
 * # Caching
 *
 * Sixty seconds, written as a literal below because Next needs it as one, and handed to the chain
 * reads so both clocks are the same length.
 *
 * A drawn competition is finished: its seal, its number and its digests are immutable, and caching
 * them for a minute or a year makes no difference to what they say. The window is not for those —
 * it is for the competitions this page is asked about *before* the draw, where the timeline gains a
 * row each time somebody enters. A minute bounds how long a real entry can be missing from a page
 * whose whole subject is completeness, and it is long enough that a link doing the rounds costs one
 * read a minute rather than one per reader — this page's read is the most expensive in the app,
 * since it pages five event types to find the ones belonging to this competition.
 */

const short = (s: string, head = 10, tail = 6) =>
  s.length > head + tail + 1 ? `${s.slice(0, head)}…${s.slice(-tail)}` : s;

/**
 * Timestamps in UTC, and labelled as such.
 *
 * They used to render in the reader's own zone, because they were formatted in the reader's own
 * browser. Formatting on the server means the zone would silently become whichever one the
 * serverless region happens to run in — a timestamp that means something different from what it
 * says is the last thing this page can afford, since the *order* of two of them is its entire
 * argument. Naming the zone makes the pair comparable to anything else the reader looks up,
 * including the block explorer the digest beside it links to.
 */
const stamp = (ms: number) =>
  ms
    ? `${new Date(ms).toLocaleString('en-GB', {
        dateStyle: 'long',
        timeStyle: 'medium',
        timeZone: 'UTC',
      })} UTC`
    : '—';

/** How long after the seal the draw ran, in the largest unit that is not a rounding of nothing. */
const gapPhrase = (ms: number) =>
  ms >= 60_000 ? `${Math.round(ms / 60_000)} minutes later` : `${Math.round(ms / 1000)} seconds later`;

const TX = (d: string) => `https://suiscan.xyz/mainnet/tx/${d}`;
const OBJ = (id: string) => `https://suiscan.xyz/mainnet/object/${id}`;
const ACC = (a: string) => `https://suiscan.xyz/mainnet/account/${a}`;

export const revalidate = 60;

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
type Failure = { kind: 'missing' | 'unreachable' | 'malformed'; detail: string };
type Loaded =
  | { ok: true; raffle: ChainRaffle; proof: Verification }
  | { ok: false; failure: Failure };

/**
 * Read once per request, not twice.
 *
 * `generateMetadata` and the page body both need the same two reads, and Next calls them
 * separately. `cache` makes the second call return the first one's result, so a shared link costs
 * one read of the chain rather than two — and, more importantly, the card and the page can never
 * describe different states of the same competition.
 */
const load = cache(async (raffleId: string): Promise<Loaded> => {
  if (!/^0x[0-9a-fA-F]{64}$/.test(raffleId)) {
    return {
      ok: false,
      failure: {
        kind: 'malformed',
        detail: `${raffleId.length} characters — a Sui object id is 0x followed by 64.`,
      },
    };
  }
  const client = serverSuiClient(revalidate);
  try {
    const [raffle, proof] = await Promise.all([
      readRaffle(client, raffleId, presentationFor(raffleId)),
      readVerification(client, raffleId),
    ]);
    return { ok: true, raffle, proof };
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      failure: { kind: e instanceof RaffleNotFound ? 'missing' : 'unreachable', detail },
    };
  }
});

/**
 * What a shared link says before anyone opens it.
 *
 * Every figure in here was read from chain by `load` above. When the read fails there are no
 * figures, the card says only that the record could not be read, and the page is marked
 * `noindex` — a search engine must not keep a copy of a page that describes an outage, and an
 * address that is not a competition is not a page worth indexing at all.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const result = await load(id);

  if (!result.ok) {
    const description =
      result.failure.kind === 'unreachable'
        ? 'The chain did not answer, so nothing was verified either way. The record is on Sui mainnet regardless of whether this page could read it.'
        : result.failure.kind === 'malformed'
          ? 'That is not a full competition address. A Sui object id is 0x followed by 64 hex characters.'
          : 'The chain answered and there is no competition at this address on Sui mainnet.';
    return {
      title: 'Draw verification',
      description,
      robots: { index: false, follow: true },
      // `openGraph` replaces the layout's block rather than merging into it, so the two fields
      // that are properties of the site rather than of the page are restated. The image is the
      // exception: the `opengraph-image` file beside this one is merged in either way.
      openGraph: {
        siteName: 'ProtocolX',
        locale: 'en_US',
        title: 'Draw verification — ProtocolX',
        description,
      },
      twitter: { card: 'summary_large_image', title: 'Draw verification — ProtocolX', description },
    };
  }

  const { raffle, proof } = result;
  const sealedAt = proof.sealed?.atMs ?? 0;
  const drawnAt = proof.drawn?.atMs ?? 0;
  const orderHolds = sealedAt > 0 && drawnAt > 0 && drawnAt >= sealedAt;
  const winningTicket =
    proof.drawn && typeof proof.drawn.detail.winning_ticket !== 'undefined'
      ? String(proof.drawn.detail.winning_ticket)
      : null;
  const inDraw =
    proof.drawn && typeof proof.drawn.detail.total_tickets_in_draw !== 'undefined'
      ? String(proof.drawn.detail.total_tickets_in_draw)
      : null;

  const title = `${raffle.spec.title} — draw verification`;
  const description = orderHolds
    ? `Run by ${raffle.spec.organiserLegalName}, the name recorded on the contract at creation; the platform is built and operated by Northlatch Labs LLC. The entrant list was sealed at ${stamp(sealedAt)}, and the winning number` +
      `${winningTicket ? ` #${winningTicket}` : ''} was drawn ${gapPhrase(drawnAt - sealedAt)} in a separate transaction` +
      `${inDraw ? `, from ${inDraw} tickets in the draw` : ''}. Both transactions are public on Sui mainnet.`
    : `Run by ${raffle.spec.organiserLegalName}, the name recorded on the contract at creation; the platform is built and operated by Northlatch Labs LLC. This competition is ${stateName(raffle.state)} and has not been drawn, so there is no result to verify yet. ${proof.steps.length} transactions so far, each one public on Sui mainnet.`;

  return {
    title,
    description,
    openGraph: { siteName: 'ProtocolX', locale: 'en_US', type: 'article', title, description },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function VerifyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: raffleId } = await params;
  const result = await load(raffleId);

  if (!result.ok) {
    const { failure } = result;
    return (
      <div className={`${v3s.page} ${v3Fonts}`}>
        <V3Nav />
        <main id="main" className="home">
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
                  it cannot be pasted into a link. Use the <b>Verify</b> link on a row of the
                  results page, or copy the full address from a block explorer.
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
              <Link className="go" href="/">See competitions</Link>
            </div>
          </section>
        </main>
        <V3Footer lastSettlement={null} />
      </div>
    );
  }

  const { raffle, proof } = result;
  // The live check on the contract itself (finding #57): re-read the deployed package and hold
  // it against the digest this site publishes. Failure is null, never a throw — an outage costs
  // a digest line, not this page.
  const liveDigest = await fetchLivePackageDigest(revalidate);
  const digestCheck = comparePackageDigest(DEPLOYMENT.packageDigest, liveDigest?.digest ?? null);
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
    <div className={`${v3s.page} ${v3Fonts}`}>
      <V3Nav />
      <main id="main" className="home">
        <section className="hero">
          <p className="eyebrow">Public verification</p>
          <h1>{raffle.spec.title}</h1>
          <p className="lede">
            Run by {raffle.spec.organiserLegalName} — the name recorded on the contract when this
            competition was created. The platform is built and operated by Northlatch Labs LLC.
            Everything below was read from Sui mainnet —
            not from our records. Every line links to the transaction that proves it. To
            re-derive a result means to run the same calculation the contract ran and get the
            same winner — that is what this page lets you do.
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
                {gapPhrase(gapMs)}, in a separate transaction.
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
              <p>Drawn from Sui&rsquo;s own randomness at {drawnAt > 0 ? stamp(drawnAt) : 'a time this page could not read'}.</p>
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
                  {/* `sold` on the RaffleClosed event is every ticket in the draw; `minimum_met`
                      is judged on PAID tickets alone (raffle_v1.move:544). Naming both for what
                      they are stops the two numbers reading as a contradiction. */}
                  {s.kind === 'sealed' &&
                    `Entrant list sealed — ${String(s.detail.sold)} tickets in the draw, paid-ticket minimum ${
                      s.detail.minimum_met ? 'met' : 'not met'
                    }`}
                  {s.kind === 'drawn' && `Winner drawn — number #${String(s.detail.winning_ticket)}`}
                  {s.kind === 'paid' &&
                    (s.detail.amount == null
                      ? 'Paid out — amount not read from this transaction'
                      : `Paid out ${formatMinor(BigInt(String(s.detail.amount)), D, S)}`)}
                </span>
                <a className="digest tl-link" href={TX(s.digest)} target="_blank" rel="noreferrer">
                  <code>{short(s.digest, 8, 6)}</code>
                </a>
              </li>
            ))}
          </ol>
        </section>

        {/* Finding #57: the contract pointers on this panel are now (a) the id calls actually
            go to, (b) the id the contract was first published at, and (c) the chain's digest of
            the deployed package, recorded and then re-read live. The tx digests elsewhere on the
            page prove what happened in this competition; this digest is about what the contract
            *is*. No "audited" language: the provenance stated is exactly what happened — a
            chain read on a date. */}
        <section className="panel guarantee">
          <p className="label">Check it without us</p>
          <h2>Nothing on this page depends on ProtocolX being honest.</h2>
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
              <code>The contract today · {short(DEPLOYMENT.packageId)}</code>
            </a>
            <a className="digest" href={OBJ(ORIGINAL_PACKAGE_ID)} target="_blank" rel="noreferrer">
              <code>The contract at creation · {short(ORIGINAL_PACKAGE_ID)}</code>
            </a>
          </div>
          <p className="muted">
            Everything you can do on this site runs on <b>the contract today</b> — the second
            link. The creation-era id stays valid forever: it is where the contract&rsquo;s types
            live, so every event in the history above keeps its name. The chain&rsquo;s own
            fingerprint of the deployed package — its digest, recorded from a live chain read on{' '}
            {DEPLOYMENT.digestCaptured} (UTC) — is{' '}
            <code>{DEPLOYMENT.packageDigest}</code>.
          </p>
          {digestCheck.status === 'match' && (
            <p className="muted">
              This page just re-read the object at that id from the chain: digest{' '}
              <code>{digestCheck.live}</code> at version {liveDigest?.version} — the same digest
              published above. The bytes the contract is made of are the bytes this site says it
              recorded.
            </p>
          )}
          {digestCheck.status === 'drift' && (
            <>
              <p className="verdict-line">
                <b>Warning.</b> Deployed package digest does not match the published digest.
              </p>
              <p className="muted">
                This page recorded <code>{digestCheck.recorded}</code> for{' '}
                <code>{DEPLOYMENT.packageId}</code>, and the chain answered{' '}
                <code>{digestCheck.live}</code> when it read the same object just now. Either the
                package has been upgraded and this page&rsquo;s record has not caught up, or the
                object at that id is not what this site says it is. Check it on the block
                explorer before trusting this page&rsquo;s statements about the contract; the
                competition figures above are read live either way.
              </p>
            </>
          )}
          {digestCheck.status === 'unreadable' && (
            <p className="muted">
              The chain did not answer when this page re-read the live digest, so today&rsquo;s
              object could not be compared against the record. This is a failed read, not a
              match — the recorded digest above dates from {DEPLOYMENT.digestCaptured}, and this
              page will re-check it as soon as the network responds.
            </p>
          )}
        </section>
      </main>
      <V3Footer lastSettlement={null} />
    </div>
  );
}
