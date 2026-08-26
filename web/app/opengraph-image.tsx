// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { ImageResponse } from 'next/og';

export const alt = 'ProtocolX — the raffle that runs in public';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/**
 * The social preview, drawn rather than screenshotted.
 *
 * It wears the settlement-layer design the site ships — bond paper, ink, hairline rules, ledger
 * rows with dotted leaders, the escrow seal — so a shared link and the page it opens read as the
 * same product. Built from divs rather than SVG or the site's CSS: this renders through Satori at
 * the edge, which supports flexbox and little else, and has no access to the stylesheet or to
 * webfonts we have not embedded — so the palette tokens are repeated here as literals (bond
 * #F4F6F8 · ink #0E1726 · custody #2451B3 · verified #177245 · hairline #D6DDE4).
 */
export default function OpengraphImage() {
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
          background: '#F4F6F8',
          color: '#0E1726',
          fontFamily: 'sans-serif',
          padding: '56px 72px',
          justifyContent: 'space-between',
        }}
      >
        {/* Masthead between the document's hairline rules. */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            borderTop: '2px solid #0E1726',
            paddingTop: 26,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, letterSpacing: 6 }}>
              <span>PROTOCOL</span>
              <span style={{ color: '#2451B3' }}>X</span>
            </div>
            <div style={{ display: 'flex', fontSize: 13, letterSpacing: 6, color: '#5b6b81', marginTop: 4 }}>
              <span>VERIFIABLE PRIZE COMPETITIONS</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexGrow: 1 }} />
          <div
            style={{
              display: 'flex',
              padding: '12px 22px',
              border: '1px solid #177245',
              borderRadius: 2,
              color: '#177245',
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: 4,
            }}
          >
            <span>ESCROWED ✓</span>
          </div>
        </div>

        {/* The headline the site opens with. */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 64, fontWeight: 700, letterSpacing: -1.5 }}>
            <span>The raffle that runs</span>
            <span>&nbsp;</span>
            <span style={{ color: '#2451B3' }}>in public.</span>
          </div>
        </div>

        {/* The ledger: label, dotted leader, value — the site's own motif. */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          {rows.map((r) => (
            <div key={r.label} style={{ display: 'flex', alignItems: 'center' }}>
              <div style={{ display: 'flex', fontSize: 26, letterSpacing: 2, color: '#0E1726' }}>
                <span>{r.label}</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  flexGrow: 1,
                  borderBottom: '3px dashed #9aa7b8',
                  margin: '0 22px',
                  height: 1,
                  transform: 'translateY(-6px)',
                }}
              />
              <div style={{ display: 'flex', fontSize: 26, fontWeight: 700, letterSpacing: 2 }}>
                <span>{r.value}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Fact rail above the bottom rule. */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            borderBottom: '2px solid #0E1726',
            paddingBottom: 26,
          }}
        >
          <div style={{ display: 'flex', fontSize: 19, letterSpacing: 1, color: '#5b6b81' }}>
            <span>Fee 2.9%, taken by the contract at settlement</span>
          </div>
          <div style={{ display: 'flex', flexGrow: 1 }} />
          <div style={{ display: 'flex', fontSize: 19, letterSpacing: 1, color: '#5b6b81' }}>
            <span>protocolx.io · Sui mainnet</span>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
