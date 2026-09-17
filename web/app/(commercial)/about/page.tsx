// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
// Ported from the Readdy commercial design. Shell lives in app/(commercial)/layout.tsx.
import type { Metadata } from 'next';
import PageHeader from '../components/PageHeader';
import Link from 'next/link';

export const metadata: Metadata = {
  title: "About",
  description:
    "ProtocolX builds the settlement layer for competitions and giveaways: one contract, on Sui mainnet, whose draws anyone can re-derive.",
};

export default function About() {
  return (
    <>
      <PageHeader
        eyebrow="About"
        title="We build infrastructure for draws people can check."
        lede="ProtocolX builds the settlement layer for competitions and giveaways. One developer, one contract, one thing done properly."
      />

      <section className="mx-auto max-w-7xl px-6 lg:px-10 py-24 md:py-32 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-6 space-y-6 text-foreground-700 text-lg leading-relaxed">
          <p>
            The comment section under a giveaway announcement is the same in every industry &mdash;
            gaming, retail, drinks, sport, consumer tech. Half congratulations, half doubt.
            The organiser knows the draw was fair, but has no way to prove it that an entrant will
            actually accept.
          </p>
          <p>
            ProtocolX is the answer we wanted when we ran those promotions ourselves. A record.
            Not a story.
          </p>
          <p className="text-foreground-950">
            The chain does the picking. The organiser does the promotion. The entrant does the checking.
          </p>
        </div>
        <div className="lg:col-span-6 space-y-4">
          <Value
            t="Boring, on purpose."
            d="ProtocolX is designed to be uninteresting infrastructure. If we ever seem exciting, we&rsquo;ve failed."
          />
          <Value
            t="Say what the mechanism does."
            d="We do not claim legal outcomes. We describe on-chain behaviour. That&rsquo;s the entire promise."
          />
          <Value
            t="No fabricated numbers."
            d="If we have not published a figure, it doesn&rsquo;t exist on this website."
          />
        </div>
      </section>

      <section className="border-t border-background-200/60 bg-background-50">
        <div className="mx-auto max-w-7xl px-6 lg:px-10 py-20 text-center">
          <h3 className="serif-display text-3xl md:text-5xl text-foreground-950">Have a promotion coming up?</h3>
          <div className="mt-8">
            <Link
              href="/contact"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-primary-500 text-background-950 hover:bg-primary-400 whitespace-nowrap cursor-pointer"
            >
              Talk to us
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function Value({ t, d }: { t: string; d: string }) {
  return (
    <div className="p-6 rounded-lg border border-background-200/60 bg-background-50">
      <div className="text-foreground-950">{t}</div>
      <p className="text-sm text-foreground-600 mt-2 leading-relaxed">{d}</p>
    </div>
  );
}