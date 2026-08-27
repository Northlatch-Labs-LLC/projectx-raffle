// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import { SiteHeader } from '../components/SiteHeader';
import { ScrollChoreography } from '../components/ScrollChoreography';
import { SiteFooter } from '../components/SiteFooter';
import {
  AdmissionStepper,
  BypassDiagram,
  GuaranteeGlyphs,
  HeroConvergence,
  RelationshipDiagram,
  RulesComparison,
  TuesdayTimeline,
} from './illustrations';
import { delistedRaffleIds, readAllRaffles, readPlatform, type RaffleSummary } from '../chain/client';
import { serverSuiClient } from '../chain/server';
import { DEPLOYMENT, STATE } from '../chain/deployments';

/**
 * The organiser argument, on a page a search engine can read.
 *
 * `/organiser` is the console: wallet-gated, `noindex`, and absent from the sitemap — correct for a
 * control surface and useless as a front door. An operator looking for a way to prove their draw
 * was not rigged could not find this service unless they already knew it existed, because the only
 * page addressed to them refused to be indexed. This is that page, and nothing on it is gated,
 * interactive or dependent on a wallet.
 *
 * # What it is allowed to say
 *
 * It states what the mechanism does, and stops. It claims no regulatory approval, no endorsement,
 * and — the line this copy will not cross — never that using it makes anyone compliant. Rule 8.24
 * is applied by the reader's counsel to the reader's competition; no supplier can satisfy it on
 * their behalf, and a supplier who says otherwise has written the sentence that ends up in front of
 * a regulator. It names no competitor and disparages nobody: the comparison it draws is with a
 * *method* — a video, a certificate, a screenshot — never with a company.
 *
 * The argument is assembled rather than invented. The claims a live draw cannot support are the
 * ones already made at `app/rules/page.tsx` and `app/page.tsx`, in the same words; the promoter
 * relationship is clauses 1.1 and 1.2 of `content/organiser-terms.md`, unblurred.
 *
 * **Provenance of the regulatory paragraph.** The text of CAP Code rule 8.24 and the point about
 * what the ASA has accepted as evidence came into this repository with the task, not from anything
 * already in it. They are checkable against the published CAP Code and ASA guidance, and they are
 * written here so a reader can check them — but they have not been verified against those sources
 * inside this tree, and the disclaimer beneath them is doing real work.
 *
 * # The one figure on the page is a link
 *
 * No counts, no logos, no testimonials, no ratings — there is nothing to count that this page could
 * honestly claim. What it has instead is a completed draw, read from chain at render, so the
 * closing claim is demonstrated rather than asserted. Where there is no completed draw the link
 * goes to `/results`, which says so in its own words rather than pretending.
 *
 * # Caching
 *
 * Five minutes. The copy is static and the read decides one link, so the window trades a slightly
 * stale choice of which draw to demonstrate against reading the whole competition list on every
 * crawler hit. A newly drawn competition becomes the example within five minutes; until then the
 * previous one is shown, and it is no less real.
 */
export const revalidate = 300;

