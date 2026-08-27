// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import Link from 'next/link';
import { IBM_Plex_Mono, Instrument_Sans } from 'next/font/google';
import { LiveGrid } from './components/CompetitionGrid';
import { WalletButton } from './components/WalletButton';
import { delistedRaffleIds, readAllRaffles, readPlatform, type RaffleSummary } from './chain/client';
import { serverSuiClient } from './chain/server';
import { DEPLOYMENT, STATE } from './chain/deployments';
import s from './v3.module.css';

/**
 * ProtocolX Home v3 — the public costume.
 *
 * Implements the approved Claude Design comp `ProtocolX Home v3.dc.html` on the Owner's direct
 * order of 2026-08-27, which is the written business reason the previous page's locked-direction
 * note asked for. The prior structure's substance survives: one idea per screen, every figure
 * read from chain or not shown, claims here and prose on subpages. What changed is the costume —
 * teal night, Instrument Sans, the machine performing in small ambient theatres — and the comp's
 * three options are implemented at their defaults: plain copy, motion on (killed wholesale by
 * prefers-reduced-motion), flowing footer.
 *
 * Live figures and their sources, unchanged from the previous revision: competition count and
 * fee from the Platform object; the receipt from the newest settled, never-delisted draw; the
 * competition bands from the same partition as before (open / awaiting seal / sealed / done /
 * other) so no state can vanish. The hero terminal and ticker are illustrative theatre of how a
 * draw runs — the comp's copy, not chain reads — and every number a reader could act on stays a
 * read.
 */
export const revalidate = 30;

const sans = Instrument_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], style: ['normal', 'italic'], variable: '--v3-sans' });
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--v3-mono' });

/** The original package id — the contract's permanent public identity (an original id never
 *  moves across upgrades, unlike `DEPLOYMENT.packageId`), shown and linked for verification. */
const ORIGINAL_PACKAGE = '0x44a9e92e005b9375750045304268ea57e86f8a16a68dfac41f593d771cf40a6a';
const CONTRACT_URL = `https://suiscan.xyz/mainnet/object/${ORIGINAL_PACKAGE}`;
const CONTRACT_SHORT = '0x44a9…0a6a';

