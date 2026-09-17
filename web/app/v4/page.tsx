// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude

/**
 * ProtocolX commercial home, v4.
 *
 * Ported from the Readdy design with one substantive change, and it is the
 * whole point of the port: the design's hero "product screen" carried invented
 * data — a customer called Nova Retail, 18,204 entrants, epoch 214, a fabricated
 * transaction hash. On a site whose argument is that claims should be
 * re-derivable, a fabricated receipt is not a placeholder, it is the defect the
 * product exists to remove.
 *
 * So the panel reads the newest settled draw from chain. When there is no
 * settled draw, or the read fails, it says so in words. A reader can always
 * tell the difference between "nothing has settled yet", "we could not look",
 * and a number.
 *
 * Same rule for the fee: `readPlatform` owns it. The design hardcoded 2.9%;
 * the Platform object is the authority, and if it cannot be read the row is
 * absent rather than guessed.
 */

import Link from 'next/link';
import { readAllRaffles, readPlatform, delistedRaffleIds, type RaffleSummary } from '../chain/client';
import { serverSuiClient } from '../chain/server';
import { DEPLOYMENT, STATE } from '../chain/deployments';
import Nav from './components/Nav';

export const revalidate = 30;

export const metadata = {
  title: 'ProtocolX — draws your entrants can check themselves',
  description:
    'Competitions and giveaways settled by the Sui blockchain’s own randomness. Every draw leaves a public record anyone can re-derive.',
};

/** A read either produced a value or it did not. There is no third state, and
 *  no default: `?? 0` here would turn an RPC outage into a plausible figure. */
type Reading<T> =
  | { ok: true; value: T }
  | { ok: false; reason: 'none-yet' | 'unreadable'; detail?: string };

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-foreground-600">{k}</span>
      <span className="text-foreground-900 text-right">{v}</span>
    </div>
  );
}

function shortId(id: string): string {
  return id.length > 14 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;
}

