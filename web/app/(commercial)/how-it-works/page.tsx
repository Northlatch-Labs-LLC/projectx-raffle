// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
// Ported from the Readdy commercial design. Shell lives in app/(commercial)/layout.tsx.
import type { Metadata } from 'next';
import PageHeader from '../components/PageHeader';
import CtaBand from '../components/CtaBand';

export const metadata: Metadata = {
  title: "How it works",
  description:
    "From creating a draw to the receipt: the contract escrows entries, seals the entrant list in one transaction and draws the winning number in another, so the order can be checked by anyone.",
};

const steps = [
  {
    n: "01",
    t: "The organiser creates a draw",
    d: "Prize, window, minimum, free-entry rules. The platform fee is locked at this moment and cannot be raised later.",
  },
  {
    n: "02",
    t: "Entrants join",
    d: "For a competition, tickets are purchased and paid entries sit in the contract&rsquo;s escrow. Free entries carry the same weight as paid ones. For a giveaway, entrants sign in with Google. No wallet, no crypto.",
  },
  {
    n: "03",
    t: "The list is sealed",
    d: "Before the window closes, the full entrant list is committed on-chain with a timestamp. It cannot be added to, removed from, or reordered.",
  },
  {
    n: "04",
    t: "The chain draws",
    d: "A single transaction pulls Sui&rsquo;s native randomness and selects the winner. Not our server. Not our RNG.",
  },
  {
    n: "05",
    t: "Payout",
    d: "The prize is released from the contract. If the minimum was not met, entrants claim refunds themselves &mdash; the organiser has no ability to block or delay them.",
  },
  {
    n: "06",
    t: "Anyone can re-derive",
    d: "The tx hash and the sealed list are all that is needed. Years later, a curious entrant with a laptop can reproduce the result.",
  },
];

export default function HowItWorks() {
  return (
    <>
      <PageHeader
        eyebrow="How it works"
        title="The mechanism, in six steps."
        lede="Everything ProtocolX does is a consequence of a small number of on-chain rules. This page is the whole story."
      />

      <section className="mx-auto max-w-7xl px-6 lg:px-10 py-24 md:py-32">
        <div className="space-y-4">
          {steps.map((s) => (
            <div
              key={s.n}
              className="grid grid-cols-12 gap-4 md:gap-8 items-start p-6 md:p-8 rounded-xl border border-background-200/60 bg-background-50 hover:bg-background-100/50 transition-colors"
            >
              <div className="col-span-12 md:col-span-2 font-mono text-xs text-foreground-500">{s.n}</div>
              <div className="col-span-12 md:col-span-4">
                <h3 className="serif-display text-2xl md:text-3xl text-foreground-950">{s.t}</h3>
              </div>
              <p
                className="col-span-12 md:col-span-6 text-foreground-700 leading-relaxed"
                dangerouslySetInnerHTML={{ __html: s.d }}
              ></p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-background-200/60 bg-background-50">
        <div className="mx-auto max-w-7xl px-6 lg:px-10 py-24 md:py-32">
          <div className="max-w-3xl">
            <div className="font-mono text-xs uppercase tracking-wider text-foreground-500">The two enforcements</div>
            <h2 className="serif-display mt-4 text-4xl md:text-5xl text-foreground-950">
              Written into the contract. Not into a policy PDF.
            </h2>
          </div>
          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-8 rounded-xl border border-background-200/70 bg-background-100/40">
              <div className="font-mono text-xs text-primary-300">Refunds</div>
              <h3 className="serif-display mt-3 text-3xl text-foreground-950">
                Below the minimum, entrants refund themselves.
              </h3>
              <p className="mt-4 text-foreground-700 leading-relaxed">
                Refunds are claimed straight from the contract. The organiser cannot take the float
                early, and cannot withhold a refund.
              </p>
            </div>
            <div className="p-8 rounded-xl border border-background-200/70 bg-background-100/40">
              <div className="font-mono text-xs text-accent-300">Draw</div>
              <h3 className="serif-display mt-3 text-3xl text-foreground-950">
                After the window, anyone may trigger the draw.
              </h3>
              <p className="mt-4 text-foreground-700 leading-relaxed">
                An organiser who disappears delays a result. They cannot withhold one.
              </p>
            </div>
          </div>
        </div>
      </section>

      <CtaBand />
    </>
  );
}