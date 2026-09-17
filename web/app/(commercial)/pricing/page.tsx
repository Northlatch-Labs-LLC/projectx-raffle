// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
// Ported from the Readdy commercial design. Shell lives in app/(commercial)/layout.tsx.
import type { Metadata } from 'next';
import Link from 'next/link';
import PageHeader from '../components/PageHeader';

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "One rate, locked at creation. No listing fees and no subscriptions, and a competition already running keeps the rate it was created with.",
};

export default function Pricing() {
  return (
    <>
      <PageHeader
        eyebrow="Pricing"
        title="One number. Locked at creation."
        lede="No listing fees. No subscriptions. If we ever change the rate, every competition already running keeps the rate it was created with."
      />

      <section className="mx-auto max-w-7xl px-6 lg:px-10 py-20 md:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 rounded-xl border border-background-200/70 bg-background-50 p-10 md:p-14">
            <div className="font-mono text-xs uppercase tracking-wider text-foreground-500">Platform fee</div>
            <div className="mt-6 flex items-baseline gap-3">
              <span className="serif-display text-[9rem] md:text-[13rem] leading-none text-foreground-950">2.9</span>
              <span className="serif-display text-5xl text-foreground-950">%</span>
            </div>
            <p className="mt-6 text-foreground-700 max-w-md leading-relaxed">
              Charged on settled ticket revenue. Locked when the competition is created. Never raised
              on a competition that is already running.
            </p>
          </div>
          <div className="lg:col-span-5 space-y-3">
            {[
              ["Listing fee", "None"],
              ["Monthly subscription", "None"],
              ["Setup fee", "None"],
              ["Free-entry surcharge", "None"],
              ["Fee change to live competitions", "Not possible"],
              ["Chain gas", "Passed through at cost, or sponsored by the organiser"],
            ].map(([l, v]) => (
              <div key={l} className="flex items-center justify-between rounded-lg border border-background-200/60 bg-background-50 p-5">
                <span className="text-foreground-600 text-sm">{l}</span>
                <span className="text-foreground-950">{v}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-16 rounded-xl border border-background-200/70 bg-background-100/40 p-8 md:p-10">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h3 className="serif-display text-3xl text-foreground-950">Custom terms for scale</h3>
              <p className="mt-3 text-foreground-700 leading-relaxed">
                Running a lot of promotions, or a very large one? We do custom terms case by case.
                We do not publish a discount schedule.
              </p>
            </div>
            <div className="flex md:justify-end items-center">
              <Link
                href="/contact"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-primary-500 text-background-950 hover:bg-primary-400 whitespace-nowrap cursor-pointer"
              >
                Talk to us
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}