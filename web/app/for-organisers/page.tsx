// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import Link from 'next/link';
import { delistedRaffleIds, readAllRaffles, readPlatform, type RaffleSummary } from '../chain/client';
import { serverSuiClient } from '../chain/server';
import { DEPLOYMENT, STATE } from '../chain/deployments';
import { v3Fonts } from '../v3/fonts';
import { V3Crumbs, V3Footer, V3Nav } from '../v3/Chrome';
import s from '../v3.module.css';

/**
 * The organiser argument in the v3 costume, per the approved comp `Organiser.dc.html`
 * (Owner-directed 2026-08-27; it supersedes the Precision Glass revision, whose implementation
 * remains in this directory for reuse). The legal posture survives every redesign: this page
 * describes a mechanism, claims no approval, and never says using it makes anyone compliant.
 * The fee is read from chain — the comp's 2.9% is replaced by the live figure — and the
 * completed-draw link is chosen from chain at render.
 */
export const revalidate = 300;

const TITLE = 'Verifiable draws for prize competition operators';
const DESCRIPTION =
  'CAP Code rule 8.24 asks that winners be selected by a computer process producing verifiably random results, or by an independent person. This service seals the entrant list in one transaction on Sui mainnet and draws the winning number in another, so the result can be re-derived by anyone — your entrants included. You remain the promoter.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { siteName: 'ProtocolX', locale: 'en_US', type: 'website', title: `${TITLE} — ProtocolX`, description: DESCRIPTION },
  twitter: { card: 'summary_large_image', title: `${TITLE} — ProtocolX`, description: DESCRIPTION },
};

async function loadChain(): Promise<{ demo: RaffleSummary | null; feeBps: number | null }> {
  try {
    const client = serverSuiClient(revalidate);
    const [list, hidden, platform] = await Promise.all([
      readAllRaffles(client, DEPLOYMENT),
      delistedRaffleIds(client, DEPLOYMENT),
      readPlatform(client, DEPLOYMENT.platformId).catch(() => null),
    ]);
    const demo = list.raffles.find((r) => r.state === STATE.DRAWN && !hidden.has(r.id)) ?? null;
    return { demo, feeBps: platform ? platform.feeBps : null };
  } catch {
    return { demo: null, feeBps: null };
  }
}

