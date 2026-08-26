// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';
import { StackStrip } from './components/StackStrip';
import { DrawArt } from './components/DrawArt';
import { HeroBackdrop } from './components/HeroBackdrop';
import { EscrowRail } from './components/EscrowRail';
import { ScrollChoreography } from './components/ScrollChoreography';
import { LiveGrid } from './components/CompetitionGrid';
import { WalletButton } from './components/WalletButton';
import { delistedRaffleIds, readAllRaffles, readPlatform, type RaffleSummary } from './chain/client';
import { serverSuiClient } from './chain/server';
import { DEPLOYMENT, STATE } from './chain/deployments';

/**
 * The competition list, rendered on the server.
 *
 * It was rendered in the browser until 25 August 2026, from the same three reads below. Everything
 * that arrived before JavaScript ran was a hero, the sentence "Reading competitions from chain…"
 * and a footer — which is what a crawler, a link unfurler, an answer engine and a reader with
 * JavaScript off saw, and all any of them ever saw. The reads have not changed and neither has a
 * single figure on the page; only the side that makes them has.
 *
 * # Caching
 *
 * Thirty seconds, and the number is the whole decision, so it is written here as a literal and the
 * chain reads below are given the same window from the same constant.
 *
 * Longer is the obvious trap: a competition list is inventory. Cache it for an hour and the page
 * offers entry to a competition that closed fifty minutes ago, shows a sold count that has moved,
 * and — the one that costs money — omits a competition an organiser created and is already
 * advertising. Not caching at all is the other trap: every crawler hit becomes four JSON-RPC calls
 * against a public mirror the site does not own, and the first byte waits for all of them.
 *
 * Thirty seconds bounds the lie to less than a minute while capping the read rate at roughly two
 * bursts a minute however much traffic arrives. It is also, for what it is worth, fresher than what
 * this page used to show: the browser read once on load and never again, so a tab left open for an
 * hour showed hour-old figures with no way to tell.
 *
 * Two consequences, stated rather than hidden. A card's countdown in the served HTML is as old as
 * the cached page until hydration corrects it, and the band a competition sits in is decided by the
 * clock at render time, so one whose sales closed during the window keeps its heading for the rest
 * of it. Both self-correct within the window; neither invents a figure.
 */
export const revalidate = 30;

