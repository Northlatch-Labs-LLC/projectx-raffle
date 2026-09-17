// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
// Ported from the Readdy commercial design. Shell lives in app/(commercial)/layout.tsx.
import type { Metadata } from 'next';
import PageHeader from '../components/PageHeader';

export const metadata: Metadata = {
  title: "For developers",
  description:
    "A draw is a transaction and verification is a shell command. Every input is on chain and every step is reproducible, so trusting a ProtocolX draw does not mean trusting ProtocolX.",
};

export default function Developers() {
  return (
    <>
      <PageHeader
        eyebrow="For developers"
        title="A draw is a transaction. Verification is a shell command."
        lede="You do not need to trust ProtocolX to trust a ProtocolX draw. Every input is on-chain. Every step is reproducible."
      />

      <section className="mx-auto max-w-7xl px-6 lg:px-10 py-20 md:py-28 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5">
          <div className="font-mono text-xs uppercase tracking-wider text-foreground-500">What is public</div>
          <h2 className="serif-display mt-4 text-4xl text-foreground-950 leading-[1.05]">
            Everything a draw needs, on the chain.
          </h2>
          <ul className="mt-8 space-y-4 text-foreground-700">
            {[
              "The sealed entrant list, committed with a timestamp",
              "The Sui randomness object used as the seed",
              "The transaction that settled the draw",
              "The winning entry index and ticket hash",
            ].map((x) => (
              <li key={x} className="flex items-start gap-3">
                <span className="mt-1 w-4 h-4 flex items-center justify-center rounded-full bg-primary-500/20 text-primary-300">
                </span>
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <CodeBlock
            title="verify.sh"
            note="reproduce a settled draw"
            code={`# 1. fetch the sealed entrant list
protocolx pull-list --draw 0x8a4c...e1f9 > entrants.json

# 2. fetch the randomness object from Sui
sui client object 0x4d6e2f9a...b4c5 --json > seed.json

# 3. compute the winner locally
protocolx derive \\
  --entrants entrants.json \\
  --seed seed.json
# => winner: entry #12884  ticket 0x9f2b...c0d3`}
          />
          <CodeBlock
            title="draw.move"
            note="the settlement, roughly"
            code={`entry fun settle(draw: &mut Draw, r: &Random, ctx: &mut TxContext) {
    assert!(now(ctx) >= draw.close_at, EWindowOpen);
    assert!(!draw.settled, EAlreadySettled);

    // seed from Sui's native randomness object
    let seed = random::next_u256(r, ctx);

    // pick within the sealed entrant list
    let idx = (seed % (vector::length(&draw.entrants) as u256)) as u64;
    draw.winner = option::some(*vector::borrow(&draw.entrants, idx));
    draw.settled = true;

    event::emit(Settled { draw: object::id(draw), winner_index: idx });
}`}
          />
        </div>
      </section>

      <section className="border-t border-background-200/60 bg-background-50">
        <div className="mx-auto max-w-7xl px-6 lg:px-10 py-24 md:py-32 grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            { t: "REST + GraphQL", d: "Read-only mirrors of on-chain state for indexing. Never authoritative." },
            { t: "Webhooks", d: "Signed events on window close, settlement, refund claim, and payout release." },
            { t: "Move contract source", d: "Published on-chain. Reproducible builds. Diff before you deploy." },
          ].map((c) => (
            <div key={c.t} className="rounded-xl border border-background-200/70 bg-background-50 p-8">
              <h3 className="text-lg text-foreground-950">{c.t}</h3>
              <p className="mt-3 text-sm text-foreground-700 leading-relaxed">{c.d}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function CodeBlock({ title, note, code }: { title: string; note: string; code: string }) {
  return (
    <div className="rounded-xl border border-background-200/70 bg-background-50 overflow-hidden">
      <div className="px-4 py-2 border-b border-background-200/70 font-mono text-xs text-foreground-500 flex items-center justify-between">
        <span>{title}</span>
        <span>{note}</span>
      </div>
      <pre className="p-6 font-mono text-[13px] leading-relaxed text-foreground-800 overflow-x-auto">{code}</pre>
    </div>
  );
}