const TITLE = 'Verifiable draws for prize competition operators';
const DESCRIPTION =
  'CAP Code rule 8.24 asks that winners be selected by a computer process producing verifiably random results, or by an independent person. This service seals the entrant list in one transaction on Sui mainnet and draws the winning number in another, so the result can be re-derived by anyone — your entrants included. You remain the promoter.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    siteName: 'ProtocolX',
    locale: 'en_US',
    type: 'website',
    title: `${TITLE} — ProtocolX`,
    description: DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} — ProtocolX`,
    description: DESCRIPTION,
  },
};

/**
 * A completed draw to point at, or nothing.
 *
 * Newest first, drawn only, and never one ProjectX has withdrawn from its listings — this is a
 * promotional page, and promoting a withdrawn competition is the one thing delisting exists to
 * stop. A failed read returns null and the page links to `/results` instead, which is the same
 * fallback as having no draws at all: in both cases there is no specific record to show, and
 * inventing one would poison every other claim on the page.
 */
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

/**
 * The current platform fee, read from chain, or nothing.
 *
 * This page is where an organiser decides whether to apply, and a page that pitches trust while
 * staying silent on price reads as a page hiding one. The figure is read rather than written into
 * the copy because `set_fee_bps` can change it; a failed read renders the section without a
 * number rather than with a remembered one — the application flow shows the live figure again
 * before anything is signed, so nobody prices a competition off this page alone.
 */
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
  const proofLabel = demo
    ? 'See a completed draw, checked line by line'
    : 'See every draw we have run';

  return (
    <>
      <SiteHeader />
      <ScrollChoreography />
      <main className="home">
        <section className="hero moment" data-reveal>
          <p className="kicker">For competition organisers</p>
          <h1>Your competition. Your licence. A draw the whole room can check.</h1>
          <p className="lede">
            You bring the prize, the audience, and the licence. The contract brings the rest —
            escrowed ticket funds, a sealed entry list, an on-chain draw, and a receipt every
            entrant can re-derive for themselves. You stay the promoter, and local rules stay
            yours to meet; the machinery simply makes meeting them easy to show.
          </p>
          <div className="herocta">
            <a className="go primary" href="/organiser/apply">Apply to run competitions</a>
            <a className="go ghost" href="/results">Every draw we have run</a>
          </div>
          <div className="org-illus org-illus-hero"><HeroConvergence /></div>
        </section>

        <section className="panel rules" data-reveal>
          <p className="label">The rule your draw is measured against</p>
          <h2>The standard you&rsquo;ll exceed.</h2>
          <p>
            <strong>CAP Code rule 8.24</strong> requires that prizes are awarded in accordance with
            the laws of chance and — unless winners are selected by a computer process producing{' '}
            <strong>verifiably random</strong> results — by an independent person, or under the
            supervision of an independent person.
          </p>
          <p>
            Most organisers reach for screenshots. You&rsquo;ll hand your entrants a public
            blockchain record: the sealed list, the random number from Sui&rsquo;s own beacon,
            the settlement — each step re-derivable by anyone, indefinitely. That&rsquo;s not
            just meeting the standard; that&rsquo;s setting one your entrants will start
            expecting everywhere.
          </p>
          <p>
            The contract keeps four promises on your behalf: the entry list is sealed before the
            winner is chosen; the draw runs exactly once; the field closes when entries close;
            and free promotional entries carry precisely the same chance as paid tickets.
          </p>
          <div className="org-illus org-illus-mid"><RulesComparison /></div>
          <p className="muted">
            This page describes a mechanism. It is not legal advice, it claims no approval or
            endorsement from any regulator, and it does not tell you that using this service makes
            your competition compliant — rule 8.24 applies to your competition, and your counsel is
            the one who applies it. The{' '}
            <a href="/legal/organiser-terms">Organiser Terms</a> set out what you warrant as
            promoter.
          </p>
        </section>


        {/* The story block — one raffle, told as a scene. Every image in it is a mechanism. */}
        <section className="defn story" aria-label="How a raffle unfolds">
          <p className="defn-word">a competition, on a Tuesday</p>
          <p className="defn-body">
            Someone creates the competition; the contract snapshots the fee and opens the doors.
            Tickets arrive — a few dozen at first, then hundreds — and every coin goes straight
            into escrow, a pot growing in glass where the whole community can watch it. Free
            entries slip in beside the paid ones, each carrying the same chance. At close, the
            list is sealed and published. Then the number arrives — not from an office, not from
            a hat, but from the chain itself — and lands on ticket 214. The winner is paid in the
            same settlement that names them, before anyone thinks to ask. The receipt stays on
            the chain, where next Tuesday&rsquo;s entrants will find it.
          </p>
          <div className="org-illus org-illus-wide"><TuesdayTimeline /></div>
        </section>

        <section className="band">
          <div className="bandhead">
            <h2>Four things only a contract can prove</h2>
            <p>
              A recorded draw proves a number was read out. A certificate proves somebody was
              willing to sign one. Neither settles any of these, and the contract settles all four
              without being trusted.
            </p>
          </div>
          {/* A div rather than a nested section: the heading for this list is the band's own, and a
              second sectioning element without one of its own reads as an unlabelled block. */}
          <div className="org-illus org-illus-mid"><GuaranteeGlyphs /></div>
          <div className="panel guarantee">
            <ol className="guarantees">
              <li>
                <div>
                <b>The entrant list was final before the winning number existed.</b> Sealing the
                list and drawing the winner are two transactions with two timestamps, and the draw
                reads the sealed list — the contract rejects it unless sealing has already happened.
                An earlier draw is not a rule somebody chose to follow; it is a transaction that
                would have failed.
                </div>
              </li>
              <li>
                <div>
                <b>The draw cannot be re-run.</b> A second attempt is rejected by the contract. Sui
                also refuses any command placed after one that consumed randomness, so
                &ldquo;draw, and cancel it if I lose&rdquo; never executes at all — that one is
                enforced by the network, beneath the contract.
                </div>
              </li>
              <li>
                <div>
                <b>Nothing can be added after the fact.</b> Entries are written to chain as they are
                bought, and at the closing time the list is fixed. The contract refuses an entry
                after close, so a late ticket is not a policy breach, it is a failed transaction.
                </div>
              </li>
              <li>
                <div>
                <b>A free entry weighs exactly what a paid ticket weighs.</b> One free entry is one
                ticket in the same sealed list with the same weight — enforced by the contract
                rather than promised by the promoter, which is the part your free-entry route
                depends on being true.
                </div>
              </li>
            </ol>
          </div>
        </section>

        <section className="inkband">
          <div className="inkband-inner">
            <div className="inkband-copy">
              <p className="kicker">What it costs</p>
              <h2>The fairest deal in the room.</h2>
              <p>
                The rate is snapshotted into your competition at creation, so the fee you launch
                with is the fee you settle with — locked in the contract for the life of that
                draw. No listing fee, no subscription; a competition that raises nothing pays
                nothing. And your entrants are protected the whole way: below the minimum, the
                contract refunds every one of them in full. Their money is safe by construction —
                which makes your next raffle easier to sell than your last.
              </p>
              {feeBps === null && (
                <p className="muted">
                  The current figure could not be read from chain just now. It is shown live on
                  the application page before anything is signed.
                </p>
              )}
            </div>
            <div className="feeproof">
              <p className="fee-num">{feeBps !== null ? `${(feeBps / 100).toFixed(1)}%` : '—'}</p>
              <p className="fee-src">of ticket sales · locked at creation · never raised on you</p>
            </div>
          </div>
        </section>

        <section className="panel">
          <p className="label">The relationship, stated plainly</p>
          <h2>You are the promoter. ProtocolX supplies the draw.</h2>
          <p className="muted">
            You run your competition in your own name, on your own account and at your own risk.
            You are the promoter, sponsor and operator for every legal purpose; you hold the prize
            and you award it. Northlatch Labs LLC licenses the software that records entries,
            selects the winner by on-chain randomness and publishes the result. It does not promote,
            sponsor, operate or administer your competition, does not hold entry fees or prizes, and
            has no ability to select or alter a winner.
          </p>
          <p className="muted">
            That distinction is not decoration and it is not blurred anywhere on this service: your
            competition page names you as the promoter, and the rules generated for it say the same.
            It is set out in full in the <a href="/legal/organiser-terms">Organiser Terms</a>.
          </p>
          <div className="org-illus org-illus-mid"><RelationshipDiagram /></div>
        </section>

        <p className="closer">
          &mdash; the draw itself is performed on the front page and specified in full in{' '}
          <a href="/rules">the rules</a>.
        </p>

        <section className="panel guarantee" data-reveal>
          <p className="label">Two the contract enforces against you</p>
          <h2>The guarantees that protect your entrants also bind you.</h2>
          <ol className="guarantees">
            <li>
              <div>
              <b>Below its minimum, every entrant is refunded in full.</b> The contract holds the
              money until the draw, and a refund is claimed by the entrant directly. Taking the
              float early is not available to you, and a refund cannot be withheld.
              </div>
            </li>
            <li>
              <div>
              <b>The draw does not need you.</b> After your exclusive window closes, anyone may
              trigger it. An absent organiser delays a result; they cannot withhold one — so
              &ldquo;the promoter went quiet&rdquo; stops being something your entrants can fear.
              </div>
            </li>
          </ol>
          <div className="org-illus org-illus-mid"><BypassDiagram /></div>
          <p className="muted">
            Both are written into the same contract as the guarantees above. If either is a problem
            for how you run competitions, this is the wrong service, and it is better to learn that
            from a page than from a draw.
          </p>
        </section>

        <section className="panel steps">
          <p className="label">Admission</p>
          <h2>Every organiser here is a named, registered entity.</h2>
          <ol>
            <li>
              <strong>You apply</strong> — your registered entity, the register you are listed in,
              and the wallet you will create competitions from.
            </li>
            <li>
              <strong>We check</strong> — your entity against the register you named, and the
              licence position for your jurisdiction. Applications are reviewed by hand.
            </li>
            <li>
              <strong>Your address is admitted on chain</strong> — approval writes it to the
              platform&rsquo;s allowlist, a public and permanent record. Until then the contract
              refuses to create a competition, whatever any interface shows.
            </li>
          </ol>
          <div className="org-illus org-illus-step"><AdmissionStepper /></div>
          <p className="muted">
            That is what makes &ldquo;the organiser is the promoter&rdquo; true rather than merely
            written down: there is a named entity behind every competition on this service.
          </p>
        </section>

        <section className="panel orgpitch">
          <div className="orgpitch-copy">
            <p className="label">The part you can check before you decide</p>
            <h2>See it proven, then run yours.</h2>
            <p>
              {demo ? (
                <>
                  Every claim above is visible in a competition this service has already run:{' '}
                  <strong>{demo.title}</strong>, promoted by {demo.organiserLegalName}. Its record
                  shows the transaction that sealed the entrant list, the transaction that drew the
                  winner, the times of both, and every entry in between — read from Sui mainnet,
                  not from our records.
                </>
              ) : (
                <>
                  No competition has been drawn on this service yet, so there is no completed record
                  to show you and this page will not invent one. The results page says exactly that,
                  and it will list the first draw the moment it settles.
                </>
              )}
            </p>
          </div>
          <div className="herocta orgcta">
            <a className="go" href="/organiser/apply">Apply to run competitions</a>
            <a className="go ghost" href={proofHref}>{proofLabel}</a>
          </div>
        </section>

        <SiteFooter />
      </main>
    </>
  );
}