export default async function ForOrganisersPage() {
  const { demo, feeBps } = await loadChain();
  const fee = feeBps !== null ? `${(feeBps / 100).toFixed(1)}%` : null;
  const proofHref = demo ? `/verify/${demo.id}` : '/results';

  return (
    <div className={`${s.page} ${v3Fonts}`}>
      <V3Nav active="organiser" />
      <V3Crumbs here="organiser" />

      <header className={s.wrap} style={{ padding: '52px 32px 56px', textAlign: 'center' }}>
        <p className={s.kicker} style={{ marginBottom: 18 }}>For competition organisers</p>
        <h1 className={s.h1} style={{ fontSize: 'clamp(34px, 4.7vw, 56px)', margin: '0 auto 22px', maxWidth: '22ch' }}>
          Your competition. Your licence. <em className={s.em}>A draw the whole room can check.</em>
        </h1>
        <p className={s.body} style={{ fontSize: 17, margin: '0 auto 32px', maxWidth: '62ch' }}>
          You bring the prize, the audience, and the licence. The contract brings the rest —
          escrowed funds, a sealed list, an on-chain draw, and a receipt every entrant can
          re-derive. You stay the promoter; the machinery makes meeting your rules easy to show.
        </p>
        <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
          <a className={s.btn} href="#apply">Apply to run competitions</a>
          <Link className={s.btnGhost} href="/results">Every draw we have run</Link>
        </div>
      </header>

      <div className={s.stats}>
        <div className={s.stat}>
          <div className={s.statNumMint}>{fee ?? '—'}</div>
          <div className={s.statLabel}>
            {fee !== null
              ? 'the whole fee · locked at creation · never raised on you'
              : 'the fee could not be read from chain just now — it is shown live before you sign'}
          </div>
        </div>
        <div className={s.stat}><div className={s.statNum}>$0</div><div className={s.statLabel}>listing fee, subscription — a draw that raises nothing pays nothing</div></div>
        <div className={s.stat}><div className={s.statNum} style={{ color: 'var(--v3-gold)' }}>8.24</div><div className={s.statLabel}>the CAP Code rule your draw will exceed — verifiably random, re-derivable</div></div>
      </div>

      <section className={`${s.wrap} ${s.grid2even}`} style={{ paddingBlock: 80 }}>
        <div>
          <p className={s.kicker}>The rule your draw is measured against</p>
          <h2 className={s.h2} style={{ marginBottom: 18 }}>The standard <em className={s.em}>you&rsquo;ll exceed.</em></h2>
          <p className={s.body} style={{ margin: '0 0 16px' }}>
            <strong>CAP Code rule 8.24</strong> asks that winners be chosen by a computer process
            producing <em>verifiably random</em> results — or by an independent person. Most
            organisers reach for screenshots. You&rsquo;ll hand your entrants a public blockchain
            record, re-derivable by anyone, indefinitely.
          </p>
          <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--v3-soft)', margin: 0 }}>
            This page describes a mechanism, not legal advice — rule 8.24 applies to your
            competition, and your counsel applies it. The{' '}
            <Link href="/legal/organiser-terms">Organiser Terms</Link> set out what you warrant as promoter.
          </p>
        </div>
        <div className={s.panel} style={{ aspectRatio: '3/2', position: 'relative', overflow: 'hidden' }}>
          <div className={s.chip2} style={{ left: '8%', right: 'auto', top: '26%', width: '18%', height: '40%', borderRadius: 6, background: 'linear-gradient(170deg, var(--v3-ghost), var(--v3-raise-3))', border: '1px solid var(--v3-ghost)', transform: 'rotate(-9deg)', opacity: 0.5 }}>
            <div style={{ position: 'absolute', inset: '18% 16%', background: 'repeating-linear-gradient(180deg, var(--v3-ghost) 0 3px, transparent 3px 12px)' }} />
          </div>
          <div className={s.mono} style={{ position: 'absolute', left: '10%', bottom: '9%', fontSize: 10, letterSpacing: '0.18em', color: 'var(--v3-soft)', opacity: 0.6 }}>SCREENSHOT</div>
          <div style={{ position: 'absolute', left: '34%', right: '6%', top: '74%', height: 2, background: 'linear-gradient(90deg, var(--v3-mint-tint), var(--v3-mint), var(--v3-mint-tint))' }} />
          <div className={s.dotGreen} style={{ position: 'absolute', left: '44%', top: '74%', width: 10, height: 10, background: 'var(--v3-mint)', transform: 'translateY(-4px)' }} />
          <div className={s.dotGreen} style={{ position: 'absolute', left: '78%', top: '74%', width: 10, height: 10, background: 'var(--v3-mint)', transform: 'translateY(-4px)', animationDelay: '1.5s' }} />
          <div style={{ position: 'absolute', left: '42%', top: '14%', width: '40%', height: '56%', borderRadius: 12, background: 'linear-gradient(175deg, var(--v3-mint-tint-2), var(--v3-panel))', border: '1px solid var(--v3-edge)' }}>
            <div style={{ position: 'absolute', inset: '14% 12%', background: 'repeating-linear-gradient(180deg, var(--v3-edge) 0 2px, transparent 2px 13px)', opacity: 0.75 }} />
            <div style={{ position: 'absolute', left: '18%', bottom: -9, width: '14%', height: 8, borderRadius: 2, background: 'var(--v3-gold)' }} />
            <div style={{ position: 'absolute', right: '18%', bottom: -9, width: '14%', height: 8, borderRadius: 2, background: 'var(--v3-gold)' }} />
          </div>
          <div className={s.mono} style={{ position: 'absolute', left: '46%', bottom: '9%', fontSize: 10, letterSpacing: '0.18em', color: 'var(--v3-mint)' }}>PROTOCOLX ON-CHAIN RECORD ✓</div>
        </div>
      </section>

      <section className={s.gband}>
        <div className={`${s.wrap} ${s.grid2even}`} style={{ paddingBlock: 72 }}>
          <div>
            <p className={s.kicker}>Two the contract enforces against you</p>
            <h2 className={s.h2} style={{ fontSize: 38, marginBottom: 18 }}>The system works even when <em className={s.em}>you do nothing.</em></h2>
            <div style={{ display: 'grid', gap: 18, marginBottom: 16 }}>
              <div className={s.item} style={{ fontSize: 15 }}><span className={`${s.itemNum} ${s.green}`}>01</span><span><strong>Below the minimum, every entrant is refunded in full</strong> — claimed directly from the contract. Taking the float early isn&rsquo;t available to you; a refund can&rsquo;t be withheld.</span></div>
              <div className={s.item} style={{ fontSize: 15 }}><span className={s.itemNum}>02</span><span><strong>The draw does not need you.</strong> After your window, anyone may trigger it. An absent organiser delays a result — they cannot withhold one.</span></div>
            </div>
            <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--v3-soft)', margin: 0 }}>
              Both are written into the same contract as the guarantees your entrants get. If
              either is a problem for how you run competitions, this is the wrong service — better
              to learn that from a page than from a draw.
            </p>
          </div>
          <div className={s.panel} style={{ aspectRatio: '4/3', position: 'relative', overflow: 'hidden' }}>
            <div className={s.mono} style={{ position: 'absolute', left: '6%', top: '5%', fontSize: 10, letterSpacing: '0.16em', color: 'var(--v3-green)' }}>01 · BELOW MINIMUM — EVERY ENTRANT REFUNDED</div>
            <div className={s.mono} style={{ position: 'absolute', left: '8%', top: '22%', width: '15%', height: '20%', borderRadius: 8, border: '1px solid var(--v3-gold-edge)', background: 'var(--v3-raise-3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, letterSpacing: '0.12em', color: 'var(--v3-gold)' }}>ORGANISER</div>
            <div style={{ position: 'absolute', left: '23%', top: '31%', width: '8%', height: 2, background: 'repeating-linear-gradient(90deg, var(--v3-gold-edge) 0 5px, transparent 5px 10px)' }} />
            <div style={{ position: 'absolute', left: '30.5%', top: '26%', width: 2, height: '12%', background: 'var(--v3-gold)' }} />
            <div className={s.mono} style={{ position: 'absolute', left: '32%', top: '28%', fontSize: 11, color: 'var(--v3-gold)' }}>✕</div>
            <div className={s.mono} style={{ position: 'absolute', left: '8%', top: '44%', fontSize: 9, letterSpacing: '0.08em', color: 'var(--v3-gold)', opacity: 0.75 }}>no path to the pot</div>
            <div className={`${s.chip1} ${s.mono}`} style={{ left: '38%', top: '16%', width: '16%', height: '26%', borderRadius: 10, border: '1px solid var(--v3-edge)', background: 'linear-gradient(175deg, var(--v3-mint-tint-2), var(--v3-panel))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, letterSpacing: '0.12em', color: 'var(--v3-mint)', opacity: 1 }}>ESCROW</div>
            {[22, 29, 36].map((top, i) => (
              <div key={top} style={{ position: 'absolute', left: '54%', top: `${top}%`, width: '28%', height: 2, background: 'repeating-linear-gradient(90deg, var(--v3-green) 0 6px, transparent 6px 12px)', opacity: 0.7, animationDelay: `${i * 0.5}s` }} />
            ))}
            {[19.5, 26.5, 33.5].map((top) => (
              <div key={top} style={{ position: 'absolute', left: '83.5%', top: `${top}%`, width: 10, height: 10, borderRadius: '50%', background: 'var(--v3-green)' }} />
            ))}
            <div className={s.mono} style={{ position: 'absolute', left: '87.5%', top: '26%', fontSize: 9, letterSpacing: '0.1em', color: 'var(--v3-green)', writingMode: 'vertical-rl', opacity: 0.8 }}>ENTRANTS</div>
            <div style={{ position: 'absolute', left: '6%', right: '6%', top: '50%', height: 1, background: 'var(--v3-line)' }} />
            <div className={s.mono} style={{ position: 'absolute', left: '6%', top: '55%', fontSize: 10, letterSpacing: '0.16em', color: 'var(--v3-mint)' }}>02 · AFTER THE WINDOW — ANYONE CAN TRIGGER THE DRAW</div>
            <div style={{ position: 'absolute', left: '8%', right: '30%', top: '76%', height: 3, borderRadius: 2, background: 'linear-gradient(90deg, var(--v3-gold) 0 44%, var(--v3-mint) 44%)' }} />
            <div className={s.mono} style={{ position: 'absolute', left: '8%', top: '81%', fontSize: 9, letterSpacing: '0.12em', color: 'var(--v3-gold)', opacity: 0.8 }}>ORGANISER WINDOW</div>
            <div className={s.mono} style={{ position: 'absolute', left: '38%', top: '81%', fontSize: 9, letterSpacing: '0.12em', color: 'var(--v3-mint)' }}>OPEN · ANYONE</div>
            <div className={s.mono} style={{ position: 'absolute', left: '19%', top: '64.5%', fontSize: 9, color: 'var(--v3-soft)', opacity: 0.7 }}>absent · delays only</div>
            <div className={s.dotGreen} style={{ position: 'absolute', left: '52%', top: '65%', width: 11, height: 11, background: 'var(--v3-mint)' }} />
            <div className={`${s.chip2} ${s.display}`} style={{ left: '74%', right: 'auto', top: '62%', width: '14%', height: '24%', borderRadius: 8, border: '1px solid var(--v3-edge)', background: 'linear-gradient(175deg, var(--v3-mint-tint-2), var(--v3-panel))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontStyle: 'italic', fontSize: 24, color: 'var(--v3-mint)', opacity: 1 }}>X</div>
          </div>
        </div>
      </section>

      <section id="apply" className={s.wrap} style={{ paddingBlock: 80 }}>
        <div style={{ textAlign: 'center', marginBottom: 40 }}>
          <p className={s.kicker}>Admission</p>
          <h2 className={s.h2} style={{ margin: '0 auto', maxWidth: '26ch' }}>
            Every organiser here is a named, <em className={s.em}>registered entity.</em>
          </h2>
        </div>
        <div className={s.cards3} style={{ marginBottom: 36 }}>
          <div className={s.bCard} style={{ padding: 26 }}>
            <div className={s.mono} style={{ fontSize: 12, letterSpacing: '0.14em', color: 'var(--v3-mint)', marginBottom: 12 }}>01 · YOU APPLY</div>
            <p className={s.bText} style={{ fontSize: 14 }}>Your registered entity, the register you&rsquo;re listed in, and the wallet you&rsquo;ll create competitions from.</p>
          </div>
          <div className={s.bCard} style={{ padding: 26, borderColor: 'rgba(76, 187, 138, 0.25)' }}>
            <div className={s.mono} style={{ fontSize: 12, letterSpacing: '0.14em', color: 'var(--v3-green)', marginBottom: 12 }}>02 · WE CHECK · BY HAND</div>
            <p className={s.bText} style={{ fontSize: 14 }}>Your entity against the register you named, and the licence position for your jurisdiction. Reviewed by hand.</p>
          </div>
          <div className={s.bCard} style={{ padding: 26, borderColor: 'var(--v3-gold-edge)' }}>
            <div className={s.mono} style={{ fontSize: 12, letterSpacing: '0.14em', color: 'var(--v3-gold)', marginBottom: 12 }}>03 · ADMITTED ON CHAIN</div>
            <p className={s.bText} style={{ fontSize: 14 }}>Approval writes your address to the platform&rsquo;s allowlist — public and permanent. Until then, the contract refuses to create a competition.</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link className={s.btn} style={{ padding: '14px 28px' }} href="/organiser/apply">Apply to run competitions</Link>
          <Link className={s.btnGhost} style={{ padding: '13px 28px' }} href={proofHref}>See a completed draw, line by line</Link>
        </div>
      </section>

      <V3Footer lastSettlement={demo?.title ?? null} />
    </div>
  );
}
