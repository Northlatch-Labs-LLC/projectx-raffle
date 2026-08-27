// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import Link from 'next/link';
import { delistedRaffleIds, readAllRaffles, type RaffleSummary } from '../chain/client';
import { serverSuiClient } from '../chain/server';
import { DEPLOYMENT, STATE } from '../chain/deployments';
import { formatMinor } from '../domain/raffle';
import { v3Fonts } from '../v3/fonts';
import { V3Crumbs, V3Footer, V3Nav } from '../v3/Chrome';
import s from '../v3.module.css';

/**
 * The competition catalogue as its own page, per the v3 comp (`Competitions.dc.html`). The home
 * page keeps its bands as the shop window; this is the addressable inventory the nav points at.
 * Every card is a competition read from chain; the two non-chain cards — "next" and "yours goes
 * here" — are invitations and look like invitations, never like records. The ALL / OPEN /
 * SETTLED pills are real filters over the same single read.
 */
export const revalidate = 30;

const TITLE = 'Every ticket on the chain, from the first entry';
const DESCRIPTION =
  'Verifiable prize competitions on Sui mainnet: open competitions taking entries, and settled draws whose full record — sealed list, winning number, payout — anyone can re-derive.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { siteName: 'ProtocolX', locale: 'en_US', type: 'website', title: `${TITLE} — ProtocolX`, description: DESCRIPTION },
  twitter: { card: 'summary_large_image', title: `${TITLE} — ProtocolX`, description: DESCRIPTION },
};

function SettledCard({ r, index }: { r: RaffleSummary; index: number }) {
  return (
    <div className={`${s.compCard} ${s.compCardLive}`}>
      <div className={s.compHead}>
        <span>#{index} · SETTLED DRAW</span>
        <span className={s.settled}><span className={s.dotGreen} />Settled ✓</span>
      </div>
      <div className={`${s.compTitle} ${s.clamp2}`} title={r.title}>{r.title}</div>
      <div className={`${s.compSub} ${s.clamp1}`} title={r.organiserLegalName}>Promoter · {r.organiserLegalName}</div>
      <div className={s.compRows}>
        <div className={s.rRow}><span>Prize</span><span className={`${s.rVal} ${s.clamp2} ${s.wrapAny}`} title={r.prize}>{r.prize}</span></div>
        <div className={s.rRow}><span>Entries</span><span className={`${s.rVal} ${s.mono}`}>{r.sold.toLocaleString()} · fixed at close</span></div>
        {r.winner && (
          <div className={s.rRow}><span>Winner</span><span className={`${s.rVal} ${s.mono} ${s.gold}`}>{r.winner.slice(0, 8)}…{r.winner.slice(-4)}</span></div>
        )}
      </div>
      <div className={s.compFoot}>
        <Link className={s.mono} style={{ fontSize: 13 }} href={`/verify/${r.id}`}>Check this result yourself →</Link>
      </div>
    </div>
  );
}

function OpenCard({ r, index, decimals, symbol }: { r: RaffleSummary; index: number; decimals: number; symbol: string }) {
  return (
    <div className={`${s.compCard} ${s.compCardLive}`}>
      <div className={s.compHead}>
        <span>#{index} · OPEN</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: 'var(--v3-mint)' }}><span className={s.dot} />Taking entries</span>
      </div>
      <div className={`${s.compTitle} ${s.clamp2}`} title={r.title}>{r.title}</div>
      <div className={`${s.compSub} ${s.clamp1}`} title={r.organiserLegalName}>Promoter · {r.organiserLegalName}</div>
      <div className={s.compRows}>
        <div className={s.rRow}><span>Prize</span><span className={`${s.rVal} ${s.clamp2} ${s.wrapAny}`} title={r.prize}>{r.prize}</span></div>
        <div className={s.rRow}><span>Ticket</span><span className={`${s.rVal} ${s.mono}`}>{formatMinor(r.ticketPriceMinor, decimals, symbol)}</span></div>
        <div className={s.rRow}><span>Sold</span><span className={`${s.rVal} ${s.mono}`}>{r.sold.toLocaleString()} / {r.totalTickets.toLocaleString()}</span></div>
      </div>
      <div className={s.compFoot}>
        <Link className={s.btn} style={{ padding: '11px 20px', fontSize: 14 }} href={`/raffle/${r.id}`}>Enter this competition</Link>
      </div>
    </div>
  );
}

