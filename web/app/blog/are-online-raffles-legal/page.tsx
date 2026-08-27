// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import { V3Footer, V3Nav } from '../../v3/Chrome';
import { v3Fonts } from '../../v3/fonts';
import v3s from '../../v3.module.css';

/**
 * The compliance explainer, written to be honest enough to cite.
 *
 * The register is deliberate: this page explains the general legal tests so an organiser knows
 * what questions to ask, and refuses — repeatedly and in the JSON-LD an engine will quote — to
 * answer those questions for any specific jurisdiction. The candour is the E-E-A-T play, and it
 * is also simply the truth: the platform supplies a draw mechanism; the promoter's obligations
 * belong to the promoter. Mirrors the stance already published on /for-organisers and in the
 * Organiser Terms, and must never drift ahead of them.
 */
const TITLE = 'Are online raffles legal? A guide for organisers';
const DESCRIPTION =
  'Raffle, sweepstakes or lottery: the prize-chance-consideration test, the free-entry route, crypto-specific wrinkles, and what stays the organiser’s responsibility.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: './' },
  openGraph: { title: `${TITLE} — ProtocolX`, description: DESCRIPTION, type: 'article' },
};

const FAQ = [
  {
    q: 'Are online raffles legal?',
    a: 'It depends on where the organiser operates and where entrants live. Most jurisdictions regulate any scheme combining a prize, chance, and paid entry; many restrict or license it, and some prohibit online sale of raffle tickets outright. Organisers are responsible for checking the rules that apply to them — this page explains the tests, it does not clear anyone.',
  },
  {
    q: 'What is the difference between a raffle, a sweepstakes and a lottery?',
    a: 'The classic test is prize + chance + consideration. All three together generally make a lottery, which is restricted almost everywhere. Remove consideration (a genuinely free entry route) and many jurisdictions treat it as a sweepstakes. A raffle is typically a licensed or exempted lottery — often reserved for charities, with local rules.',
  },
  {
    q: 'Does using a blockchain make a raffle legal?',
    a: 'No. The chain changes who holds the money and how the draw is proven — it does not change how the scheme is classified. A provably fair draw can still be an unlicensed lottery if it has a prize, chance, and paid entry where that combination is restricted.',
  },
] as const;

export default function RaffleLegalityPage() {
  return (
    <div className={`${v3s.page} ${v3Fonts}`}>
      <V3Nav />
      <main id="main" className="home article">
        <section className="hero">
          <p className="eyebrow">For organisers · not legal advice</p>
          <h1>Are online raffles legal? What organisers need to know</h1>
          <p className="lede">
            The tests regulators actually apply, in plain language — and a clear line between
            what this platform enforces and what remains yours to check.
          </p>
        </section>

        <section className="panel">
          <p className="label">The test</p>
          <h2>Prize + chance + consideration</h2>
          <p>
            Most regulators classify prize schemes by three ingredients: a <strong>prize</strong>{' '}
            worth winning, <strong>chance</strong> deciding who wins it, and{' '}
            <strong>consideration</strong> — something of value paid to enter. All three together
            is the shape of a lottery, and lotteries are restricted, licensed, or state-run almost
            everywhere. Remove any one ingredient and the classification usually changes: skill
            contests remove chance, free-entry promotions remove consideration.
          </p>
          <p>
            A paid-ticket raffle has all three ingredients by design. That is why raffles are so
            often the licensed or charity-reserved case — and why the details are local law, not
            platform policy.
          </p>
        </section>

        <section className="band">
          <div className="bandhead">
            <h2>The distinctions that decide cases</h2>
          </div>
          <ol className="guarantees">
            <li>
              <div>
              <b>Sweepstakes: the free-entry route.</b> Many jurisdictions treat a scheme as a
              sweepstakes rather than a lottery when there is a genuine, equally-weighted way to
              enter without paying. This platform enforces the equal weight — a free entry is one
              ticket in the same sealed list as a paid one — but whether your route satisfies your
              regulator is a legal question, not a technical one.
              </div>
            </li>
            <li>
              <div>
              <b>Where the entrant sits, not just where you do.</b> Online sale reaches every
              jurisdiction an entrant can open a browser in. Several restrict online raffle
              ticket sales specifically; organisers commonly exclude jurisdictions in their terms
              — this site publishes its own excluded list for the same reason.
              </div>
            </li>
            <li>
              <div>
              <b>Crypto wrinkles.</b> Tokens as prizes, tickets priced in a volatile asset, and
              cross-border settlement can each pull in additional rules — securities, money
              transmission, tax — that a cash raffle never meets. None of them are answered by
              the draw being fair.
              </div>
            </li>
          </ol>
          <p className="closer">&mdash; the chain proves the draw. It does not classify the scheme.</p>
        </section>

        <section className="panel">
          <p className="label">The division of labour</p>
          <h2>What the contract enforces, and what stays yours</h2>
          <p>
            <strong>Enforced by the mechanism:</strong> escrowed entry fees, a sealed entrant
            list, an on-chain draw anyone can re-derive, automatic refunds below minimum, and
            free entries that weigh exactly what paid tickets weigh.
          </p>
          <p>
            <strong>Yours as promoter:</strong> the classification of your competition, licences
            it may need, the jurisdictions you exclude, prize delivery, taxes, and your terms.
            The <a href="/legal/organiser-terms">Organiser Terms</a> put this in binding words.
          </p>
          <p className="muted">
            This page describes legal tests in general terms. It is not legal advice, it claims no
            regulator&rsquo;s approval, and it does not tell you your competition is compliant —
            your counsel does that.
          </p>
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
