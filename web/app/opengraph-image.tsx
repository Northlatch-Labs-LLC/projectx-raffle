// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { ImageResponse } from 'next/og';

export const alt = 'ProjectX Raffle — the draw happens in public';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/**
 * The social preview, drawn rather than screenshotted.
 *
 * It carries the same motif as the hero — a ring of equal entries with one drawn — so a shared
 * link and the page it opens read as the same product. Built from divs and border-radius rather
 * than SVG or the site's CSS: this renders through Satori at the edge, which supports flexbox
 * and little else, and has no access to the stylesheet or to webfonts we have not embedded.
 */
export default function OpengraphImage() {
  const tickets = [0, 1, 2, 3, 4, 5, 6, 7];
  const winner = 4;
  const R = 132;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          background: '#05080f',
          backgroundImage:
            'radial-gradient(ellipse 70% 60% at 78% 50%, rgba(61,220,151,0.16), transparent 70%),' +
            'radial-gradient(ellipse 80% 60% at 20% 0%, rgba(77,162,255,0.20), transparent 70%),' +
            'radial-gradient(ellipse 60% 60% at 0% 100%, rgba(139,107,255,0.14), transparent 70%)',
          color: '#eef3fa',
          fontFamily: 'sans-serif',
          padding: 72,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', width: 620 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 34 }}>
            <div
              style={{
                display: 'flex',
                width: 40,
                height: 40,
                borderRadius: 13,
                border: '1px solid rgba(255,255,255,0.12)',
                background: '#0a1220',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#4da2ff',
                fontSize: 22,
                fontWeight: 700,
              }}
            >
              X
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', fontSize: 21, fontWeight: 600, letterSpacing: -0.5 }}>
                <span>Project</span>
                <span style={{ color: '#4da2ff' }}>X</span>
                <span>&nbsp;Raffle</span>
              </div>
              <div style={{ fontSize: 11, letterSpacing: 4, color: '#6b7a95', marginTop: 3 }}>
                VERIFIABLE PRIZE COMPETITIONS
              </div>
            </div>
          </div>

          <div style={{ fontSize: 62, fontWeight: 700, lineHeight: 1.06, letterSpacing: -2.2 }}>
            The draw happens
          </div>
          <div style={{ fontSize: 62, fontWeight: 700, lineHeight: 1.06, letterSpacing: -2.2, color: '#8ef2ff' }}>
            in public.
          </div>

          <div style={{ fontSize: 21, lineHeight: 1.5, color: '#9dabc4', marginTop: 24, width: 560 }}>
            Entries are sealed when sales close. The winning number comes from Sui itself, and
            anyone can check the result.
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 34 }}>
            <div style={{ display: 'flex', width: 9, height: 9, borderRadius: 9, background: '#3ddc97' }} />
            <div style={{ fontSize: 16, color: '#3ddc97', letterSpacing: 0.4 }}>Live on Sui mainnet</div>
          </div>
        </div>

        {/* The mechanism: equal entries around a sealed ring, one of them drawn. */}
        <div style={{ display: 'flex', width: 360, height: 360, position: 'relative', alignItems: 'center', justifyContent: 'center' }}>
          <div
            style={{
              position: 'absolute',
              width: 316,
              height: 316,
              borderRadius: 316,
              border: '2px dashed rgba(120,170,240,0.34)',
            }}
          />
          {tickets.map((i) => {
            const a = (i / tickets.length) * Math.PI * 2 - Math.PI / 2;
            const won = i === winner;
            return (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  display: 'flex',
                  left: 180 + Math.cos(a) * R - 27,
                  top: 180 + Math.sin(a) * R - 18,
                  width: 54,
                  height: 36,
                  borderRadius: 9,
                  background: won ? '#3ddc97' : 'rgba(18,27,46,0.96)',
                  border: won ? '2px solid #8ef2ff' : '1px solid rgba(150,180,230,0.24)',
                }}
              />
            );
          })}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              width: 146,
              height: 146,
              borderRadius: 146,
              background: 'rgba(9,14,26,0.97)',
              border: '2px solid rgba(61,220,151,0.45)',
            }}
          >
            <div style={{ fontSize: 13, letterSpacing: 4, color: '#8ef2ff' }}>DRAWN</div>
            <div style={{ fontSize: 52, fontWeight: 700, marginTop: 2, letterSpacing: -2 }}>#4</div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