function AwaitingCard({ r, index }: { r: RaffleSummary; index: number }) {
  return (
    <div className={`${s.compCard} ${s.compCardLive}`}>
      <div className={s.compHead}>
        <span>#{index} · SALES ENDED</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: 'var(--v3-gold)' }}><span className={s.dotGold} />Awaiting the draw</span>
      </div>
      <div className={`${s.compTitle} ${s.clamp2}`} title={r.title}>{r.title}</div>
      <div className={`${s.compSub} ${s.clamp1}`} title={r.organiserLegalName}>Promoter · {r.organiserLegalName}</div>
      <div className={s.compRows}>
        <div className={s.rRow}><span>Prize</span><span className={`${s.rVal} ${s.clamp2} ${s.wrapAny}`} title={r.prize}>{r.prize}</span></div>
        <div className={s.rRow}><span>Entries</span><span className={`${s.rVal} ${s.mono}`}>{r.sold.toLocaleString()} · fixed at close</span></div>
      </div>
      <div className={s.compFoot}>
        <Link className={s.mono} style={{ fontSize: 13 }} href={`/raffle/${r.id}`}>View this competition →</Link>
      </div>
    </div>
  );
}

function NextCard() {
  return (
    <div className={`${s.compCard} ${s.compCardNext}`}>
      <div style={{ position: 'absolute', right: '-4%', top: '-6%', width: '34%', height: '34%', borderRadius: '50%', background: 'radial-gradient(50% 50% at 50% 50%, var(--v3-gold-tint), transparent 70%)' }} />
      <div className={s.compHead}>
        <span>NEXT</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: 'var(--v3-gold)' }}><span className={s.dotGold} />Being prepared</span>
      </div>
      <div className={s.compTitle}>Next competition</div>
      <div className={s.compSub}>When it opens, every ticket and every step will be on the chain from the first entry.</div>
      <div style={{ display: 'grid', gap: 12, marginBottom: 22 }}>
        <div className={s.shimmer} />
        <div className={s.shimmer} style={{ width: '72%', animationDelay: '0.4s' }} />
        <div className={s.shimmer} style={{ width: '56%', animationDelay: '0.8s' }} />
      </div>
      <div className={s.compFoot}>
        <span className={s.mono} style={{ fontSize: 12, color: 'var(--v3-soft)' }}>OPENS SOON · WATCH THIS SPACE</span>
      </div>
    </div>
  );
}

function YoursCard() {
  return (
    <div className={`${s.compCard} ${s.compCardCta}`}>
      {/* The vault with the entrant dots seated and the winner's centre still open —
          a dashed slot. Yours goes there. */}
      <svg viewBox="0 0 512 512" width="64" height="64" aria-hidden="true" style={{ marginBottom: 12 }}>
        <rect x="64" y="64" width="384" height="384" rx="92" fill="none" stroke="var(--v3-edge-2)" strokeWidth="36" strokeDasharray="46 20" />
        <circle cx="172" cy="172" r="34" fill="var(--v3-mint)" opacity="0.8" />
        <circle cx="340" cy="172" r="34" fill="var(--v3-mint)" opacity="0.8" />
        <circle cx="172" cy="340" r="34" fill="var(--v3-mint)" opacity="0.8" />
        <circle cx="340" cy="340" r="34" fill="var(--v3-mint)" opacity="0.8" />
        <circle cx="256" cy="256" r="54" fill="none" stroke="var(--v3-edge-2)" strokeWidth="8" strokeDasharray="14 10" />
      </svg>
      <div className={s.compTitle} style={{ fontSize: 24, marginBottom: 8 }}>Yours goes here.</div>
      <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--v3-soft)', margin: '0 auto 20px', maxWidth: '30ch' }}>
        Bring the prize and the audience — the contract does the careful part.
      </p>
      <Link className={s.btn} style={{ padding: '11px 20px', fontSize: 14 }} href="/for-organisers">Create your competition</Link>
    </div>
  );
}

