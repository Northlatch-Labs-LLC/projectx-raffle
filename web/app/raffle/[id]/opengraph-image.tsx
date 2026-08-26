// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { ImageResponse } from 'next/og';
import { DEPLOYMENT, RPC, STATE } from '../../chain/deployments';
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
    const res = await fetch(RPC, {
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
  const promoter = f?.organiser_legal_name ?? 'ProjectX Protocol';

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: '#05080f',
          backgroundImage: drawn
            ? 'radial-gradient(ellipse 80% 70% at 80% 20%, rgba(61,220,151,0.20), transparent 70%)'
            : 'radial-gradient(ellipse 80% 70% at 80% 20%, rgba(77,162,255,0.22), transparent 70%)',
          color: '#eef3fa',
          fontFamily: 'sans-serif',
          padding: 72,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', fontSize: 20, fontWeight: 600 }}>
            <span>Protocol</span>
            <span style={{ color: '#4da2ff' }}>X</span>
            <span>&nbsp;Raffle</span>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '8px 16px',
              borderRadius: 999,
              border: `1px solid ${drawn ? 'rgba(61,220,151,0.4)' : 'rgba(77,162,255,0.4)'}`,
              color: drawn ? '#3ddc97' : '#4da2ff',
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
                background: drawn ? '#3ddc97' : '#4da2ff',
              }}
            />
            <span>{drawn ? 'DRAWN' : 'OPEN'}</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 15, letterSpacing: 3.4, color: '#3fd8f5', marginBottom: 16 }}>
            {promoter.toUpperCase()}
          </div>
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
              <div style={{ fontSize: 19, color: '#9dabc4', paddingBottom: 14 }}>Winning ticket</div>
              <div style={{ fontSize: 84, fontWeight: 700, color: '#3ddc97', letterSpacing: -3, lineHeight: 1 }}>
                {`#${winning}`}
              </div>
              <div style={{ fontSize: 19, color: '#9dabc4', paddingBottom: 14 }}>
                {`drawn from ${sold.toLocaleString()}`}
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 40, marginTop: 30, fontSize: 21, color: '#9dabc4' }}>
              <div style={{ display: 'flex', gap: 9 }}>
                <span style={{ color: '#eef3fa', fontWeight: 600 }}>{price}</span>
                <span>{`${DEPLOYMENT.symbol} a ticket`}</span>
              </div>
              <div style={{ display: 'flex', gap: 9 }}>
                <span style={{ color: '#eef3fa', fontWeight: 600 }}>{sold.toLocaleString()}</span>
                <span>sold</span>
              </div>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', fontSize: 18, color: '#6b7a95' }}>
          The draw happens in public — {SITE_HOST}
        </div>
      </div>
    ),
    size,
  );
}