export default async function HomePage() {
  const client = serverSuiClient(revalidate);
  const deployment = DEPLOYMENT;
  const renderedAtMs = Date.now();

  let list: { raffles: RaffleSummary[]; complete: boolean } | null = null;
  let error: string | null = null;
  let delisted: ReadonlySet<string> = new Set();
  let drawCount: number | null = null;
  let feeBps: number | null = null;

  try {
    const [raffles, hidden, platform] = await Promise.all([
      readAllRaffles(client, deployment),
      delistedRaffleIds(client, deployment),
      readPlatform(client, deployment.platformId).catch(() => null),
    ]);
    delisted = hidden;
    drawCount = platform ? platform.rafflesCreated : null;
    feeBps = platform ? platform.feeBps : null;
    list = raffles;
  } catch (e) {
    list = null;
    error = e instanceof Error ? e.message : String(e);
  }

  // The partition, verbatim from the previous revision — anything unknown still renders.
  const open: RaffleSummary[] = [];
  const awaitingSeal: RaffleSummary[] = [];
  const sealed: RaffleSummary[] = [];
  const done: RaffleSummary[] = [];
  const other: RaffleSummary[] = [];
  for (const r of list?.raffles ?? []) {
    if (delisted.has(r.id)) continue;
    if (r.state === STATE.DRAWN || r.state === STATE.REFUNDING) done.push(r);
    else if (r.state === STATE.CLOSED) sealed.push(r);
    else if (r.state === STATE.OPEN) (renderedAtMs >= r.closesAtMs ? awaitingSeal : open).push(r);
    else other.push(r);
  }
  const D = deployment.decimals;
  const S = deployment.symbol;
  const settledDemo = done.find((x) => x.state === STATE.DRAWN && x.winningTicket !== null) ?? null;
  const fee = feeBps !== null ? `${(feeBps / 100).toFixed(1)}%` : null;

  return (
    <div className={`${s.page} ${sans.variable} ${mono.variable}`}>

      <nav className={s.nav}>
        <Link className={s.navBrand} href="/">protocol<em>x</em><sup>raffle · on sui</sup></Link>
        <div className={s.navLinks}>
          <a href="#open">Competitions</a>
          <Link href="/results">Results</Link>
          <Link href="/rules">Rules</Link>
          <Link href="/for-organisers">Organiser</Link>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className={s.pill}><span className={s.dot} />sui mainnet</span>
          <WalletButton />
        </div>
      </nav>

      <div className={s.sourceRow}>
        <a href={CONTRACT_URL}>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1.2" /><path d="M4 6l1.5 1.5L8.5 4.5" stroke="currentColor" strokeWidth="1.2" fill="none" /></svg>
          Source-verified · {CONTRACT_SHORT} — the draw contract ↗
        </a>
      </div>

      <header className={s.hero}>
        <div>
          <p className={s.kicker} style={{ marginBottom: 18 }}>Verifiable prize competitions</p>
          <h1 className={s.h1}>The raffle that runs <em className={s.em}>in public.</em></h1>
          <p className={s.body} style={{ fontSize: 18, margin: '0 0 30px', maxWidth: '52ch' }}>
            Buy a ticket and watch your money the whole way. It sits in a vault everyone can see
            until the draw — then the winner is paid on the spot, or every entrant gets a full
            refund. No trust required, and nothing to take on faith.
          </p>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
            <a className={s.btn} href="#organisers">Run a competition</a>
            <a className={s.btnGhost} href="#how">How a draw works</a>
          </div>
        </div>
        <div className={s.heroPanel}>
          <div className={s.chip1} /><div className={s.chip2} /><div className={s.chip3} />
          <div className={s.terminal}>
            <div className={s.sealBar} style={{ top: -7 }} />
            <div className={s.sealBar} style={{ bottom: -7 }} />
            <div className={s.termHead}><span className={s.dot} />A draw, live on chain</div>
            <div>
              <div className={s.line}>21:58:04 · entry #212 · 0x8f3c…1b2a → <span className={s.mint}>escrow</span></div>
              <div className={s.line} style={{ animationDelay: '1.4s' }}>21:59:41 · entry #213 · 0x77aa…9c02 → <span className={s.mint}>escrow</span></div>
              <div className={s.line} style={{ animationDelay: '2.8s' }}>21:59:58 · free entry #214 · <span className={s.soft}>equal weight</span></div>
              <div className={s.line} style={{ animationDelay: '4.4s', color: 'var(--v3-ink)' }}>22:00:00 · sales closed — <span className={s.gold}>list sealed · 214 entries</span></div>
              <div className={s.line} style={{ animationDelay: '6s' }}>22:00:06 · Sui randomness → <span className={s.ink}>ticket 147</span></div>
              <div className={s.line} style={{ animationDelay: '7.4s', color: 'var(--v3-gold)' }}>22:00:06 · winner 0x2ba9…77e4 paid · same motion</div>
              <div className={`${s.line} ${s.termFoot}`} style={{ animationDelay: '9s' }}>receipt written ✓ · re-derive anytime</div>
            </div>
          </div>
          <div className={s.heroCaption}>{CONTRACT_SHORT} · THE DRAW CONTRACT</div>
        </div>
      </header>

      <div className={s.stats}>
        {drawCount !== null && (
          <div className={s.stat}><div className={s.statNum}>{drawCount}</div><div className={s.statLabel}>competitions created · read from the chain</div></div>
        )}
        {fee !== null && (
          <div className={s.stat}><div className={s.statNum}>{fee}</div><div className={s.statLabel}>the whole fee · locked at creation, never raised</div></div>
        )}
        <div className={s.stat}><div className={s.statNumMint}>0</div><div className={s.statLabel}>ways an organiser can touch the pot before settlement</div></div>
      </div>

      <div className={s.ticker}>
        <div className={s.tickerRow}>
          <div className={s.tickerTag}><span className={s.dot} style={{ animationDuration: '1.6s' }} />LIVE · MAINNET</div>
          <div className={s.tickerClip}>
            <div className={s.tickerTrack}>
              {[0, 1].map((i) => (
                <span key={i} style={{ display: 'contents' }}>
                  <span>entry #213 · 0x77aa…9c02 → <span className={s.mint}>escrow</span></span>
                  <span>competition created · fee locked <span className={s.ink}>{fee ?? '—'}</span></span>
                  <span>list sealed · <span className={s.gold}>214 entries</span></span>
                  <span>Sui randomness → <span className={s.ink}>ticket 147</span></span>
                  <span>winner 0x2ba9…77e4 · <span className={s.gold}>paid in the same motion</span></span>
                  <span>refund claimed · <span className={s.green}>5 SUI returned in full</span></span>
                  <span>receipt written · <span className={s.mint}>re-derivable forever ✓</span></span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className={s.wrap} style={{ paddingBlock: 88 }}>
        <p className={s.kicker}>Where the money lives</p>
        <h2 className={s.h2}>Your money waits <em className={s.em}>in glass.</em></h2>
        <div className={`${s.panel} ${s.escrowPanel}`}>
          <div className={s.escrowTrack} />
          <div className={s.coin} />
          <div className={s.escrowRow}>
            <div className={s.node}>
              <div className={s.nodeIcon}>
                <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true"><circle cx="13" cy="9" r="4" stroke="currentColor" strokeWidth="1.5" /><path d="M5 22c1.5-4 4.5-6 8-6s6.5 2 8 6" stroke="currentColor" strokeWidth="1.5" fill="none" /></svg>
              </div>
              <div className={s.nodeName}>Buyer</div>
              <div className={s.nodeSub}>BUYS A TICKET</div>
            </div>
            <div className={s.node} style={{ width: 210 }}>
              <div className={s.vault}><span className={s.vaultX}>X</span><div className={s.vaultDot} /></div>
              <div className={s.nodeName} style={{ color: 'var(--v3-mint)' }}>The contract</div>
              <div className={s.nodeSub}>FUNDS LOCKED · VISIBLE TO ALL</div>
            </div>
            <div className={s.node}>
              <div className={`${s.nodeIcon} ${s.nodeIconGold}`}>
                <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true"><path d="M13 3l3 6 6.5 1-4.7 4.6 1.1 6.4L13 18l-5.9 3 1.1-6.4L3.5 10 10 9l3-6z" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinejoin="round" /></svg>
              </div>
              <div className={s.nodeName} style={{ color: 'var(--v3-gold)' }}>Winner</div>
              <div className={s.nodeSub}>OR FULL REFUND · EVERY ENTRANT</div>
            </div>
          </div>
        </div>
        <p className={s.body} style={{ maxWidth: '70ch', margin: 0 }}>
          From the moment you buy, your coin sits where anyone can watch it. The organiser never
          holds it. At the draw it goes to the winner — and if the competition doesn&rsquo;t reach
          its minimum, you claim your money back yourself, in full, from the contract. Not a
          promise: it&rsquo;s how the machine is built.
        </p>
      </section>

      <section id="how" className={s.wrap} style={{ paddingBottom: 88 }}>
        <p className={s.kicker}>How a draw works</p>
        <h2 className={s.h2}>Sealed first. Drawn second. <em className={s.em}>Settled in the same breath.</em></h2>
        <div className={s.cards3}>
          <div className={s.card}>
            <div className={s.cardArt}>
              <div style={{ position: 'absolute', left: '12%', right: '12%', top: '64%', height: 2, background: 'linear-gradient(90deg, transparent, var(--v3-edge), transparent)' }} />
              <div style={{ position: 'absolute', left: '22%', top: '44%', width: '12%', height: '26%', borderRadius: 4, background: 'var(--v3-edge-2)', animation: 'none' }} className={s.chip1} />
              <div style={{ position: 'absolute', left: '40%', top: '44%', width: '12%', height: '26%', borderRadius: 4, background: 'var(--v3-edge-2)' }} className={s.chip1} />
              <div style={{ position: 'absolute', left: '58%', top: '44%', width: '12%', height: '26%', borderRadius: 4, border: '1px dashed var(--v3-edge)', background: 'var(--v3-glow)' }} className={s.chip1} />
            </div>
            <div className={s.cardBody}>
              <div className={s.cardHead}><span className={s.cardTitle}>Every entry lands on chain</span><span className={s.cardNum}>01</span></div>
              <p className={s.cardText}>Each ticket is recorded the moment it&rsquo;s bought — paid or free, one entry, one equal chance.</p>
            </div>
          </div>
          <div className={s.card}>
            <div className={`${s.cardArt} ${s.cardArtGold}`}>
              <div style={{ position: 'absolute', left: '32%', top: '24%', width: '36%', height: '52%', borderRadius: 8, border: '1px solid var(--v3-edge)', background: 'linear-gradient(175deg, var(--v3-mint-tint), var(--v3-panel))' }} className={s.chip2}>
                <div style={{ position: 'absolute', inset: '20% 18%', background: 'repeating-linear-gradient(180deg, var(--v3-edge) 0 2px, transparent 2px 9px)', opacity: 0.7 }} />
              </div>
              <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', width: 18, height: 18, borderRadius: '50%', background: 'var(--v3-gold)' }} className={s.dotGold} />
            </div>
            <div className={s.cardBody}>
              <div className={s.cardHead}><span className={s.cardTitle}>At close, the list is sealed</span><span className={s.cardNum}>02</span></div>
              <p className={s.cardText}>Sales stop, the list is fixed and published. A late ticket isn&rsquo;t against the rules — it&rsquo;s a transaction that fails.</p>
            </div>
          </div>
          <div className={s.card}>
            <div className={s.cardArt}>
              <div className={s.beam} />
              <div style={{ position: 'absolute', left: '36%', top: '42%', width: '28%', height: '38%', borderRadius: 8, border: '1px solid var(--v3-edge)', background: 'linear-gradient(175deg, var(--v3-mint-tint-2), var(--v3-panel))', display: 'flex', alignItems: 'center', justifyContent: 'center' }} className={s.chip1}>
                <span className={s.mono} style={{ fontSize: 13, color: 'var(--v3-ink)' }}>147</span>
                <div style={{ position: 'absolute', right: '8%', bottom: '12%' }} className={s.dotGreen} />
              </div>
            </div>
            <div className={s.cardBody}>
              <div className={s.cardHead}><span className={s.cardTitle}>The chain picks — and pays</span><span className={s.cardNum}>03</span></div>
              <p className={s.cardText}>Sui&rsquo;s randomness delivers the number and the winner is paid in the same motion. Once, and only once.</p>
            </div>
          </div>
        </div>
        <div style={{ marginTop: 24 }}><Link href="/rules" style={{ fontSize: 15 }}>Read the full mechanism →</Link></div>
      </section>

      {settledDemo && (
        <section className={`${s.wrap} ${s.grid2}`} style={{ paddingBottom: 88 }}>
          <div>
            <p className={s.kicker}>The receipt</p>
            <h2 className={s.h2} style={{ marginBottom: 20 }}>The chain remembers, so you&rsquo;re <em className={s.em}>free to forget.</em></h2>
            <p className={s.body} style={{ margin: '0 0 24px' }}>
              Every settled draw leaves a public record — the sealed list, the number, the winner,
              the payout. Open it tonight or in ten years; it re-derives the same way every time.
            </p>
            <Link href="/results" style={{ fontSize: 15 }}>All results →</Link>
          </div>
          <div className={s.panel} style={{ padding: '36px 40px' }}>
            <div className={s.receiptCard}>
              <div className={s.receiptWatermark}>X</div>
              <div className={s.sealBar} style={{ top: -7, width: '30%' }} />
              <div className={s.receiptHead}>
                <span className={s.receiptK}>Draw settled</span>
                <span className={s.settled}><span className={s.dotGreen} />Settled ✓</span>
              </div>
              <div className={s.receiptRows}>
                <div className={s.rRow}><span>Competition</span><span className={s.rVal}>{settledDemo.title}</span></div>
                <div className={s.rRow}><span>Promoter</span><span className={s.rVal}>{settledDemo.organiserLegalName}</span></div>
                <div className={s.rRow}><span>Entries</span><span className={`${s.rVal} ${s.mono}`}>{settledDemo.sold.toLocaleString()} · sealed at close</span></div>
                {settledDemo.winner && (
                  <div className={s.rRow}><span>Winner</span><span className={`${s.rVal} ${s.mono} ${s.gold}`}>{settledDemo.winner.slice(0, 8)}…{settledDemo.winner.slice(-4)}</span></div>
                )}
                <div className={s.rRow}><span>Prize</span><span className={s.rVal}>{settledDemo.prize}</span></div>
              </div>
              <div className={s.receiptFoot}><Link href={`/verify/${settledDemo.id}`}>Re-derive this draw →</Link></div>
              <div className={s.sealBar} style={{ bottom: -7, width: '30%' }} />
            </div>
            <div className={s.receiptCaption}>PROTOCOLX · SETTLED ON SUI</div>
          </div>
        </section>
      )}

      {error ? (
        <section className={s.wrap} style={{ paddingBottom: 88 }}>
          <div className={s.panel} style={{ padding: '40px 44px' }}>
            <strong>Could not reach the network</strong>
            <p className={s.body} style={{ margin: '8px 0 0' }}>{error}</p>
          </div>
        </section>
      ) : open.length + awaitingSeal.length + sealed.length + other.length > 0 ? (
        <section id="open" className={s.wrap} style={{ paddingBottom: 88, display: 'grid', gap: 48 }}>
          {open.length > 0 && (
            <div>
              <div className={s.bandHead}>
                <h2>Open now</h2>
                <p>{open.length === 1 ? 'One competition is' : `${open.length} competitions are`} taking entries.</p>
              </div>
              <LiveGrid raffles={open} decimals={D} symbol={S} renderedAtMs={renderedAtMs} />
            </div>
          )}
          {awaitingSeal.length > 0 && (
            <div>
              <div className={s.bandHead}>
                <h2>Sales closed, awaiting the seal</h2>
                <p>Sealing the list is a separate transaction and anyone may send it — it does not wait for the organiser.</p>
              </div>
              <LiveGrid raffles={awaitingSeal} decimals={D} symbol={S} renderedAtMs={renderedAtMs} phase="awaiting-seal" />
            </div>
          )}
          {sealed.length > 0 && (
            <div>
              <div className={s.bandHead}>
                <h2>Sealed, waiting to draw</h2>
                <p>The entrant list is final and on chain. {sealed.length === 1 ? 'This draw runs' : 'These draws run'} at the time set at creation — not at anyone&rsquo;s discretion.</p>
              </div>
              <LiveGrid raffles={sealed} decimals={D} symbol={S} renderedAtMs={renderedAtMs} phase="sealed" />
            </div>
          )}
          {other.length > 0 && (
            <div>
              <div className={s.bandHead}>
                <h2>Other competitions</h2>
                <p>In a state this page has no heading for — listed anyway; open one to read its state from the contract.</p>
              </div>
              <LiveGrid raffles={other} decimals={D} symbol={S} renderedAtMs={renderedAtMs} />
            </div>
          )}
        </section>
      ) : (
        <section id="open" className={s.wrap} style={{ paddingBottom: 88 }}>
          <div className={`${s.panel} ${s.nextPanel}`}>
            <div style={{ flex: 1 }}>
              <div className={s.nextKicker}><span className={s.dotGold} />Next competition · being prepared</div>
              <div className={s.nextTitle}>When it opens, every ticket is on the chain <em className={s.em}>from the first entry.</em></div>
              <div style={{ fontSize: 14, color: 'var(--v3-soft)' }}>Watch this space — or be the one who runs it.</div>
            </div>
            <a className={s.btn} href="#organisers" style={{ flexShrink: 0 }}>Create your competition</a>
          </div>
        </section>
      )}

      <section className={s.gband}>
        <div className={s.wrap} style={{ paddingBlock: 72 }}>
          <h2 className={s.h2} style={{ fontSize: 36, maxWidth: '26ch', marginBottom: 36 }}>One sealed list, one draw, one result — on the chain, <em className={s.em}>forever.</em></h2>
          <div className={s.cols5}>
            <div className={s.gItem}><span className={s.gNum}>01</span><span className={s.gText}>Sealed first, drawn second — re-derive it anytime</span></div>
            <div className={s.gItem}><span className={s.gNum}>02</span><span className={s.gText}>One draw, on the record for good</span></div>
            <div className={s.gItem}><span className={s.gNum}>03</span><span className={s.gText}>Every entry holds one equal chance, free or paid</span></div>
            <div className={s.gItem}><span className={s.gNum} style={{ color: 'var(--v3-green)' }}>04</span><span className={s.gText}>Below the minimum, a full refund — from the contract</span></div>
            <div className={s.gItem}><span className={s.gNum} style={{ color: 'var(--v3-gold)' }}>05</span><span className={s.gText}>After the organiser&rsquo;s window, anyone can start the draw</span></div>
          </div>
        </div>
      </section>

      <section className={s.wrap} style={{ paddingTop: 88 }}>
        <p className={s.kicker}>The organiser&rsquo;s return</p>
        <h2 className={s.h2} style={{ marginBottom: 12 }}>Transparency isn&rsquo;t a cost. <em className={s.em}>It&rsquo;s the pitch.</em></h2>
        <p className={s.body} style={{ color: 'var(--v3-soft)', margin: '0 0 36px', maxWidth: '64ch' }}>
          Every guarantee the contract makes to your entrants comes back to you as something
          easier to sell, easier to defend, and easier to repeat.
        </p>
        <div className={s.cards4}>
          <div className={s.bCard}>
            <div className={s.bIcon}><span className={s.dotGreen} style={{ background: 'var(--v3-mint)', boxShadow: 'none' }} /></div>
            <div className={s.bTitle}>Skeptics become buyers</div>
            <p className={s.bText}>The pot in public escrow answers the one question that stops a ticket sale — &ldquo;where does my money go?&rdquo; — before it&rsquo;s asked.</p>
          </div>
          <div className={s.bCard}>
            <div className={`${s.bIcon} ${s.bIconGold}`}><span style={{ fontWeight: 600, fontStyle: 'italic', fontSize: 18, color: 'var(--v3-gold)' }}>X</span></div>
            <div className={s.bTitle}>Your track record compounds</div>
            <p className={s.bText}>Every settled draw is a permanent receipt you can link in the next promo. Proof travels; promises don&rsquo;t.</p>
          </div>
          <div className={s.bCard}>
            <div className={`${s.bIcon} ${s.bIconGreen}`}><span className={s.mono} style={{ fontSize: 14, color: 'var(--v3-green)' }}>✓</span></div>
            <div className={s.bTitle}>Your inbox goes quiet</div>
            <p className={s.bText}>&ldquo;Who won?&rdquo; &ldquo;Where&rsquo;s the refund?&rdquo; — answered by the chain, in public, not by you at 2am. Disputes end at the receipt.</p>
          </div>
          <div className={s.bCard}>
            <div className={s.bIcon}><span className={s.mono} style={{ fontSize: 10, letterSpacing: '0.05em', color: 'var(--v3-mint)' }}>8.24</span></div>
            <div className={s.bTitle}>Compliance you can show</div>
            <p className={s.bText}>CAP Code 8.24 asks for verifiably random. You link the on-chain record instead of writing assurances — evidence, not paperwork.</p>
          </div>
        </div>
      </section>

      <section id="organisers" className={`${s.wrap} ${s.grid2}`} style={{ paddingBlock: 88 }}>
        <div>
          <p className={s.kicker}>For competition organisers</p>
          <h2 className={s.h2} style={{ marginBottom: 20 }}>Run a draw your community <em className={s.em}>can watch.</em></h2>
          <p className={s.body} style={{ margin: '0 0 28px' }}>
            You bring the prize and the audience; the contract does the careful part — escrow,
            sealing, the draw, the payout, the receipt. Your entrants get proof instead of
            promises, and you get to be the organiser who showed them the whole machine.
          </p>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <Link className={s.btn} href="/organiser">Start a competition</Link>
            <Link className={s.btnGhost} href="/for-organisers">Why organisers switch</Link>
          </div>
        </div>
        <div style={{ display: 'grid', gap: 16 }}>
          <div className={s.orgArt}>
            <div style={{ position: 'absolute', left: '7%', top: '24%', width: '15%', height: '46%', borderRadius: '10px 10px 4px 4px', background: 'linear-gradient(175deg, var(--v3-gold-tint), var(--v3-panel))', border: '1px solid var(--v3-gold-edge)' }} className={s.chip1} />
            <div style={{ position: 'absolute', right: '7%', top: '20%', width: '15%', height: '50%', borderRadius: 4, background: 'linear-gradient(175deg, var(--v3-mint-tint-2), var(--v3-panel))', border: '1px solid var(--v3-edge-2)' }} className={s.chip2}>
              <div style={{ position: 'absolute', inset: '16% 18%', background: 'repeating-linear-gradient(180deg, var(--v3-edge) 0 2px, transparent 2px 10px)' }} />
            </div>
            <div className={s.orgBeam} />
            <div className={s.orgTag} style={{ left: '7%', color: 'var(--v3-gold)' }}>YOU · THE PROMOTER</div>
            <div className={s.orgTag} style={{ right: '7%', color: 'var(--v3-mint)' }}>PROTOCOLX · THE DRAW</div>
          </div>
          <div className={s.feeCard}>
            <div className={s.feeNum}>{fee ?? '—'}</div>
            <div className={s.feeText}>
              {fee !== null
                ? 'of ticket sales — the whole fee. Locked at creation, never raised on you. No listing fee, no subscription.'
                : 'the fee could not be read from chain just now — it is shown live before you sign.'}
            </div>
          </div>
          <div className={s.feeCard}>
            <svg width="34" height="34" viewBox="0 0 34 34" fill="none" style={{ flexShrink: 0 }} aria-hidden="true"><circle cx="17" cy="17" r="14" stroke="var(--v3-gold)" strokeWidth="1.5" /><path d="M11 17l4 4 8-8" stroke="var(--v3-gold)" strokeWidth="1.5" fill="none" /></svg>
            <div className={s.feeText}>Every organiser is a named, registered entity — checked by hand, admitted on chain. Built for CAP Code rule 8.24: verifiably random, re-derivable by anyone.</div>
          </div>
        </div>
      </section>

      <div className={s.stack}>
        <div className={s.stackRow}>
          <span className={s.stackLabel}>BUILT ON</span>
          <a className={s.stackChip} href="https://sui.io"><span className={s.stackKey}>S</span>Sui</a>
          <a className={s.stackChip} href="https://docs.sui.io/guides/developer/advanced/randomness-onchain"><span className={s.stackKey}>R</span>Sui Randomness</a>
          <a className={s.stackChip} href="https://move-language.github.io/move/"><span className={s.stackKey}>M</span>Move</a>
          <a className={s.stackChip} href="https://docs.sui.io/standards/wallet-standard"><span className={s.stackKey}>W</span>Wallet Standard</a>
          <a className={s.stackChip} href="https://suiscan.xyz"><span className={s.stackKey}>↗</span>Suiscan</a>
          <a className={s.stackChip} href="https://projectxprotocol.dev/builders#api"><span className={s.stackKey}>PX</span>ProjectX API</a>
        </div>
      </div>

      <footer className={s.footer}>
        <div className={s.footLive}>
          <span className={s.footLiveTag}><span className={s.dot} style={{ animationDuration: '1.6s' }} />LIVE · SUI MAINNET</span>
          {settledDemo && <span>last settlement · {settledDemo.title}</span>}
          <span className={s.spacer} />
          <a href={CONTRACT_URL}>contract {CONTRACT_SHORT} ↗</a>
        </div>
        <div className={s.footCols}>
          <div className={s.footBrandCol}>
            <div className={s.navBrand} style={{ fontSize: 20, marginBottom: 10 }}>protocol<em>x</em><sup>raffle · on sui</sup></div>
            <p className={s.bText} style={{ maxWidth: '38ch' }}>Draw infrastructure for competition organisers. The winner is chosen on chain, in public, from a list sealed before the draw begins.</p>
          </div>
          <div className={s.footCol}>
            <span className={s.footColHead}>Competitions</span>
            <a href="#open">All competitions</a>
            <Link href="/rules">Competition rules</Link>
            <Link href="/for-organisers">Run a competition</Link>
          </div>
          <div className={s.footCol}>
            <span className={s.footColHead}>Verify</span>
            <a href={CONTRACT_URL}>The draw contract</a>
            <a href="https://suiscan.xyz">Suiscan explorer</a>
          </div>
          <div className={s.footCol}>
            <span className={s.footColHead}>ProjectX Protocol</span>
            <a href="https://projectxprotocol.dev">The protocol</a>
            <a href="https://projectxprotocol.dev/interfaces">All interfaces</a>
          </div>
        </div>
        <div className={s.footLegal}>
          <span>ProtocolX — settled on Sui · Draw software by Northlatch Labs LLC</span>
          <span className={s.spacer} />
          <Link href="/legal/organiser-terms">Organiser Terms</Link>
          <Link href="/legal/participant-terms">Participant Terms</Link>
          <Link href="/legal/privacy">Privacy</Link>
          <Link href="/legal/excluded-jurisdictions">Excluded Jurisdictions</Link>
          <span>© 2026 Northlatch Labs LLC</span>
        </div>
      </footer>
    </div>
  );
}
