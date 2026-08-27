// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import { IBM_Plex_Mono, Newsreader, Space_Grotesk } from 'next/font/google';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { delistedRaffleIds, readAllRaffles, readPlatform, type RaffleSummary } from '../chain/client';
import { serverSuiClient } from '../chain/server';
import { DEPLOYMENT, STATE } from '../chain/deployments';
import { Slot } from './Slot';
import {
  AdmissionStepper,
  BypassDiagram,
  GuaranteeGlyphs,
  HeroConvergence,
  ReceiptTablet,
  RelationshipDiagram,
  RulesComparison,
  TuesdayTimeline,
} from './illustrations';
import styles from './pg.module.css';

/**
 * The organiser argument, in the approved "Precision Glass" design.
 *
 * Implements the Claude Design comp `For Organisers - Precision Glass.dc.html` (Owner-directed,
 * 2026-08-27): serif display over the site's night ground, eight art slots, and the argument
 * compressed to what each section can carry beside an image. The comp's own nav and footer were
 * mocks of the site chrome, so the real `SiteHeader`/`SiteFooter` stay; everything between them
 * is the comp.
 *
 * What survives from the previous page unchanged, because it is correctness rather than styling:
 * the metadata; the five-minute revalidate; the live fee read (the comp hard-coded 2.9% — the
 * number here is read from chain, and a failed read renders the section without one); and the
 * completed-draw link chosen from chain at render. The legal posture also survives: this page
 * describes a mechanism, claims no approval, and never says using it makes anyone compliant.
 *
 * Art slots render generated artwork from `public/for-organisers/<id>.*` when present and the
 * section's vector diagram otherwise — see `Slot.tsx`.
 */
export const revalidate = 300;

