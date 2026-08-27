// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import { V3Footer, V3Nav } from '../../v3/Chrome';
import { v3Fonts } from '../../v3/fonts';
import v3s from '../../v3.module.css';
import { EscrowRail } from '../../components/EscrowRail';

/**
 * The comparison page, because switching intent lives on comparison pages.
 *
 * The honesty is the strategy: the page opens with what bots do well, because a reader who runs
 * one knows their tool and dismisses a page that pretends it is worthless. The argument is not
 * that bots are bad — it is that a bot cannot hold money, cannot sell tickets, and cannot prove
 * its draw, and those are the three things a paid raffle is made of.
 *
 * No competitor is named beyond the category. Naming a specific bot invites a feature-by-feature
 * fight this page cannot referee honestly; the category claim — off-chain draw, no escrow — is
 * true of the whole class and checkable by the reader against whatever bot they run.
 */
const TITLE = 'Discord giveaway bot alternative for crypto';
const DESCRIPTION =
  'Giveaway bots pick winners off-chain and hold nothing in escrow. How on-chain raffles fix trust, ticket sales, and refunds — and what bots still do better.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: './' },
  openGraph: { title: `${TITLE} — ProtocolX`, description: DESCRIPTION, type: 'article' },
};

const FAQ = [
  {
    q: 'Can a Discord bot hold ticket money in escrow?',
    a: 'No. Giveaway bots select winners but never custody funds; any paid raffle run through one depends on the organiser holding the pot. On protocolx.io the ticket money sits in the contract until the draw settles or refunds.',
  },
  {
    q: 'Are bot draws verifiable?',
    a: 'A bot draw runs on a server you cannot inspect, announced by an account you have to trust. An on-chain draw is a public transaction: the sealed entrant list and the winning number can be re-derived by anyone, including a year later.',
  },
  {
    q: 'When is a bot still the better tool?',
    a: 'Free giveaways with no money involved, where speed and Discord-native entry matter more than proof. If nothing is escrowed and nothing is sold, a bot is simpler — that is its home ground.',
  },
] as const;

export default function VsBotsPage() {
  return (
    <div className={`${v3s.page} ${v3Fonts}`}>
      <V3Nav />
      <main id="main" className="home article">
        <section className="hero">
          <p className="eyebrow">Comparison</p>
          <h1>The problem with Discord giveaway bots — and what to use instead</h1>
          <p className="lede">
            Bots are good at what they were built for. A paid raffle is not that thing.
          </p>
        </section>

        <section className="panel">
          <p className="label">Credit where due</p>
          <h2>What bots do well</h2>
          <p>
            They are free, instant, and live where your community already is. Reaction-entry,
            role-gating, scheduled ends — for a giveaway with no money changing hands, a bot is
            the right tool and this page will not pretend otherwise.
          </p>
        </section>

        <section className="band">
          <div className="bandhead">
            <h2>What they cannot do</h2>
            <p>Three absences, each structural — not a missing feature, but the shape of the tool.</p>
          </div>
          <ol className="guarantees">
            <li>
              <div>
              <b>They cannot hold money.</b> A bot has no escrow. The moment entries cost
              something, the pot sits in the organiser&rsquo;s wallet on the organiser&rsquo;s
              word — which is exactly the arrangement that ends in an accusation thread.
              </div>
            </li>
            <li>
              <div>
              <b>They cannot prove the draw.</b> The winner is computed on a server nobody can
              inspect and announced by an account everybody has to trust. A screenshot of the
              result is a picture of a claim, not evidence of one.
              </div>
            </li>
            <li>
              <div>
              <b>They cannot refund.</b> If a paid raffle undersells, refunds are a manual
              promise. On chain, a raffle that misses its minimum lets every entrant claim a
              full refund from the contract — the failure mode is money back, not money gone.
              </div>
            </li>
          </ol>
          <p className="closer">&mdash; a bot picks names. A contract settles money.</p>
        </section>

        <section className="panel">
          <p className="label">The comparison, plainly</p>
          <div className="tablewrap">
            <table className="cmp">
              <thead>
                <tr>
                  <th scope="col"></th>
                  <th scope="col">Giveaway bot</th>
                  <th scope="col">Trust-based raffle site</th>
                  <th scope="col">ProtocolX</th>
                </tr>
              </thead>
              <tbody>
                <tr><th scope="row">Who holds the pot</th><td>The organiser</td><td>The site operator</td><td>The contract, in escrow</td></tr>
                <tr><th scope="row">Winner selection</th><td>Off-chain, unverifiable</td><td>Off-chain, unverifiable</td><td>On-chain, re-derivable by anyone</td></tr>
                <tr><th scope="row">Undersold raffle</th><td>Manual promise</td><td>Operator policy</td><td>Every entrant can claim a full refund from the contract</td></tr>
                <tr><th scope="row">Ticket currency</th><td>None — no payments</td><td>Whatever the site accepts</td><td>Any Sui coin type</td></tr>
                <tr><th scope="row">Free promo entries</th><td>Yes</td><td>Sometimes</td><td>Yes — same weight as paid, enforced</td></tr>
                <tr><th scope="row">Cost</th><td>Free</td><td>Varies</td><td>A single fee on ticket sales, shown live before you sign</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="band">
          <div className="bandhead">
            <h2>Moving a community raffle on-chain</h2>
            <p>
              The migration is one link. Your members buy tickets with a wallet instead of a
              reaction; everything they would normally have to take your word for, they can check.
            </p>
          </div>
          <EscrowRail />
          <div className="herocta orgcta">
            <a className="go" href="/for-organisers">For organisers</a>
            <a className="go ghost" href="/rules">How a draw works</a>
          </div>
        </section>

        <section className="panel">
          <p className="label">Common questions</p>
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </section>

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: FAQ.map((f) => ({
                '@type': 'Question',
                name: f.q,
                acceptedAnswer: { '@type': 'Answer', text: f.a },
              })),
            }),
          }}
        />
      </main>
      <V3Footer lastSettlement={null} />
    </div>
  );
}
