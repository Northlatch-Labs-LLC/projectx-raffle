// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';
import { StackStrip } from './components/StackStrip';
import { DrawArt } from './components/DrawArt';
import { HeroBackdrop } from './components/HeroBackdrop';
import { EscrowRail } from './components/EscrowRail';
import { LiveGrid, ResultRail } from './components/CompetitionGrid';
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
              {/* The two questions a burned entrant asks before any other — who holds the money,
                  and what does this cost — answered in the first screen rather than six sections
                  down. The custody sentence is the product; the fee arrives from chain or not at
                  all, because on this page an invented number would poison every claim above it. */}
              <p className="lede">
                Ticket money sits in the contract&rsquo;s escrow until the draw settles — the
                organiser never holds the pot, and below the minimum every entrant is refunded
                automatically.
                {feeBps !== null && (
                  <>
                    {' '}The platform takes {(feeBps / 100).toFixed(1)}% of ticket sales at
                    settlement, written into each competition when it is created, and nothing else.
                  </>
                )}
              </p>
              <EscrowRail className="hero-rail" />

              {/* The proof strip: figures with sources, in the shape weir.social taught the
                  estate — a read number, a mono value, and where it came from. The two chain
                  figures render only when the Platform object answered; the zero is a fact
                  about the contract's surface, not a measurement, and says so. */}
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

        {/* The estate's dictionary voice — weir.social defines "weir"; this site defines the word
            its whole promise hangs on. */}
        <section className="defn" aria-label="Definition of escrow">
          <p className="defn-word">es·crow · <i>n.</i></p>
          <p className="defn-body">
            money held by the mechanism itself while a promise settles. Not the organiser&rsquo;s,
            not ours — the contract&rsquo;s, until the draw pays the winner or the refund pays
            everyone back.
          </p>
        </section>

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
              /* The empty state as an unfilled ledger row, not a dashed void: the next line of
                 the ledger is simply not written yet, and the last settled draw sits under it as
                 the proof the ledger is real. Newest first because `readAllRaffles` returns them
                 that way — the ordering `for-organisers` relies on for its demonstration link. */
              <section className="openledger" id="open" aria-label="Open competitions">
                <div className="ol-row" role="presentation">
                  <span className="ol-k">Next competition</span>
                  <span className="ol-dots" aria-hidden="true" />
                  <span className="ol-v">Awaiting organiser</span>
                </div>
                <p className="muted ol-note">
                  New competitions appear here the moment an organiser creates one — prize, ticket
                  price and number sold, straight from the contract.
                </p>
                {(() => {
                  const lastDrawn = done.find((r) => r.state === STATE.DRAWN);
                  return (
                    <div className="ol-foot">
                      {lastDrawn && lastDrawn.winningTicket !== null ? (
                        <a className="ol-last" href={`/verify/${lastDrawn.id}`}>
                          <span className="ol-last-num">#{lastDrawn.winningTicket}</span>
                          <span className="ol-last-src">last settled draw · verify it line by line ↗</span>
                        </a>
                      ) : (
                        <span />
                      )}
                      <a className="go" href="/organiser">Run a competition</a>
                    </div>
                  );
                })()}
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
              <p className="closer">&mdash; the prize never touches the organiser.</p>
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
                <LiveGrid
                  raffles={awaitingSeal}
                  decimals={D}
                  symbol={S}
                  renderedAtMs={renderedAtMs}
                  phase="awaiting-seal"
                />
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
                <LiveGrid
                  raffles={sealed}
                  decimals={D}
                  symbol={S}
                  renderedAtMs={renderedAtMs}
                  phase="sealed"
                />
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
        <section className="inkband">
          <div className="inkband-inner">
            <div className="inkband-copy">
              <p className="kicker">For competition organisers</p>
              <h2>Run a draw no one has to trust you for.</h2>
              <p>
                You already run the competition and own the customer. The part that costs you
                arguments — proving the draw was fair — is the part we replace: entries seal the
                moment sales close, the winning number comes from Sui itself, and anyone can
                re-derive the result afterwards.
              </p>
              <div className="herocta orgcta">
                <a className="go" href="/organiser">Start a competition</a>
                <a className="go ghost" href="/rules">Read the draw rules</a>
              </div>
            </div>
            <div className="feeproof">
              <p className="fee-num">{feeBps !== null ? `${(feeBps / 100).toFixed(1)}%` : '—'}</p>
              <p className="fee-src">
                {feeBps !== null
                  ? 'of ticket sales · no listing fee · nothing else'
                  : 'the fee could not be read from chain just now — it is shown live before you sign'}
              </p>
            </div>
          </div>
        </section>

        {done.length > 0 && (
          <section className="band results-band">
            <div className="bandhead">
              <h2>Results</h2>
              <p>
                Every completed draw, with the number that won it. Each links to its entrant list,
                sealed before the draw ran.
              </p>
            </div>
            <ResultRail raffles={done} decimals={D} symbol={S} />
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
          <p className="closer">&mdash; everything else is public record.</p>
        </section>

        <section className="panel faq" id="faq">
          <p className="label">Common questions</p>
          <details>
            <summary>How is the winner picked?</summary>
            <p>
              By the network&rsquo;s own randomness, in a public transaction, against an entrant
              list sealed before the number existed. Anyone can re-derive the result —{' '}
              <a href="/blog/provably-fair-raffles">how provably fair draws work</a>.
            </p>
          </details>
          <details>
            <summary>Where does the ticket money sit?</summary>
            <p>
              In the contract&rsquo;s escrow, from purchase until the draw settles. The organiser
              never holds the pot and cannot reach it before settlement.
            </p>
          </details>
          <details>
            <summary>What does it cost?</summary>
            <p>
              One platform fee on ticket sales, written into each competition at creation and
              shown live on this page and before anything is signed. No listing fee, no
              subscription; a competition that raises nothing pays nothing.
            </p>
          </details>
          <details>
            <summary>What happens if the minimum isn&rsquo;t met?</summary>
            <p>
              Every entrant is refunded automatically from escrow. The refund is a contract path,
              not an organiser promise.
            </p>
          </details>
          <details>
            <summary>Do free entries have the same chance as paid tickets?</summary>
            <p>
              Yes — one free entry is one ticket in the same sealed list with the same weight,
              enforced by the contract. Whether a raffle needs a free-entry route is a legal
              question: <a href="/blog/are-online-raffles-legal">raffle legality for organisers</a>.
            </p>
          </details>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                '@context': 'https://schema.org',
                '@type': 'FAQPage',
                mainEntity: [
                  { '@type': 'Question', name: 'How is the winner picked?', acceptedAnswer: { '@type': 'Answer', text: "By the network's own randomness, in a public transaction, against an entrant list sealed before the number existed. Anyone can re-derive the result." } },
                  { '@type': 'Question', name: 'Where does the ticket money sit?', acceptedAnswer: { '@type': 'Answer', text: "In the contract's escrow, from purchase until the draw settles. The organiser never holds the pot and cannot reach it before settlement." } },
                  { '@type': 'Question', name: 'What does it cost?', acceptedAnswer: { '@type': 'Answer', text: 'One platform fee on ticket sales, written into each competition at creation and shown live on the site before anything is signed. No listing fee, no subscription.' } },
                  { '@type': 'Question', name: "What happens if the minimum isn't met?", acceptedAnswer: { '@type': 'Answer', text: 'Every entrant is refunded automatically from escrow. The refund is a contract path, not an organiser promise.' } },
                  { '@type': 'Question', name: 'Do free entries have the same chance as paid tickets?', acceptedAnswer: { '@type': 'Answer', text: 'Yes — one free entry is one ticket in the same sealed list with the same weight, enforced by the contract.' } },
                ],
              }),
            }}
          />
        </section>

        <StackStrip />
        <SiteFooter />
      </main>
    </>
  );
}
