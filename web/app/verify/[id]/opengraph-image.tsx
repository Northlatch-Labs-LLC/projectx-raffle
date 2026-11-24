// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
import { ImageResponse } from 'next/og';
import { RPC_ABSOLUTE, STATE } from '../../chain/deployments';
import { SITE_HOST } from '../../site';

export const alt = 'Public verification of a ProtocolX draw';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/**
 * The preview for a verification link.
 *
 * This page is the product's whole differentiator and, until now, sharing it produced a blank
 * card — the same generic banner as every other page, because the page had no metadata of its own
 * and no server-rendered content to draw any from. A verification link is sent to somebody who
 * doubts a result; it has to arrive looking like evidence.
 *
 * # What it does and does not read
 *
 * One call: the competition object itself. That gives the promoter, the title, the state, the
 * number sold and the winning number — every figure on the card and nothing else.
 *
 * It deliberately does not read the event log for the sealing and draw timestamps, which are the
 * page's strongest evidence. Getting them means paging five event types, which is the most
 * expensive read in the application, and a social scraper gives an image route one attempt and no
 * retry. A card that times out is a blank card, which is the state this replaces. The timestamps
 * are one click away on the page the card links to.
 *
 * The footer says what the page will show rather than asserting the conclusion. The card is drawn
 * from a single object read; the ordering argument belongs where the two digests are.
 *
 * Falls back to the untitled treatment when the chain cannot be read: no title, no figures, no
 * invented ones. A card that says less is recoverable, a card that says something unread is not.
 */
export const revalidate = 60;

interface Fields {
  organiser_legal_name: string;
  title: string;
  sold: string;
  state: number | string;
  winning_ticket: string | null;
}

/** Option<u64> arrives in more than one shape depending on serialisation. */
function optionNumber(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'string' || typeof v === 'number') return Number(v);
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('fields' in o) return optionNumber((o.fields as Record<string, unknown>)?.vec);
    if ('vec' in o) return optionNumber(o.vec);
    if (Array.isArray(o)) return optionNumber(o[0]);
  }
  return null;
}

async function readRaffle(id: string): Promise<Fields | null> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(id)) return null;
  try {
    const res = await fetch(RPC_ABSOLUTE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'sui_getObject',
        params: [id, { showContent: true }],
      }),
      next: { revalidate: 60 },
    });
    const j = (await res.json()) as { result?: { data?: { content?: { fields?: Fields } } } };
    return j.result?.data?.content?.fields ?? null;
  } catch {
    return null;
  }
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await readRaffle(id);

  const drawn = f ? Number(f.state) === STATE.DRAWN : false;
  const winning = f ? optionNumber(f.winning_ticket) : null;
  const sold = f ? Number(f.sold) : null;
  const title = f?.title ?? null;
  const promoter = f?.organiser_legal_name ?? null;
  const accent = drawn ? '#4cbb8a' : '#6be8d8';

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: '#04161d',
          backgroundImage: drawn
            ? 'radial-gradient(ellipse 80% 70% at 80% 20%, rgba(76,187,138,0.18), transparent 70%)'
            : 'radial-gradient(ellipse 80% 70% at 80% 20%, rgba(107,232,216,0.12), transparent 70%)',
          color: '#e8f1f2',
          fontFamily: 'sans-serif',
          padding: 72,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <svg viewBox="0 0 512 512" width="34" height="34">
              <rect x="64" y="64" width="384" height="384" rx="92" fill="none" stroke="#6be8d8" strokeWidth="36" />
              <rect x="196" y="28" width="120" height="40" rx="20" fill="#e8c476" />
              <circle cx="172" cy="172" r="34" fill="#6be8d8" />
              <circle cx="340" cy="172" r="34" fill="#6be8d8" />
              <circle cx="172" cy="340" r="34" fill="#6be8d8" />
              <circle cx="340" cy="340" r="34" fill="#6be8d8" />
              <circle cx="256" cy="256" r="54" fill="#e8c476" />
            </svg>
            <div style={{ display: 'flex', fontSize: 22, fontWeight: 600, marginLeft: 14 }}>
              <span>protocol</span>
              <span style={{ color: '#6be8d8' }}>x</span>
            </div>
            <div style={{ display: 'flex', fontSize: 14, letterSpacing: 2, color: '#9fb8bd', marginLeft: 10 }}>
              <span>competitions · on sui</span>
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '8px 16px',
              borderRadius: 999,
              border: `1px solid ${drawn ? 'rgba(76,187,138,0.4)' : 'rgba(107,232,216,0.35)'}`,
              color: accent,
              fontSize: 15,
              letterSpacing: 1.6,
            }}
          >
            <div style={{ display: 'flex', width: 9, height: 9, borderRadius: 9, background: accent }} />
            <span>PUBLIC VERIFICATION</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {promoter ? (
            <div style={{ fontSize: 15, letterSpacing: 3.4, color: '#6be8d8', marginBottom: 16 }}>
              {promoter.toUpperCase()}
            </div>
          ) : null}
          <div
            style={{
              fontSize: (title ?? '').length > 44 ? 50 : 62,
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: -2,
              maxWidth: 1000,
            }}
          >
            {/* No title means the object could not be read. The card says that rather than
                borrowing a name from somewhere it was not read from. */}
            {title ?? 'This competition could not be read just now'}
          </div>

          {drawn && winning !== null ? (
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 20, marginTop: 30 }}>
              <div style={{ fontSize: 19, color: '#9fb8bd', paddingBottom: 14 }}>Winning ticket</div>
              <div style={{ fontSize: 84, fontWeight: 700, color: '#e8c476', letterSpacing: -3, lineHeight: 1 }}>
                {`#${winning}`}
              </div>
              {sold === null ? null : (
                <div style={{ fontSize: 19, color: '#9fb8bd', paddingBottom: 14 }}>
                  {`drawn from ${sold.toLocaleString()}`}
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', marginTop: 30, fontSize: 21, color: '#9fb8bd' }}>
              {title === null
                ? 'Open the page to read the record straight from Sui mainnet.'
                : 'Not yet drawn. The sealing and the draw appear here as each happens.'}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', fontSize: 18, color: '#9fb8bd' }}>
          The sealing and the draw, transaction by transaction — {SITE_HOST}
        </div>
      </div>
    ),
    size,
  );
}