const serif = Newsreader({ subsets: ['latin'], style: ['normal', 'italic'], weight: ['300', '400', '500'], variable: '--pg-serif' });
const sans = Space_Grotesk({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--pg-sans' });
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--pg-mono' });

const TITLE = 'Verifiable draws for prize competition operators';
const DESCRIPTION =
  'CAP Code rule 8.24 asks that winners be selected by a computer process producing verifiably random results, or by an independent person. This service seals the entrant list in one transaction on Sui mainnet and draws the winning number in another, so the result can be re-derived by anyone — your entrants included. You remain the promoter.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { siteName: 'ProtocolX', locale: 'en_US', type: 'website', title: `${TITLE} — ProtocolX`, description: DESCRIPTION },
  twitter: { card: 'summary_large_image', title: `${TITLE} — ProtocolX`, description: DESCRIPTION },
};

/** Newest drawn, never-delisted competition to point at, or null (see previous revision). */
async function latestDrawn(): Promise<RaffleSummary | null> {
  try {
    const client = serverSuiClient(revalidate);
    const [list, hidden] = await Promise.all([
      readAllRaffles(client, DEPLOYMENT),
      delistedRaffleIds(client, DEPLOYMENT),
    ]);
    return list.raffles.find((r) => r.state === STATE.DRAWN && !hidden.has(r.id)) ?? null;
  } catch {
    return null;
  }
}

/** The live platform fee, or null — the page shows the section without a number rather than a stale one. */
async function currentFeeBps(): Promise<number | null> {
  try {
    const client = serverSuiClient(revalidate);
    const platform = await readPlatform(client, DEPLOYMENT.platformId);
    return platform.feeBps;
  } catch {
    return null;
  }
}

export default async function ForOrganisersPage() {
  const [demo, feeBps] = await Promise.all([latestDrawn(), currentFeeBps()]);
  const proofHref = demo ? `/verify/${demo.id}` : '/results';

  return (
    <>
      <SiteHeader />
      <main className={`${styles.page} ${serif.variable} ${sans.variable} ${mono.variable}`}>

        <header className={styles.wrap} style={{ padding: '56px 32px 40px', textAlign: 'center' }}>
          <p className={styles.kicker} style={{ marginBottom: 18 }}>For competition organisers</p>
          <h1 className={`${styles.serif} ${styles.h1}`} style={{ maxWidth: '20ch', marginInline: 'auto' }}>
            Your competition. Your licence. <em className={styles.accent}>A draw the whole room can check.</em>
          </h1>
          <p className={styles.lede}>
            You bring the prize, the audience, and the licence. The contract brings the rest —
            escrowed funds, a sealed list, an on-chain draw, and a receipt every entrant can
            re-derive for themselves.
          </p>
          <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 48 }}>
            <a className={styles.btnPrimary} href="/organiser/apply">Apply to run competitions</a>
            <a className={styles.btnGhost} href="/results">Every draw we have run</a>
          </div>
          <div style={{ maxWidth: 1024, margin: '0 auto' }}>
            <Slot id="pg-hero" ratio="16/9" alt="Everything both parties bring converges into one verifiable receipt" fallback={<HeroConvergence />} />
          </div>
        </header>

        <section className={`${styles.wrap} ${styles.grid2}`} style={{ paddingBlock: 72 }}>
          <div>
            <p className={styles.kicker}>The rule your draw is measured against</p>
            <h2 className={`${styles.serif} ${styles.h2}`}>The standard <em className={styles.accent}>you&rsquo;ll exceed.</em></h2>
            <p className={styles.body}>
              <strong>CAP Code rule 8.24</strong> asks that winners be chosen by a computer process
              producing <em>verifiably random</em> results — or by an independent person.
            </p>
            <p className={styles.body}>
              Most organisers reach for screenshots. You&rsquo;ll hand your entrants a public
              blockchain record — the sealed list, the number from Sui&rsquo;s own beacon, the
              settlement — each step re-derivable by anyone, indefinitely.
            </p>
            <p className={styles.small}>
              This page describes a mechanism, not legal advice — rule 8.24 applies to your
              competition, and your counsel applies it. The{' '}
              <a href="/legal/organiser-terms">Organiser Terms</a> set out what you warrant as promoter.
            </p>
          </div>
          <Slot id="pg-standard" ratio="3/2" alt="A screenshot floats unanchored; a verifiable draw hangs on two public timestamps" fallback={<RulesComparison />} />
        </section>

        <section className={styles.wrap} style={{ paddingBottom: 72, textAlign: 'center' }}>
          <p className={styles.kicker}>A competition, on a Tuesday</p>
          <h2 className={`${styles.serif} ${styles.h2}`} style={{ margin: '0 auto 32px', maxWidth: '24ch' }}>
            Created. Filled. Sealed. Drawn. <em className={styles.accent}>Remembered.</em>
          </h2>
          <div style={{ maxWidth: 1024, margin: '0 auto 28px' }}>
            <Slot id="pg-timeline" ratio="3/2" alt="A competition from creation to settlement in five stations" fallback={<TuesdayTimeline />} />
          </div>
          <div className={styles.cols5} style={{ maxWidth: 1024, margin: '0 auto' }}>
            <div style={{ display: 'grid', gap: 6 }}>
              <span className={styles.itemNum} style={{ paddingTop: 0 }}>01</span>
              <span style={{ fontSize: 13, lineHeight: 1.5, color: '#b6c3da' }}>Created — the fee is snapshotted, the doors open</span>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              <span className={styles.itemNum} style={{ paddingTop: 0 }}>02</span>
              <span style={{ fontSize: 13, lineHeight: 1.5, color: '#b6c3da' }}>Every coin goes straight into escrow, in glass</span>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              <span className={styles.itemNum} style={{ paddingTop: 0 }}>03</span>
              <span style={{ fontSize: 13, lineHeight: 1.5, color: '#b6c3da' }}>Free entries slip in beside the paid — equal weight</span>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              <span className={`${styles.itemNum} ${styles.gold}`} style={{ paddingTop: 0 }}>04</span>
              <span style={{ fontSize: 13, lineHeight: 1.5, color: '#b6c3da' }}>At close, the list is sealed and published</span>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              <span className={styles.itemNum} style={{ paddingTop: 0 }}>05</span>
              <span style={{ fontSize: 13, lineHeight: 1.5, color: '#b6c3da' }}>The chain picks, pays, and keeps the receipt</span>
            </div>
          </div>
        </section>

        <section className={styles.band}>
          <div className={`${styles.wrap} ${styles.grid2even}`} style={{ paddingBlock: 72 }}>
            <Slot id="pg-guarantees" ratio="4/3" alt="Four guarantees as four objects" fallback={<GuaranteeGlyphs />} />
            <div>
              <h2 className={`${styles.serif} ${styles.h2}`} style={{ marginBottom: 14 }}>
                Four things only a contract <em className={styles.accent}>can prove.</em>
              </h2>
              <p className={styles.small} style={{ fontSize: 15, marginBottom: 26 }}>
                A recorded draw proves a number was read out. A certificate proves somebody signed
                one. The contract settles all four — without being trusted.
              </p>
              <div style={{ display: 'grid', gap: 18 }}>
                <div className={styles.item}><span className={styles.itemNum}>01</span><span><strong>The list was final before the number existed.</strong> An earlier draw isn&rsquo;t a rule someone followed — it&rsquo;s a transaction that would have failed.</span></div>
                <div className={styles.item}><span className={styles.itemNum}>02</span><span><strong>The draw cannot be re-run.</strong> A second attempt is rejected — and &ldquo;draw, cancel if I lose&rdquo; never executes, refused by the network itself.</span></div>
                <div className={styles.item}><span className={`${styles.itemNum} ${styles.gold}`}>03</span><span><strong>Nothing can be added after close.</strong> A late ticket isn&rsquo;t a policy breach; it&rsquo;s a failed transaction.</span></div>
                <div className={styles.item}><span className={`${styles.itemNum} ${styles.green}`}>04</span><span><strong>A free entry weighs what a paid ticket weighs.</strong> Enforced by the contract, not promised by the promoter — the part your free-entry route depends on.</span></div>
              </div>
            </div>
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.grid2rev}`} style={{ paddingBlock: 72 }}>
          <Slot id="pg-roles" ratio="3/2" alt="Two structures, deliberate space, one bright interface between them" fallback={<RelationshipDiagram />} />
          <div>
            <p className={styles.kicker}>The relationship, stated plainly</p>
            <h2 className={`${styles.serif} ${styles.h2}`}>You are the promoter. <em className={styles.accent}>ProtocolX supplies the draw.</em></h2>
            <p className={styles.body}>
              You run your competition in your own name, at your own risk — you hold the prize and
              you award it. Northlatch Labs licenses the software that records entries, selects the
              winner by on-chain randomness and publishes the result. It never holds entry fees or
              prizes, and has no ability to pick or alter a winner.
            </p>
            <p className={styles.small} style={{ fontSize: 14 }}>
              That line is never blurred: your competition page names you as promoter, and the
              generated rules say the same. In full in the{' '}
              <a href="/legal/organiser-terms">Organiser Terms</a>.
            </p>
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.grid2even}`} style={{ paddingBottom: 72 }}>
          <div>
            <p className={styles.kicker}>Two the contract enforces against you</p>
            <h2 className={`${styles.serif} ${styles.h2}`}>The system works even when <em className={styles.accent}>you do nothing.</em></h2>
            <div style={{ display: 'grid', gap: 18, marginBottom: 16 }}>
              <div className={styles.item} style={{ fontSize: 15 }}><span className={`${styles.itemNum} ${styles.green}`}>01</span><span><strong>Below the minimum, every entrant is refunded in full</strong> — claimed directly from the contract. Taking the float early isn&rsquo;t available to you; a refund can&rsquo;t be withheld.</span></div>
              <div className={styles.item} style={{ fontSize: 15 }}><span className={styles.itemNum}>02</span><span><strong>The draw does not need you.</strong> After your window, anyone may trigger it. An absent organiser delays a result — they cannot withhold one.</span></div>
            </div>
            <p className={styles.small}>
              If either is a problem for how you run competitions, this is the wrong service —
              better to learn that from a page than from a draw.
            </p>
          </div>
          <Slot id="pg-bypasses" ratio="4/3" alt="Refunds and the draw both route around a passive organiser" fallback={<BypassDiagram />} />
        </section>

        <section className={styles.bandTop}>
          <div className={styles.wrap} style={{ paddingBlock: 72, textAlign: 'center' }}>
            <p className={styles.kicker}>Admission</p>
            <h2 className={`${styles.serif} ${styles.h2}`} style={{ margin: '0 auto 32px', maxWidth: '26ch' }}>
              Every organiser here is a named, <em className={styles.accent}>registered entity.</em>
            </h2>
            <div style={{ maxWidth: 980, margin: '0 auto 28px' }}>
              <Slot id="pg-admission" ratio="3/2" alt="Apply, be checked, be admitted on chain" fallback={<AdmissionStepper />} />
            </div>
            <div className={styles.cols3} style={{ maxWidth: 980, margin: '0 auto' }}>
              <div style={{ display: 'grid', gap: 8 }}>
                <span className={styles.itemNum} style={{ paddingTop: 0 }}>01 · You apply</span>
                <span style={{ fontSize: 14, lineHeight: 1.55, color: '#b6c3da' }}>Your registered entity, the register you&rsquo;re listed in, and the wallet you&rsquo;ll create competitions from.</span>
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                <span className={`${styles.itemNum} ${styles.green}`} style={{ paddingTop: 0 }}>02 · We check</span>
                <span style={{ fontSize: 14, lineHeight: 1.55, color: '#b6c3da' }}>Your entity against the register, and the licence position for your jurisdiction. Reviewed by hand.</span>
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                <span className={`${styles.itemNum} ${styles.gold}`} style={{ paddingTop: 0 }}>03 · Admitted on chain</span>
                <span style={{ fontSize: 14, lineHeight: 1.55, color: '#b6c3da' }}>Approval writes your address to the platform&rsquo;s allowlist — public and permanent. Until then, the contract refuses.</span>
              </div>
            </div>
          </div>
        </section>

        <section id="receipt" className={`${styles.wrap} ${styles.grid2even}`} style={{ paddingBlock: 80 }}>
          <div>
            <p className={styles.kicker}>The part you can check before you decide</p>
            <h2 className={`${styles.serif} ${styles.h2}`}>See it proven, <em className={styles.accent}>then run yours.</em></h2>
            <p className={styles.body} style={{ marginBottom: 12 }}>
              {demo ? (
                <>
                  Every claim on this page is visible in a draw this service has already run —{' '}
                  <strong>{demo.title}</strong>, promoted by {demo.organiserLegalName}. The sealing
                  transaction, the draw transaction, the times of both, every entry in between —
                  read from Sui mainnet, not from our records.
                </>
              ) : (
                <>
                  No competition has been drawn on this service yet, so there is no completed
                  record to show you and this page will not invent one. The results page says
                  exactly that, and it will list the first draw the moment it settles.
                </>
              )}
            </p>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', margin: '22px 0 28px', background: 'rgba(20,31,49,.7)', border: '1px solid rgba(126,162,236,.16)', borderRadius: 12, padding: '18px 22px' }}>
              <div className={styles.serif} style={{ fontSize: 38, color: '#7ea2ec', fontVariantNumeric: 'tabular-nums' }}>
                {feeBps !== null ? `${(feeBps / 100).toFixed(1)}%` : '—'}
              </div>
              <div style={{ fontSize: 13, color: '#8fa1bd', lineHeight: 1.5 }}>
                of ticket sales — the whole fee, snapshotted at creation, never raised on you. No
                listing fee, no subscription; a competition that raises nothing pays nothing.
                {feeBps === null && ' The current figure could not be read from chain just now; it is shown live on the application page before anything is signed.'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              <a className={styles.btnPrimary} href="/organiser/apply">Apply to run competitions</a>
              <a className={styles.btnGhost} href={proofHref}>A completed draw, line by line</a>
            </div>
          </div>
          <Slot id="pg-receipt" ratio="4/3" alt="The receipt as a single precious artifact" fallback={<ReceiptTablet />} />
        </section>

      </main>
      <SiteFooter />
    </>
  );
}