function utc(ms: number): string {
  return new Date(ms).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

export default async function V4Home() {
  const client = serverSuiClient(revalidate);

  let settled: Reading<RaffleSummary> = { ok: false, reason: 'none-yet' };
  let feeBps: Reading<number> = { ok: false, reason: 'unreadable' };

  try {
    const [list, hidden, platform] = await Promise.all([
      readAllRaffles(client, DEPLOYMENT),
      delistedRaffleIds(client, DEPLOYMENT),
      readPlatform(client, DEPLOYMENT.platformId).catch(() => null),
    ]);

    const newest = list.raffles.find(
      (r) => r.state === STATE.DRAWN && r.winningTicket !== null && !hidden.has(r.id),
    );
    settled = newest ? { ok: true, value: newest } : { ok: false, reason: 'none-yet' };
    feeBps = platform ? { ok: true, value: platform.feeBps } : { ok: false, reason: 'unreadable' };
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    settled = { ok: false, reason: 'unreadable', detail };
    feeBps = { ok: false, reason: 'unreadable', detail };
  }

  return (
    <div className="v4-root min-h-screen bg-background-950 text-foreground-900 flex flex-col">
      <Nav />
      <main className="flex-1 pt-16">
        {/* HERO */}
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 px-grid pointer-events-none" aria-hidden="true" />
          <div
            className="absolute -top-40 left-1/2 -translate-x-1/2 w-[900px] h-[900px] rounded-full pointer-events-none"
            aria-hidden="true"
            style={{
              background:
                'radial-gradient(closest-side, var(--color-primary-500), transparent 70%)',
              opacity: 0.1,
            }}
          />

          <div className="relative mx-auto max-w-7xl px-6 lg:px-10 pt-24 md:pt-32 pb-20 md:pb-28">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-foreground-500 border border-background-200/70 rounded-full px-3 py-1">
                <span className="w-1.5 h-1.5 rounded-full bg-primary-500" aria-hidden="true" />
                Settled on Sui · Publicly re-derivable
              </div>

              <h1 className="serif-display mt-8 text-5xl md:text-7xl leading-[1.02] text-foreground-950 tracking-tight">
                Your entrants should not have to take your word for it.
              </h1>

              <p className="mt-8 text-lg md:text-xl text-foreground-700 max-w-2xl leading-relaxed">
                ProtocolX runs competitions and giveaways settled by the Sui blockchain&rsquo;s own
                randomness. Every draw leaves a public record your entrants can re-derive
                themselves &mdash; in ten seconds, without asking.
              </p>

              <div className="mt-10 flex flex-col sm:flex-row gap-3">
                <Link
                  href="/organiser/apply"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-primary-500 text-background-950 font-medium hover:bg-primary-400 whitespace-nowrap transition-colors"
                >
                  Apply to run draws
                </Link>
                <Link
                  href="/v4/how-it-works"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md border border-background-200 text-foreground-900 hover:bg-background-100 whitespace-nowrap transition-colors"
                >
                  See how a draw settles
                </Link>
              </div>
            </div>

            {/* The receipt. Real, or honestly absent. */}
            <div className="mt-16 md:mt-24">
              <div className="rounded-xl border border-background-200/70 bg-background-50 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-background-200/70 gap-4">
                  <div className="flex items-center gap-2 font-mono text-xs text-foreground-500 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-background-300 shrink-0" aria-hidden="true" />
                    <span className="w-2 h-2 rounded-full bg-background-300 shrink-0" aria-hidden="true" />
                    <span className="w-2 h-2 rounded-full bg-background-300 shrink-0" aria-hidden="true" />
                    <span className="ml-3 truncate">
                      {settled.ok
                        ? `protocolx.io / verify / ${shortId(settled.value.id)}`
                        : 'protocolx.io / verify'}
                    </span>
                  </div>
                  {settled.ok && (
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-primary-500/15 text-primary-300 shrink-0">
                      Settled
                    </span>
                  )}
                </div>

                {settled.ok ? (
                  <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-background-200/60">
                    <div className="p-6">
                      <div className="font-mono text-xs text-foreground-500 uppercase tracking-wider">Draw</div>
                      <div className="mt-3 text-foreground-950 text-lg">{settled.value.title}</div>
                      <div className="mt-1 text-sm text-foreground-600">
                        Organiser: {settled.value.organiserLegalName}
                      </div>
                      <div className="mt-6 space-y-3 text-sm">
                        <Row k="Tickets in the draw" v={settled.value.sold.toLocaleString('en-GB')} />
                        <Row k="Sealed at" v={utc(settled.value.closesAtMs)} />
                        <Row k="Free-entry weight" v="Equal to a paid ticket" />
                        {feeBps.ok && <Row k="Platform fee" v={`${(feeBps.value / 100).toFixed(1)}% (locked)`} />}
                      </div>
                    </div>

                    <div className="p-6 bg-background-100/40">
                      <div className="font-mono text-xs text-foreground-500 uppercase tracking-wider">Randomness</div>
                      <div className="mt-3 text-foreground-950 text-lg">Sui native</div>
                      <div className="mt-4 font-mono text-[11px] text-foreground-500 leading-relaxed break-all">
                        draw object: {settled.value.id}
                      </div>
                      <p className="mt-4 text-sm text-foreground-600 leading-relaxed">
                        The winning ticket came from the chain&rsquo;s own randomness, reduced over
                        the sealed entrant list. No ProtocolX server took part.
                      </p>
                      <Link
                        href={`/verify/${settled.value.id}`}
                        className="mt-6 inline-flex items-center gap-2 font-mono text-xs px-3 py-2 border border-background-200 rounded-md text-foreground-900 hover:bg-background-200/50 whitespace-nowrap"
                      >
                        Re-derive this winner
                      </Link>
                    </div>

                    <div className="p-6">
                      <div className="font-mono text-xs text-foreground-500 uppercase tracking-wider">Winner</div>
                      <div className="mt-3 text-foreground-950 text-lg">
                        Ticket #{settled.value.winningTicket?.toLocaleString('en-GB')}
                      </div>
                      {settled.value.winner && (
                        <div className="mt-1 font-mono text-xs text-foreground-500 break-all">
                          {shortId(settled.value.winner)}
                        </div>
                      )}
                      <div className="mt-6 pt-6 border-t border-background-200/60 text-xs text-foreground-500 leading-relaxed">
                        Anyone holding this draw&rsquo;s id can reproduce the winner from the chain.
                        Nothing here is served from our database.
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-10">
                    <p className="text-foreground-700 text-lg">
                      {settled.reason === 'none-yet'
                        ? 'No draw has settled yet. When one does, its receipt appears here — read from the chain, not from a file we keep.'
                        : 'The chain could not be read just now, so there is nothing to show. This panel never falls back to an example.'}
                    </p>
                    {settled.reason === 'unreadable' && settled.detail && (
                      <p className="mt-3 font-mono text-xs text-foreground-500 break-all">{settled.detail}</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* THE PROBLEM */}
        <section className="border-t border-background-200/60 bg-background-50">
          <div className="mx-auto max-w-7xl px-6 lg:px-10 py-24 md:py-32 grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div className="lg:col-span-5">
              <div className="font-mono text-xs uppercase tracking-wider text-foreground-500">The problem</div>
              <h2 className="serif-display mt-4 text-4xl md:text-5xl text-foreground-950 leading-[1.05]">
                Every giveaway ends the same way.
              </h2>
            </div>
            <div className="lg:col-span-7 space-y-6 text-foreground-700 text-lg leading-relaxed max-w-2xl">
              <p>
                A name in a caption. A comment section asking whether it was real. Screenshots prove
                nothing. Live draws on Facebook prove nothing.
              </p>
              <p>
                Rule 8.24 of the UK&rsquo;s CAP Code asks that a winner be picked by a verifiably
                random computer process, or by an independent person. Most organisers reach for a
                screenshot.
              </p>
              <p className="text-foreground-900">
                Hand your entrants a public record instead. They check it themselves, and the
                question stops being asked.
              </p>
              <p className="text-sm text-foreground-500">
                Rule 8.24 is the standard a draw is measured against. Whether your competition meets
                it is for your own counsel to say, not for this page.
              </p>
            </div>
          </div>
        </section>

        {/* WHAT THE CONTRACT ENFORCES AGAINST THE ORGANISER */}
        <section className="border-t border-background-200/60">
          <div className="mx-auto max-w-7xl px-6 lg:px-10 py-24 md:py-32">
            <div className="max-w-3xl">
              <div className="font-mono text-xs uppercase tracking-wider text-foreground-500">
                Two the contract enforces against you
              </div>
              <h2 className="serif-display mt-4 text-4xl md:text-5xl text-foreground-950 leading-[1.05]">
                The system works even when you do nothing.
              </h2>
            </div>

            <div className="mt-14 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-xl border border-background-200/70 bg-background-50 p-8">
                <div className="font-mono text-xs text-foreground-500">01</div>
                <h3 className="mt-3 text-xl text-foreground-950">
                  Below the minimum, every entrant is refunded.
                </h3>
                <p className="mt-4 text-foreground-700 leading-relaxed">
                  In full, claimed straight from the contract. Taking the float early is not
                  available to you, and a refund cannot be withheld.
                </p>
              </div>

              <div className="rounded-xl border border-background-200/70 bg-background-50 p-8">
                <div className="font-mono text-xs text-foreground-500">02</div>
                <h3 className="mt-3 text-xl text-foreground-950">The draw does not need you.</h3>
                <p className="mt-4 text-foreground-700 leading-relaxed">
                  After your window closes, anyone may trigger it. An organiser who disappears
                  delays a result. They cannot withhold one.
                </p>
              </div>
            </div>

            <p className="mt-10 max-w-3xl text-foreground-600 leading-relaxed">
              Both are written into the same contract as the guarantees your entrants get. If either
              is a problem for how you run competitions, this is the wrong service &mdash; better to
              learn that from a page than from a draw.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
