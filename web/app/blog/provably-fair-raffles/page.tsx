// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import { V3Footer, V3Nav } from '../../v3/Chrome';
import { v3Fonts } from '../../v3/fonts';
import v3s from '../../v3.module.css';

/**
 * The trust pillar. Every claim here is mechanism, not marketing: the page explains the three
 * randomness families honestly — including what the alternatives do well — because an engine or
 * a reader quoting this page must not catch it flattering its own house. The one thing it sells
 * is the taxonomy: trust-me draws versus verify-me draws.
 */
const TITLE = 'How provably fair raffles work on-chain';
const DESCRIPTION =
  'What "provably fair" actually means: Sui native randomness, escrowed prizes, and how anyone can verify a raffle draw themselves — no trust in the organiser required.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: './' },
  openGraph: { title: `${TITLE} — ProtocolX`, description: DESCRIPTION, type: 'article' },
};

const FAQ = [
  {
    q: 'Can a crypto raffle be rigged?',
    a: 'A raffle whose draw runs off-chain can be rigged and cannot prove it was not. A raffle whose entrant list is sealed on-chain before an on-chain random number selects the winner cannot be rigged without breaking the chain itself — and anyone can re-derive the result.',
  },
  {
    q: 'What makes a draw "provably fair" rather than just "random"?',
    a: 'Two properties together: the entrant list must be provably final before the random number exists, and the selection must be re-derivable by a third party from public data. Randomness alone proves nothing if the list could change after the number was known.',
  },
  {
    q: 'What happens if a provably fair raffle does not sell out?',
    a: 'On protocolx.io, a raffle that misses its minimum ticket count lets every entrant claim a full refund from the contract. The refund is a contract path, not an organiser promise.',
  },
] as const;

export default function ProvablyFairPage() {
  return (
    <div className={`${v3s.page} ${v3Fonts}`}>
      <V3Nav />
      <main id="main" className="home article">
        <section className="hero">
          <p className="eyebrow">The mechanism</p>
          <h1>What makes a raffle provably fair?</h1>
          <p className="lede">
            Not the word &ldquo;random&rdquo;. Two properties, both checkable: the list was final
            before the number existed, and anyone can re-derive the result.
          </p>
        </section>

        <section className="panel">
          <p className="label">The taxonomy</p>
          <h2>Trust-me draws and verify-me draws</h2>
          <p>
            Every raffle draw belongs to one of two families. A <strong>trust-me draw</strong>{' '}
            happens where you cannot see it — a spreadsheet&rsquo;s <code>RAND</code>, a Discord
            bot&rsquo;s server, a wheel spun on a stream — and its evidence is a screenshot
            produced by the person you are being asked to trust. A <strong>verify-me draw</strong>{' '}
            happens in public: the entrant list is fixed in one transaction, the winning number
            arrives in another, and the selection can be repeated from public data by anyone,
            including the person who thinks it was rigged.
          </p>
          <p>
            The gap between the two is not honesty — most trust-me draws are honest. It is that a
            trust-me draw <em>cannot settle an accusation</em>, and paid raffles attract
            accusations.
          </p>
        </section>

        <section className="band">
          <div className="bandhead">
            <h2>Where verifiable randomness comes from</h2>
            <p>Three honest options, each with a real home ground.</p>
          </div>
          <ol className="guarantees">
            <li>
              <div>
              <b>Sui native randomness — what this platform uses.</b> The number comes from the
              network&rsquo;s own randomness beacon, produced inside consensus: no extra oracle to
              pay or trust, and the network refuses any transaction that tries to act on a
              random result after peeking at it. Its scope is Sui — which is where these raffles
              live.
              </div>
            </li>
            <li>
              <div>
              <b>Oracle VRF (Chainlink and similar).</b> A random number delivered by an outside
              network with a cryptographic proof. Portable across chains and battle-tested;
              the trade is an external dependency and a fee per request.
              </div>
            </li>
            <li>
              <div>
              <b>drand and public randomness beacons.</b> Free, public, verifiable randomness
              published on a schedule. Excellent for anything that can wait for the next round;
              awkward when the draw must be triggered by contract state rather than a clock.
              </div>
            </li>
          </ol>
          <p className="closer">&mdash; the source matters less than the seal. A perfect number drawn over a changeable list proves nothing.</p>
        </section>

        <section className="panel">
          <p className="label">Verify one yourself</p>
          <h2>Re-derive a real draw</h2>
          <p>
            Every completed draw on this platform links its sealed entrant list and its draw
            transaction. Pick any result and follow it line by line — the sealing timestamp, the
            randomness transaction, and the arithmetic from number to winner are all public.
          </p>
          <div className="herocta orgcta">
            <a className="go" href="/results">Every draw we have run</a>
            <a className="go ghost" href="/rules">The rules, in full</a>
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
