// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
import { ImageResponse } from 'next/og';
import { DEPLOYMENT, RPC_ABSOLUTE } from './chain/deployments';

export const alt = 'ProtocolX — the draw that runs in public';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/**
 * The social preview, drawn rather than screenshotted, wearing the v3 costume the site ships —
 * abyss ground, aqua accent, gold only where something is sealed, and the Draw Vault mark from
 * Brand Assets v1 — so a shared link and the page it opens read as the same product.
 *
 * Built from divs plus one inline SVG: this renders through Satori at the edge, which supports
 * flexbox and SVG and little else, and has no access to the stylesheet or to webfonts we have
 * not embedded — so the brand tokens are repeated here as literals (abyss #04161d · panel
 * #06202b · aqua #6be8d8 · gold #e8c476 · ice #e8f1f2 · mist #9fb8bd).
 */
/** The fee is read live, like everywhere else on the site — the card never asserts a number
 *  the contract doesn't back. A failed read drops the figure, not the honesty. */
async function readFeePercent(): Promise<string | null> {
  try {
    const res = await fetch(RPC_ABSOLUTE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'sui_getObject',
        params: [DEPLOYMENT.platformId, { showContent: true }],
      }),
    });
    const j = (await res.json()) as { result?: { data?: { content?: { fields?: { fee_bps?: string | number } } } } };
    const bps = j.result?.data?.content?.fields?.fee_bps;
    if (bps == null) return null;
    const n = Number(bps);
    return Number.isFinite(n) ? `${(n / 100).toFixed(1)}%` : null;
  } catch {
    return null;
  }
}

export default async function OpengraphImage() {
  const fee = await readFeePercent();
  const rows = [
    { label: 'TICKET FUNDS', value: 'CONTRACT ESCROW' },
    { label: 'WINNER', value: 'DRAWN ON-CHAIN' },
    { label: 'UNFILLED', value: 'FULL REFUND' },
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          background: '#04161d',
          color: '#e8f1f2',
          fontFamily: 'sans-serif',
          padding: '52px 72px',
          justifyContent: 'space-between',
        }}
      >
        {/* Masthead: the Draw Vault mark and the lowercase wordmark, live-line at right. */}
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <svg viewBox="0 0 512 512" width="64" height="64">
            <rect x="64" y="64" width="384" height="384" rx="92" fill="none" stroke="#6be8d8" strokeWidth="36" />
            <rect x="196" y="28" width="120" height="40" rx="20" fill="#e8c476" />
            <circle cx="172" cy="172" r="34" fill="#6be8d8" />
            <circle cx="340" cy="172" r="34" fill="#6be8d8" />
            <circle cx="172" cy="340" r="34" fill="#6be8d8" />
            <circle cx="340" cy="340" r="34" fill="#6be8d8" />
            <circle cx="256" cy="256" r="54" fill="#e8c476" />
          </svg>
          <div style={{ display: 'flex', alignItems: 'baseline', marginLeft: 22 }}>
            <div style={{ display: 'flex', fontSize: 40, fontWeight: 600 }}>
              <span>protocol</span>
              <span style={{ color: '#6be8d8' }}>x</span>
            </div>
            <div style={{ display: 'flex', fontSize: 16, letterSpacing: 3, color: '#9fb8bd', marginLeft: 14 }}>
              <span>competitions · on sui</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexGrow: 1 }} />
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '10px 20px',
              border: '1px solid rgba(107,232,216,0.35)',
              borderRadius: 999,
              color: '#6be8d8',
              fontSize: 18,
              letterSpacing: 3,
            }}
          >
            <div style={{ display: 'flex', width: 9, height: 9, borderRadius: 9, background: '#6be8d8', marginRight: 12 }} />
            <span>LIVE · SUI MAINNET</span>
          </div>
        </div>

        {/* The headline the site opens with — the emphasised clause in aqua italic. */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 66, fontWeight: 600, letterSpacing: -1.5 }}>
            <span>The draw that runs</span>
            <span>&nbsp;</span>
            <span style={{ color: '#6be8d8', fontStyle: 'italic' }}>in public.</span>
          </div>
        </div>

        {/* The ledger in glass: label, dashed rail (money in motion), value. */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
            background: '#06202b',
            border: '1px solid rgba(107,232,216,0.16)',
            borderRadius: 16,
            padding: '30px 38px',
          }}
        >
          {rows.map((r) => (
            <div key={r.label} style={{ display: 'flex', alignItems: 'center' }}>
              <div style={{ display: 'flex', fontSize: 24, letterSpacing: 3, color: '#9fb8bd' }}>
                <span>{r.label}</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  flexGrow: 1,
                  borderBottom: '2px dashed rgba(159,184,189,0.4)',
                  margin: '0 24px',
                  height: 1,
                  transform: 'translateY(-5px)',
                }}
              />
              <div style={{ display: 'flex', fontSize: 24, fontWeight: 700, letterSpacing: 3, color: '#e8c476' }}>
                <span>{r.value}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Fact rail. */}
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div style={{ display: 'flex', fontSize: 19, letterSpacing: 1, color: '#9fb8bd' }}>
            <span>{fee ? `Fee ${fee}, locked at creation, claimed from escrow after the draw` : 'The fee is locked at creation, claimed from escrow after the draw'}</span>
          </div>
          <div style={{ display: 'flex', flexGrow: 1 }} />
          <div style={{ display: 'flex', fontSize: 19, letterSpacing: 1, color: '#9fb8bd' }}>
            <span>protocolx.io · Sui mainnet</span>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
