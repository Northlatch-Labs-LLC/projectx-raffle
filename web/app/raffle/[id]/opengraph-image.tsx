// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
import { ImageResponse } from 'next/og';
import { DEPLOYMENT, RPC_ABSOLUTE, STATE } from '../../chain/deployments';
import { SITE_HOST } from '../../site';

export const alt = 'A ProtocolX competition';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

interface Fields {
  organiser_legal_name: string;
  title: string;
  prize: string;
  ticket_price: string;
  total_tickets: string;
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
    });
    const j = (await res.json()) as { result?: { data?: { content?: { fields?: Fields } } } };
    return j.result?.data?.content?.fields ?? null;
  } catch {
    return null;
  }
}

/**
 * The preview for one competition, drawn from that competition's own state.
 *
 * A shared link is almost always a link to a specific draw, so the generic site banner wasted
 * it. This shows the prize and the promoter while it is open, and the winning number once it
 * has been drawn — which is the thing worth sharing after the fact.
 *
 * Falls back to the site-level treatment when the chain cannot be read. A social scraper gets
 * one attempt and no retry, so failing to a plausible image beats failing to none.
 */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await readRaffle(id);

  const drawn = f ? Number(f.state) === STATE.DRAWN : false;
  const winning = f ? optionNumber(f.winning_ticket) : null;
  const sold = f ? Number(f.sold) : 0;
  const price = f ? Number(f.ticket_price) / 10 ** DEPLOYMENT.decimals : 0;
  const title = f?.title ?? 'A ProtocolX competition';
  // No read, no claims: the card that cannot be revalidated must not invent a promoter
  // or render zeros as figures — matching the verify card's refusal.
  const promoter = f?.organiser_legal_name ?? null;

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
              color: drawn ? '#4cbb8a' : '#6be8d8',
              fontSize: 15,
              letterSpacing: 1.6,
            }}
          >
            <div
              style={{
                display: 'flex',
                width: 9,
                height: 9,
                borderRadius: 9,
                background: drawn ? '#4cbb8a' : '#6be8d8',
              }}
            />
            <span>{drawn ? 'DRAWN' : 'OPEN'}</span>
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
              fontSize: title.length > 44 ? 50 : 62,
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: -2,
              maxWidth: 1000,
            }}
          >
            {title}
          </div>

          {drawn && winning !== null ? (
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 20, marginTop: 30 }}>
              <div style={{ fontSize: 19, color: '#9fb8bd', paddingBottom: 14 }}>Winning ticket</div>
              <div style={{ fontSize: 84, fontWeight: 700, color: '#e8c476', letterSpacing: -3, lineHeight: 1 }}>
                {`#${winning}`}
              </div>
              <div style={{ fontSize: 19, color: '#9fb8bd', paddingBottom: 14 }}>
                {`drawn from ${sold.toLocaleString()}`}
              </div>
            </div>
          ) : f ? (
            <div style={{ display: 'flex', gap: 40, marginTop: 30, fontSize: 21, color: '#9fb8bd' }}>
              <div style={{ display: 'flex', gap: 9 }}>
                <span style={{ color: '#e8f1f2', fontWeight: 600 }}>{price}</span>
                <span>{`${DEPLOYMENT.symbol} a ticket`}</span>
              </div>
              <div style={{ display: 'flex', gap: 9 }}>
                <span style={{ color: '#e8f1f2', fontWeight: 600 }}>{sold.toLocaleString()}</span>
                <span>sold</span>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', marginTop: 30, fontSize: 21, color: '#9fb8bd' }}>
              Open the page to read this competition straight from Sui mainnet.
            </div>
          )}
        </div>

        <div style={{ display: 'flex', fontSize: 18, color: '#9fb8bd' }}>
          The draw happens in public — {SITE_HOST}
        </div>
      </div>
    ),
    size,
  );
}