export default async function HomePage() {
  const client = serverSuiClient(revalidate);
  const deployment = DEPLOYMENT;
  /** The server's clock at render. Handed to the countdowns so hydration has nothing to disagree
   *  with — see the note in `components/CompetitionGrid.tsx`. */
  const renderedAtMs = Date.now();

  let list: { raffles: RaffleSummary[]; complete: boolean } | null = null;
  let error: string | null = null;
  /** Raffles ProjectX no longer lists. Empty unless read, so nothing is hidden by a failed read. */
  let delisted: ReadonlySet<string> = new Set();
  /** Competitions this platform has created. `null` unless read — never shown as a placeholder. */
  let drawCount: number | null = null;
  // The fee is stated where a skeptical organiser first weighs the product, and it is read, not
  // typed: a figure asserted in copy goes stale the day `set_fee_bps` runs, and a stale price on
  // a trust product is indistinguishable from a dishonest one. A failed read renders no figure.
  let feeBps: number | null = null;

  try {
    const [raffles, hidden, platform] = await Promise.all([
      readAllRaffles(client, deployment),
      delistedRaffleIds(client, deployment),
      // A failed read leaves the illustration without a number rather than with a stale one.
      readPlatform(client, deployment.platformId).catch(() => null),
    ]);
    delisted = hidden;
    drawCount = platform ? platform.rafflesCreated : null;
    feeBps = platform ? platform.feeBps : null;
    list = raffles;
  } catch (e) {
    // The whole list failed, so there is no list. The panel below says so in its own words and does
    // not resemble an empty catalogue: a reader must never be unable to tell a broken read from a
    // measured zero.
    list = null;
    error = e instanceof Error ? e.message : String(e);
  }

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
    else if (r.state === STATE.OPEN) (renderedAtMs >= r.closesAtMs ? awaitingSeal : open).push(r);
    else other.push(r);
  }
  const D = deployment.decimals;
  const S = deployment.symbol;

  return (
    <>
      <SiteHeader action={<WalletButton />} />
      <ScrollChoreography />
      {/* The page is built to the arbiter's locked direction of 2026-08-26: one idea per
          screen, every number from chain, prose on subpages, claims and proof links here.
          The order is the information hierarchy, not the section inventory: the claim, the
          custody diagram, the draw performing, a real receipt, the inventory, the guarantee,
          the invitation. Changes that restage this structure need a written business reason —
          see the ruling in operations/design-modernization/. */}
      <main className="home locked">
        <section className="hero homehero moment">
          <HeroBackdrop />
          <div className="homehero-copy" data-reveal>
            <p className="eyebrow">Verifiable prize competitions</p>
            <h1>The raffle that runs <em>in public</em>.</h1>
            <p className="lede">
              Ticket money sits in the contract&rsquo;s escrow until the draw settles — the
              organiser never holds the pot, and below the minimum every entrant is refunded
              automatically.
            </p>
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
            {/* The fee stands alone as a figure in the first viewport, read from chain or not
                shown; the zero is a fact about the contract's surface and says so. */}
            <dl className="proofstrip">
              {drawCount !== null && (
                <div className="proof">
                  <dd>{drawCount}</dd>
                  <dt>competitions created · read from the Platform object</dt>
                </div>
              )}
              {feeBps !== null && (
                <div className="proof">
                  <dd>{(feeBps / 100).toFixed(1)}%</dd>
                  <dt>the whole fee · taken by the contract at settlement</dt>
                </div>
              )}
              <div className="proof">
                <dd>0</dd>
                <dt>ways an organiser can reach the pot before settlement</dt>
              </div>
            </dl>
          </div>
        </section>

        {/* Screen 2 — the machine. The rail restaged as the screen's single subject. */}
        <section className="moment railscreen" data-reveal>
          <p className="kicker">Where the money lives</p>
          <h2>Your money waits in glass.</h2>
          <EscrowRail className="rail-large" />
          <p className="muted railcaption">
            The moment you buy a ticket, the contract takes your coin into escrow and keeps it
            there — visible on chain for anyone to watch — until settlement sends it to the
            winner, or back to you in full if the minimum isn&rsquo;t met. That path is
            guaranteed by the contract itself.
          </p>
        </section>

        {/* Screen 3 — the draw performs. Sticky while it has script support; a static,
            fully-labelled diagram without it. No information exists only inside the motion. */}
        <section className="scene" data-scene>
          <div className="scene-stick">
            <p className="kicker">How a draw works</p>
            <DrawArt className="scene-art" drawNumber={drawCount} />
            <div className="scene-captions" aria-hidden="false">
              <p className="scene-caption" data-caption="1">01 · Every entry lands on the chain the moment it&rsquo;s made</p>
              <p className="scene-caption" data-caption="2">02 · At close, the list is sealed and published</p>
              <p className="scene-caption" data-caption="3">03 · Sui&rsquo;s randomness delivers the number; the winner is paid in the same motion</p>
            </div>
            <a className="scene-skip" href="/rules">Read the full mechanism &rarr;</a>
          </div>
        </section>

        {/* Screen 4 — the receipt: the most valuable buried asset, unburied. Renders only
            from a real settled draw; if none exists the screen does not. */}
        {(() => {
          const r = done.find((x) => x.state === STATE.DRAWN && x.winningTicket !== null);
          if (!r) return null;
          return (
            <section className="moment receiptscreen" data-reveal>
              <p className="kicker">The receipt</p>
              <p className="muted railcaption">
                Every settled draw leaves a public record — the sealed list, the number, the
                winner, the payout. Open it, re-derive it, keep it. The chain remembers so
                you&rsquo;re free to forget.
              </p>
              <article className="receipt">
                <header>
                  <span className="receipt-k">Draw settled</span>
                  <span className="receipt-org">{r.organiserLegalName}</span>
                </header>
                <p className="receipt-num">#{r.winningTicket}</p>
                <ul className="ledger receipt-rows">
                  <li><span>Competition</span><span className="dots" /><span className="val">{r.title}</span></li>
                  <li><span>Prize</span><span className="dots" /><span className="val">{r.prize}</span></li>
                  {r.winner && (
                    <li><span>Winner</span><span className="dots" /><span className="val">{r.winner.slice(0, 8)}&hellip;{r.winner.slice(-4)}</span></li>
                  )}
                  <li><span>Entries</span><span className="dots" /><span className="val">{r.sold.toLocaleString()}</span></li>
                </ul>
                <footer>
                  <span className="receipt-seal">Settled &#10003;</span>
                  <a href={`/verify/${r.id}`}>Re-derive this draw &rarr;</a>
                </footer>
              </article>
              <a className="ghostlink" href="/results">All results &rarr;</a>
            </section>
          );
        })()}

        {error ? (
          <section className="error">
            <strong>Could not reach the network</strong>
            <p>{error}</p>
          </section>
        ) : (
          <>
            {open.length > 0 ? (
              <section className="band" id="open">
                <div className="bandhead">
                  <h2>Open now</h2>
                  <p>{open.length === 1 ? 'One competition is' : `${open.length} competitions are`} taking entries.</p>
                </div>
                <LiveGrid raffles={open} decimals={D} symbol={S} renderedAtMs={renderedAtMs} />
              </section>
            ) : (
              /* The collapse-when-empty rule: an empty marketplace is never showcased. One
                 ledger line and the invitation; the receipt above is the proof of life. */
              <section className="openledger collapsed" id="open" aria-label="Open competitions">
                <div className="ol-row" role="presentation">
                  <span className="ol-k">Next competition</span>
                  <span className="ol-dots" aria-hidden="true" />
                  <span className="ol-v">Being prepared</span>
                </div>
                <p className="muted ol-note">
                  When it opens, every ticket and every step will be on the chain from the first
                  entry.
                </p>
                <a className="go" href="/organiser">Create your competition</a>
              </section>
            )}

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
                <LiveGrid raffles={awaitingSeal} decimals={D} symbol={S} renderedAtMs={renderedAtMs} phase="awaiting-seal" />
              </section>
            )}

            {sealed.length > 0 && (
              <section className="band">
                <div className="bandhead">
                  <h2>Sealed, waiting to draw</h2>
                  <p>
                    The entrant list is final and on chain. {sealed.length === 1 ? 'This draw runs' : 'These draws run'}{' '}
                    at the time the competition was created with — not before, and not at anyone&rsquo;s discretion.
                  </p>
                </div>
                <LiveGrid raffles={sealed} decimals={D} symbol={S} renderedAtMs={renderedAtMs} phase="sealed" />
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
                <LiveGrid raffles={other} decimals={D} symbol={S} renderedAtMs={renderedAtMs} />
              </section>
            )}
          </>
        )}

        {/* Screen 6 — the guarantee: one sentence, five facts as chips. The prose behind each
            chip lives at /rules; the facts themselves never leave this page. */}
        <section className="moment guaranteescreen" data-reveal>
          <h2 className="g-sentence">One sealed list, one draw, one result — on the chain, in public, forever.</h2>
          <ul className="g-chips">
            <li><a href="/rules">01 &middot; Sealed first, drawn second &mdash; re-derive it anytime</a></li>
            <li><a href="/rules">02 &middot; One draw, on the record for good</a></li>
            <li><a href="/rules">03 &middot; Every entry holds one equal chance, free or paid</a></li>
            <li><a href="/rules">04 &middot; Below the minimum, everyone is made whole &mdash; automatically</a></li>
            <li><a href="/rules">05 &middot; Once entries close, anyone can start the draw</a></li>
          </ul>
        </section>

        <section className="inkband">
          <div className="inkband-inner">
            <div className="inkband-copy">
              <p className="kicker">For competition organisers</p>
              <h2>Run a draw your community can watch.</h2>
              <p>
                Create a competition and the contract does the careful part for you — it holds
                every ticket in escrow, seals the list, draws from Sui&rsquo;s randomness, and
                settles the prize in public. Your entrants get proof instead of promises, and you
                get to be the organiser who showed them the whole machine.
              </p>
              <div className="herocta orgcta">
                <a className="go" href="/organiser">Start a competition</a>
                <a className="go ghost" href="/for-organisers">Why organisers switch</a>
              </div>
            </div>
            <div className="feeproof">
              <p className="fee-num">{feeBps !== null ? `${(feeBps / 100).toFixed(1)}%` : '—'}</p>
              <p className="fee-src">
                {feeBps !== null
                  ? 'of ticket sales · locked at creation · never raised on you'
                  : 'the fee could not be read from chain just now — it is shown live before you sign'}
              </p>
            </div>
          </div>
        </section>

        <StackStrip />
        <SiteFooter />
      </main>
    </>
  );
}
