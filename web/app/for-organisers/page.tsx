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
      <main id="main">

      <header className={s.wrap} style={{ padding: '52px 32px 56px', textAlign: 'center' }}>
        <p className={s.kicker} style={{ marginBottom: 18 }}>For competition organisers</p>
        <h1 className={s.h1} style={{ fontSize: 'clamp(34px, 4.7vw, 56px)', margin: '0 auto 22px', maxWidth: '22ch' }}>
          Your competition. Your rules. <em className={s.em}>A draw the whole room can check.</em>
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
        <div className={s.stat}><div className={s.statNum}>0</div><div className={s.statLabel}>listing fees, subscriptions — a draw that raises nothing pays nothing</div></div>
        <div className={s.stat}><div className={s.statNum} style={{ color: 'var(--v3-gold)' }}>8.24</div><div className={s.statLabel}>rule 8.24 of the UK&rsquo;s CAP Code — the standard your draw is measured against</div></div>
      </div>

      <section className={`${s.wrap} ${s.grid2even}`} style={{ paddingBlock: 80 }}>
        <div>
          <p className={s.kicker}>The rule your draw is measured against</p>
          <h2 className={s.h2} style={{ marginBottom: 18 }}>Evidence, <em className={s.em}>not screenshots.</em></h2>
          <p className={s.body} style={{ margin: '0 0 16px' }}>
            <strong>Rule 8.24 of the UK&rsquo;s CAP Code</strong> — the advertising rules for prize promotions — asks that winners be chosen by a computer process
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
          {/* Vector: the screenshot era against the on-chain record. */}
          <svg viewBox="0 0 300 200" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden="true">
            <g transform="rotate(-9 52 90)" opacity={0.55}>
              <rect x={24} y={52} width={56} height={76} rx={6} fill="var(--v3-raise-3)" stroke="var(--v3-ghost)" />
              {[66, 78, 90, 102, 114].map((y) => (
                <line key={y} x1={32} y1={y} x2={72} y2={y} stroke="var(--v3-ghost)" strokeWidth="3" strokeLinecap="round" />
              ))}
            </g>
            <text x={30} y={182} fontSize={10} letterSpacing={2} fill="var(--v3-soft)" opacity={0.6} style={{ fontFamily: "var(--v3-mono), monospace" }}>SCREENSHOT</text>
            <line x1={100} y1={148} x2={282} y2={148} stroke="var(--v3-mint)" strokeWidth="2" strokeLinecap="round" opacity={0.7} />
            <circle cx={132} cy={148} r={5} fill="var(--v3-mint)" />
            <circle cx={234} cy={148} r={5} fill="var(--v3-green)" />
            <rect x={126} y={28} width={120} height={112} rx={12} fill="var(--v3-mint-tint-2)" stroke="var(--v3-edge)" />
            {/* the seal bar closes the record over its top edge */}
            <rect x={166} y={21} width={40} height={13} rx={6.5} fill="var(--v3-gold)" />
            {[54, 70, 86, 102].map((y) => (
              <line key={y} x1={142} y1={y} x2={230} y2={y} stroke="var(--v3-edge)" strokeWidth="2" strokeLinecap="round" opacity={0.75} />
            ))}
            {/* the entrants and the winner — the mark's own row, as the record's stamp */}
            <circle cx={156} cy={124} r={6} fill="var(--v3-mint)" />
            <circle cx={176} cy={124} r={6} fill="var(--v3-mint)" />
            <circle cx={216} cy={124} r={6} fill="var(--v3-mint)" />
            <circle cx={236} cy={124} r={6} fill="var(--v3-mint)" />
            <circle cx={196} cy={124} r={8.5} fill="var(--v3-gold)" />
            <text x={138} y={182} fontSize={10} letterSpacing={2} fill="var(--v3-mint)" style={{ fontFamily: "var(--v3-mono), monospace" }}>PROTOCOLX ON-CHAIN RECORD ✓</text>
          </svg>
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
            {/* Vector: no path to the pot; the draw needs no one. */}
            <svg viewBox="0 0 400 300" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} aria-hidden="true">
              <text x={24} y={26} fontSize={10} letterSpacing={1.6} fill="var(--v3-green)" style={{ fontFamily: "var(--v3-mono), monospace" }}>01 · BELOW MINIMUM — EVERY ENTRANT REFUNDED</text>
              <rect x={28} y={56} width={64} height={44} rx={8} fill="var(--v3-raise-3)" stroke="var(--v3-gold-edge)" />
              <text x={60} y={82} textAnchor="middle" fontSize={9} letterSpacing={1.2} fill="var(--v3-gold)" style={{ fontFamily: "var(--v3-mono), monospace" }}>ORGANISER</text>
              <line x1={92} y1={78} x2={126} y2={78} stroke="var(--v3-gold-edge)" strokeWidth="2" strokeDasharray="5 5" />
              <line x1={126} y1={64} x2={126} y2={92} stroke="var(--v3-gold)" strokeWidth="2.5" />
              <text x={134} y={83} fontSize={12} fill="var(--v3-gold)" style={{ fontFamily: "var(--v3-mono), monospace" }}>✕</text>
              <text x={28} y={118} fontSize={9} fill="var(--v3-gold)" opacity={0.8} style={{ fontFamily: "var(--v3-mono), monospace" }}>no path to the pot</text>
              <g transform="translate(194 74) scale(0.115) translate(-256 -256)">
                <rect x="64" y="64" width="384" height="384" rx="92" fill="var(--v3-mint-tint)" stroke="var(--v3-mint)" strokeWidth="36" />
                <circle cx="172" cy="172" r="34" fill="var(--v3-mint)" />
                <circle cx="340" cy="172" r="34" fill="var(--v3-mint)" />
                <circle cx="172" cy="340" r="34" fill="var(--v3-mint)" />
                <circle cx="340" cy="340" r="34" fill="var(--v3-mint)" />
                <circle cx="256" cy="256" r="54" fill="var(--v3-green)" />
              </g>
              <text x={194} y={118} textAnchor="middle" fontSize={9} letterSpacing={1.2} fill="var(--v3-mint)" style={{ fontFamily: "var(--v3-mono), monospace" }}>ESCROW · THE VAULT</text>
              {[58, 78, 98].map((y) => (
                <g key={y}>
                  <line x1={230} y1={y} x2={330} y2={y} stroke="var(--v3-green)" strokeWidth="2" strokeDasharray="6 6" opacity={0.7} />
                  <circle cx={340} cy={y} r={5} fill="var(--v3-green)" />
                </g>
              ))}
              <text x={356} y={98} fontSize={9} letterSpacing={1} fill="var(--v3-green)" opacity={0.85} transform="rotate(90 356 62)" style={{ fontFamily: "var(--v3-mono), monospace" }}>ENTRANTS</text>
              <line x1={24} y1={150} x2={376} y2={150} stroke="var(--v3-line)" strokeWidth="1" />
              <text x={24} y={176} fontSize={10} letterSpacing={1.6} fill="var(--v3-mint)" style={{ fontFamily: "var(--v3-mono), monospace" }}>02 · AFTER THE WINDOW — ANYONE CAN TRIGGER THE DRAW</text>
              <rect x={28} y={222} width={110} height={5} rx={2.5} fill="var(--v3-gold)" />
              <rect x={138} y={222} width={140} height={5} rx={2.5} fill="var(--v3-mint)" />
              <circle cx={206} cy={198} r={5.5} fill="var(--v3-mint)" />
              <text x={28} y={244} fontSize={9} letterSpacing={1.2} fill="var(--v3-gold)" opacity={0.85} style={{ fontFamily: "var(--v3-mono), monospace" }}>ORGANISER WINDOW</text>
              <text x={148} y={244} fontSize={9} letterSpacing={1.2} fill="var(--v3-mint)" style={{ fontFamily: "var(--v3-mono), monospace" }}>OPEN · ANYONE</text>
              <text x={72} y={200} fontSize={9} fill="var(--v3-soft)" opacity={0.75} style={{ fontFamily: "var(--v3-mono), monospace" }}>absent · delays only</text>
              <g transform="translate(322 214) scale(0.11) translate(-256 -256)">
                <rect x="64" y="64" width="384" height="384" rx="92" fill="none" stroke="var(--v3-brand-vault)" strokeWidth="36" />
                <rect x="196" y="28" width="120" height="40" rx="20" fill="var(--v3-brand-seal)" />
                <circle cx="172" cy="172" r="34" fill="var(--v3-brand-vault)" />
                <circle cx="340" cy="172" r="34" fill="var(--v3-brand-vault)" />
                <circle cx="172" cy="340" r="34" fill="var(--v3-brand-vault)" />
                <circle cx="340" cy="340" r="34" fill="var(--v3-brand-vault)" />
                <circle cx="256" cy="256" r="54" fill="var(--v3-brand-seal)" />
              </g>
            </svg>
          </div>
        </div>
      </section>

      <section className={s.wrap} style={{ paddingBlock: 8 }}>
        <div className={s.panel} style={{ padding: '34px 40px' }}>
          <p className={s.kicker} style={{ marginBottom: 14 }}>What your entrants need</p>
          <p className={s.body} style={{ margin: '0 auto 14px', maxWidth: '72ch' }}>
            Entries are paid in SUI, the coin of the chain the draw runs on, from a Sui wallet —
            so a first-time entrant needs three things: a wallet app, a little SUI from an
            exchange, and the answer to your competition&rsquo;s question. Wallets are free and
            take minutes; your competition page walks entrants through it. Every paid competition
            also carries the free entry route its rules describe, at equal weight.
          </p>
          <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--v3-soft)', margin: 0 }}>
            If your audience is not crypto-native, plan for this in your promotion — the proof
            your entrants get is what they are learning the wallet for.
          </p>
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
        <div className={s.panel} style={{ padding: '28px 34px', maxWidth: 760, margin: '0 auto 36px' }}>
          <p className={s.kicker} style={{ marginBottom: 12 }}>What it costs you — all of it</p>
          <div style={{ display: 'grid', gap: 10, fontSize: 14.5, lineHeight: 1.55, color: 'var(--v3-body)' }}>
            <div className={s.item}><span className={s.itemNum}>01</span><span>The fee shown live above — locked into your competition at creation, and claimed from escrow on its own transaction after the draw, never before it. Nothing else: no listing fee, no subscription.</span></div>
            <div className={s.item}><span className={s.itemNum}>02</span><span>Your legal name and contact are published on every competition you run — entrants must be able to see whose promise the prize is.</span></div>
            <div className={s.item}><span className={s.itemNum}>03</span><span>The refund rule and the anyone-can-trigger draw are enforced against you by the same contract that protects your entrants.</span></div>
            <div className={s.item}><span className={s.itemNum}>04</span><span>Applications are reviewed by hand by Northlatch Labs LLC, the operator named in the terms — you hear the outcome by email.</span></div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link className={s.btn} style={{ padding: '14px 28px' }} href="/organiser/apply">Apply to run competitions</Link>
          <Link className={s.btnGhost} style={{ padding: '13px 28px' }} href={proofHref}>See a completed draw, line by line</Link>
        </div>
      </section>

      </main>
      <V3Footer lastSettlement={demo?.title ?? null} />
    </div>
  );
}