export default async function CompetitionsPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { f } = await searchParams;
  const filter = f === 'open' || f === 'settled' ? f : 'all';

  const client = serverSuiClient(revalidate);
  let error: string | null = null;
  let raffles: RaffleSummary[] = [];
  let delisted: ReadonlySet<string> = new Set();
  try {
    const [list, hidden] = await Promise.all([
      readAllRaffles(client, DEPLOYMENT),
      delistedRaffleIds(client, DEPLOYMENT),
    ]);
    raffles = list.raffles;
    delisted = hidden;
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  const renderedAtMs = Date.now();
  const listed = raffles.filter((r) => !delisted.has(r.id));
  const open = listed.filter((r) => r.state === STATE.OPEN && renderedAtMs < r.closesAtMs);
  // Sales ended but the seal or the draw hasn't landed yet — these must not vanish from the
  // catalogue (the home page keeps them for the same reason), and must not sell entries.
  const awaitingDraw = listed.filter(
    (r) => (r.state === STATE.OPEN && renderedAtMs >= r.closesAtMs) || r.state === STATE.CLOSED,
  );
  const settled = listed.filter((r) => r.state === STATE.DRAWN || r.state === STATE.REFUNDING);
  const lastSettlement = settled.find((r) => r.state === STATE.DRAWN)?.title ?? null;

  const showOpen = filter !== 'settled';
  const showSettled = filter !== 'open';

  const pill = (target: 'all' | 'open' | 'settled', label: string) => (
    <Link className={filter === target ? s.filterOn : s.filterOff} href={target === 'all' ? '/competitions' : `/competitions?f=${target}`}>
      {label}
    </Link>
  );

  return (
    <div className={`${s.page} ${v3Fonts}`} style={{ display: 'flex', flexDirection: 'column' }}>
      <V3Nav active="competitions" />
      <V3Crumbs here="competitions" />
      <main id="main" style={{ flex: 1, display: 'flex', flexDirection: 'column', width: '100%' }}>

      <section className={s.wrap} style={{ padding: '48px 32px 32px', width: '100%' }}>
        <p className={s.kicker}>Verifiable prize competitions</p>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24, flexWrap: 'wrap' }}>
          <h1 className={s.h1} style={{ fontSize: 'clamp(34px, 4.5vw, 54px)', margin: 0 }}>
            Every ticket on the chain, <em className={s.em}>from the first entry.</em>
          </h1>
          <div style={{ display: 'flex', gap: 10 }}>
            {pill('all', 'ALL')}
            {pill('open', 'OPEN')}
            {pill('settled', 'SETTLED ✓')}
          </div>
        </div>
      </section>

      {error ? (
        <section className={s.wrap} style={{ paddingBottom: 72, flex: 1, width: '100%' }}>
          <div className={s.panel} style={{ padding: '40px 44px' }}>
            <strong>Could not reach the network</strong>
            <p className={s.body} style={{ margin: '8px 0 0' }}>
              The chain could not be read just now. Nothing is wrong with any competition — this
              page simply cannot show live figures until the connection recovers. Refresh in a
              moment.
            </p>
            <details style={{ marginTop: 10, fontSize: 12, color: 'var(--v3-soft)' }}>
              <summary style={{ cursor: 'pointer' }}>technical detail</summary>
              <span className={s.mono} style={{ fontSize: 11, overflowWrap: 'anywhere' }}>{error}</span>
            </details>
          </div>
        </section>
      ) : (
        <section className={`${s.wrap} ${s.compGrid}`} style={{ paddingBottom: 72, flex: 1, width: '100%' }}>
          {showOpen && open.map((r, i) => (
            <OpenCard key={r.id} r={r} index={i + 1} decimals={DEPLOYMENT.decimals} symbol={DEPLOYMENT.symbol} />
          ))}
          {showOpen && awaitingDraw.map((r, i) => (
            <AwaitingCard key={r.id} r={r} index={open.length + i + 1} />
          ))}
          {showSettled && settled.map((r, i) => (
            <SettledCard key={r.id} r={r} index={i + 1} />
          ))}
          {filter === 'settled' && settled.length === 0 && (
            <div className={`${s.compCard} ${s.compCardLive}`} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div className={s.compTitle} style={{ fontSize: 22, marginBottom: 8 }}>Nothing has settled yet.</div>
              <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--v3-soft)', margin: 0 }}>
                This page shows real draws only — never examples. The first settlement will appear
                here the moment it happens.
              </p>
            </div>
          )}
          {showOpen && open.length === 0 && awaitingDraw.length === 0 && <NextCard />}
          <YoursCard />
        </section>
      )}

      <div className={s.gband} style={{ borderBottom: 'none' }}>
        <div className={s.wrap} style={{ padding: '18px 32px', display: 'flex', gap: 12, alignItems: 'center', fontSize: 13, color: 'var(--v3-soft)' }}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><rect x="2.5" y="6" width="9" height="6.5" rx="1.5" stroke="var(--v3-mint)" strokeWidth="1.2" /><path d="M4.5 6V4.5a2.5 2.5 0 0 1 5 0V6" stroke="var(--v3-mint)" strokeWidth="1.2" fill="none" /></svg>
          <span>Ticket money sits in the contract&rsquo;s escrow until settlement — the organiser never holds the pot.</span>
          <Link href="/rules" style={{ marginLeft: 4 }}>How a draw works →</Link>
        </div>
      </div>

      </main>
      <V3Footer lastSettlement={lastSettlement} />
    </div>
  );
}
