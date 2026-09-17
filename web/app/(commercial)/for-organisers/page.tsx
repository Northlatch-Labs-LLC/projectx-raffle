// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
// Ported from the Readdy commercial design. Shell lives in app/(commercial)/layout.tsx.
import type { Metadata } from 'next';
import PageHeader from '../components/PageHeader';
import CtaBand from '../components/CtaBand';

export const metadata: Metadata = {
  title: "Verifiable draws for prize competition operators",
  description:
    "Paid entry, escrowed float, a chain-picked winner. Entrant money sits in a contract the organiser cannot touch, and a free entry route is weighted at exactly parity with a paid ticket.",
};

export default function ForOrganisers() {
  return (
    <>
      <PageHeader
        eyebrow="Competitions"
        title="Paid entry. Escrowed float. A chain-picked winner."
        lede="For licensed prize competition operators. Entrant money sits in a contract the organiser cannot touch. Free entry is weighted equally, not as a footnote."
      />

      <section className="mx-auto max-w-7xl px-6 lg:px-10 py-24 md:py-32 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        <div className="lg:col-span-5">
          <div className="font-mono text-xs uppercase tracking-wider text-foreground-500">The shape of a competition</div>
          <h2 className="serif-display mt-4 text-4xl md:text-5xl text-foreground-950 leading-[1.05]">
            An escrow, a sealed list, a single settlement.
          </h2>
          <p className="mt-6 text-foreground-700 leading-relaxed">
            The organiser sets a window, a minimum, and a prize. Tickets go into the contract.
            The contract does the rest.
          </p>
        </div>
        <div className="lg:col-span-7 space-y-3">
          {[
            ["Escrowed ticket revenue", "Held in the contract until the draw settles."],
            ["Free entry route", "Weighted at exactly parity with paid tickets. Enforced, not promised."],
            ["Minimum threshold", "If not met, entries are refunded from the contract."],
            ["Sealed entrant list", "Timestamped on-chain before the window closes."],
            ["Draw", "One transaction. Sui&rsquo;s randomness selects the winner."],
            ["Payout release", "The prize amount is released to the winner from the contract."],
          ].map(([t, d]) => (
            <div key={t} className="flex items-start gap-4 p-5 rounded-lg border border-background-200/60 bg-background-50">
              <span className="mt-0.5 font-mono text-xs text-foreground-500 w-8">{String([t].length).padStart(2, "0")}</span>
              <div>
                <div className="text-foreground-950">{t}</div>
                <p className="text-sm text-foreground-600 mt-1" dangerouslySetInnerHTML={{ __html: d }}></p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-background-200/60 bg-background-50">
        <div className="mx-auto max-w-7xl px-6 lg:px-10 py-24 md:py-32">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-background-200/70 p-8 md:p-10 bg-background-100/40">
              <div className="font-mono text-xs uppercase tracking-wider text-foreground-500">Rule 8.24</div>
              <h3 className="serif-display mt-4 text-3xl md:text-4xl text-foreground-950">
                A standard, not a promise.
              </h3>
              <p className="mt-4 text-foreground-700 leading-relaxed">
                Rule 8.24 of the UK&rsquo;s CAP Code asks that winners be picked by a verifiably random
                computer process, or an independent person. ProtocolX describes what its mechanism
                does. Whether a specific promotion satisfies the rule is a decision for the
                organiser&rsquo;s own counsel.
              </p>
            </div>
            <div className="rounded-xl border border-background-200/70 p-8 md:p-10 bg-background-100/40">
              <div className="font-mono text-xs uppercase tracking-wider text-foreground-500">What entrants see</div>
              <h3 className="serif-display mt-4 text-3xl md:text-4xl text-foreground-950">
                A page. A hash. A ten-second check.
              </h3>
              <p className="mt-4 text-foreground-700 leading-relaxed">
                The organiser posts the draw page. Every entrant can pull the sealed list and the
                randomness, run the derivation, and match the winner. No account. No login.
              </p>
            </div>
          </div>
        </div>
      </section>

      <CtaBand />
    </>
  );
}