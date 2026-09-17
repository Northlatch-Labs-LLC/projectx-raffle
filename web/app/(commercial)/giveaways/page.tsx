// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
// Ported from the Readdy commercial design. Shell lives in app/(commercial)/layout.tsx.
import type { Metadata } from 'next';
import CtaBand from '../components/CtaBand';
import PageHeader from '../components/PageHeader';

export const metadata: Metadata = {
  title: "Giveaways",
  description:
    "Free-to-enter draws your entrants can check themselves. Sign in with Google, no wallet and no crypto: the organiser sponsors the gas, or the entrant places a deposit and withdraws it in full after the draw.",
};

export default function Giveaways() {
  return (
    <>
      <PageHeader
        eyebrow="Giveaways · new"
        title="A giveaway your entrants can check themselves."
        lede="Sign-in with Google. No wallet, no crypto, no account. The organiser sponsors the gas, or the entrant deposits and withdraws it in full after the draw."
      />

      <section className="mx-auto max-w-7xl px-6 lg:px-10 py-20 md:py-28 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ModeCard
          tag="Mode A"
          title="Sponsored"
          headline="The organiser pays the gas. The entrant pays nothing."
          points={[
            "Google sign-in creates a seat on-chain",
            "The entrant never touches a wallet",
            "The organiser tops up a gas budget and stops when it runs out",
          ]}
        />
        <ModeCard
          accent
          tag="Mode B"
          title="Refundable deposit"
          headline="The entrant puts down a small deposit and takes it back."
          points={[
            "Deposit sits in the contract, not with the organiser",
            "After the draw, winners and losers withdraw in full",
            "Nobody is ever out of pocket &mdash; enforced on-chain",
          ]}
        />
      </section>

      <section className="border-t border-background-200/60 bg-background-50">
        <div className="mx-auto max-w-7xl px-6 lg:px-10 py-24 md:py-32">
          <div className="max-w-3xl">
            <div className="font-mono text-xs uppercase tracking-wider text-foreground-500">Entrant flow</div>
            <h2 className="serif-display mt-4 text-4xl md:text-5xl text-foreground-950">
              What the entrant sees.
            </h2>
          </div>
          <div className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { i: "01", t: "Continue with Google", d: "One click. No app install, no wallet setup." },
              { i: "02", t: "Take a seat", d: "A ticket is minted on Sui. The entrant sees a hash and moves on." },
              { i: "03", t: "Check the draw", d: "When the draw settles, the entrant re-derives the winner in ten seconds." },
            ].map((s) => (
              <div key={s.i} className="p-8 rounded-xl border border-background-200/70 bg-background-100/40">
                <div className="font-mono text-xs text-foreground-500">{s.i}</div>
                <div className="mt-3 text-foreground-950 text-lg">{s.t}</div>
                <p className="mt-2 text-sm text-foreground-700 leading-relaxed">{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-background-200/60">
        <div className="mx-auto max-w-7xl px-6 lg:px-10 py-24 md:py-32 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5">
            <div className="font-mono text-xs uppercase tracking-wider text-foreground-500">The mechanism</div>
            <h2 className="serif-display mt-4 text-4xl md:text-5xl text-foreground-950 leading-[1.05]">
              What the chain does. What the organiser cannot do.
            </h2>
            <p className="mt-6 text-foreground-700 leading-relaxed">
              A giveaway on ProtocolX is a contract. It seals the entrant list, holds any deposits, and
              draws using Sui&rsquo;s native randomness. The organiser never holds entrant funds.
            </p>
          </div>
          <div className="lg:col-span-7 space-y-3">
            {[
              ["Sealed entrant list", "Committed with a timestamp before the window closes."],
              ["Sui randomness", "The seed is the chain&rsquo;s own randomness object, not ours."],
              ["Refunds are claimed", "Deposits withdraw from the contract, not from an inbox."],
              ["Draws cannot be withheld", "After the window, anyone can trigger settlement."],
            ].map(([t, d]) => (
              <div key={t} className="flex items-start gap-4 p-5 rounded-lg border border-background-200/60 bg-background-50">
                <span className="mt-0.5 w-6 h-6 flex items-center justify-center rounded-full bg-primary-500/15 text-primary-300">
                </span>
                <div>
                  <div className="text-foreground-950">{t}</div>
                  <p className="text-sm text-foreground-600 mt-1" dangerouslySetInnerHTML={{ __html: d }}></p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <CtaBand />
    </>
  );
}

function ModeCard({
  tag,
  title,
  headline,
  points,
  accent,
}: {
  tag: string;
  title: string;
  headline: string;
  points: string[];
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl border border-background-200/70 bg-background-50 p-8 md:p-10">
      <div className="flex items-center justify-between">
        <span
          className={`mono text-[11px] uppercase tracking-wider px-2 py-1 rounded ${
            accent ? "bg-accent-500/15 text-accent-300" : "bg-primary-500/15 text-primary-300"
          }`}
        >
          {tag}
        </span>
        <span className="font-mono text-xs text-foreground-500">{title}</span>
      </div>
      <h3 className="serif-display mt-6 text-3xl md:text-4xl text-foreground-950">{headline}</h3>
      <ul className="mt-8 space-y-3 text-sm text-foreground-800">
        {points.map((p) => (
          <li key={p} className="flex items-start gap-3">
            <span className="mt-1 w-4 h-4 flex items-center justify-center rounded-full bg-background-200 text-foreground-700">
            </span>
            <span dangerouslySetInnerHTML={{ __html: p }}></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
