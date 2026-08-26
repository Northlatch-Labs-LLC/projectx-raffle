// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { memo } from 'react';

/**
 * The homepage illustration: entries settle, the list seals, a number arrives.
 *
 * It performs the mechanism rather than decorating the page — three beats in the order the
 * contract runs them, once on load. Deliberately literal: the tickets are a ring of equal
 * weights, the dashed circle is the seal closing over them, and exactly one is lit at the end.
 *
 * All motion is CSS on classed elements (see globals.css) so `prefers-reduced-motion` can drop
 * the whole sequence to its final frame, which is the state that carries the meaning anyway.
 */
function DrawArtImpl({
  className,
  drawNumber = null,
}: {
  className?: string;
  /**
   * How many competitions this platform has created, read from the Platform object.
   *
   * `null` means not read yet, and renders as no number at all rather than a placeholder — a
   * figure nobody read must never be shown in the shape of one that was. The previous version
   * hard-coded `#4`, which looked exactly like a result and was not one.
   */
  drawNumber?: number | null;
}) {
  const tickets = [0, 1, 2, 3, 4, 5, 6, 7];
  const winner = 4;
  const angle = (i: number) => (i / tickets.length) * Math.PI * 2 - Math.PI / 2;

  return (
    <svg
      className={`drawart ${className ?? ''}`}
      /* Cropped to the figure. The box was 640×340 while everything drawn sits inside a 280px
         circle centred at (320,170) — over half the width was empty, which was invisible when the
         art spanned the page and wasteful once it moved into a column beside the headline, where
         the padding shrank the circle rather than the margins. 320 wide keeps 20px of air around
         a 280px figure. Coordinates are unchanged; only the window onto them moved. */
      viewBox="160 10 320 320"
      role="img"
      aria-label={
        drawNumber === null
          ? 'Entries settle into a sealed list, and one is drawn from it'
          : `Entries settle into a sealed list, and one is drawn from it. This platform has run ${drawNumber} draws.`
      }
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="da-seal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4da2ff" />
          <stop offset="60%" stopColor="#3fd8f5" />
          <stop offset="100%" stopColor="#8b6bff" />
        </linearGradient>
        <linearGradient id="da-win" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8ef2ff" />
          <stop offset="100%" stopColor="#3ddc97" />
        </linearGradient>
        <radialGradient id="da-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#3ddc97" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#3ddc97" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle className="da-glow" cx="320" cy="170" r="140" fill="url(#da-glow)" />

      {/* Beat 2: the seal closing. Drawn as a stroke so it can be animated as one. */}
      <circle
        className="da-seal"
        cx="320"
        cy="170"
        r="120"
        fill="none"
        stroke="url(#da-seal)"
        strokeWidth="1.5"
        strokeDasharray="4 9"
        strokeLinecap="round"
        transform="rotate(-90 320 170)"
      />
      <circle cx="320" cy="170" r="104" fill="none" stroke="rgba(150,180,230,0.12)" strokeWidth="1" />

      {/* Beat 1: entries settling into equal positions. */}
      {tickets.map((i) => {
        const a = angle(i);
        const x = 320 + Math.cos(a) * 104;
        const y = 170 + Math.sin(a) * 104;
        const won = i === winner;
        // Position lives on the outer group as an SVG attribute; the animation lives on the
        // inner one as a CSS transform. They cannot share an element — a CSS transform replaces
        // the attribute outright, which collapsed every ticket onto the viewBox origin.
        return (
          <g key={i} transform={`translate(${x} ${y}) rotate(${(a * 180) / Math.PI + 90})`}>
          <g
            className={`da-ticket ${won ? 'da-ticket-win' : ''}`}
            style={{ '--i': i } as React.CSSProperties}
          >
            <rect
              x="-20"
              y="-13.5"
              width="40"
              height="27"
              rx="5"
              fill={won ? 'url(#da-win)' : 'rgba(18,27,46,0.96)'}
              stroke={won ? 'none' : 'rgba(150,180,230,0.2)'}
            />
            <circle cx="-20" cy="0" r="3" fill="#05080f" />
            <circle cx="20" cy="0" r="3" fill="#05080f" />
            <rect x="-9" y="-4.5" width="18" height="2" rx="1"
              fill={won ? 'rgba(5,8,15,0.6)' : 'rgba(157,171,196,0.45)'} />
            <rect x="-9" y="1.5" width="11" height="2" rx="1"
              fill={won ? 'rgba(5,8,15,0.4)' : 'rgba(157,171,196,0.26)'} />
          </g>
          </g>
        );
      })}

      {/* Beat 3: the pick. The line is drawn from centre to the winning entry. */}
      <line
        className="da-pick"
        x1="320"
        y1="170"
        x2={320 + Math.cos(angle(winner)) * 82}
        y2={170 + Math.sin(angle(winner)) * 82}
        stroke="#3ddc97"
        strokeWidth="1.5"
      />

      <g transform="translate(320 170)">
      <g className="da-core">
        <circle r="46" className="da-core-disc" stroke="rgba(61,220,151,0.4)" strokeWidth="1.5" />
        <text x="0" y={drawNumber === null ? 8 : -6} textAnchor="middle" className="da-core-label">
          DRAW
        </text>
        {drawNumber !== null && (
          <text x="0" y="20" textAnchor="middle" className="da-core-num">{drawNumber}</text>
        )}
      </g>
      </g>
    </svg>
  );
}

/**
 * Memoised deliberately. The homepage re-renders once a second to tick its countdowns, which
 * replaced these nodes and restarted the sequence from the top every second — the animation
 * never got past its own delay, so the illustration sat blank. Nothing here depends on time;
 * `drawNumber` changes only when a competition is created, so it does not defeat the memo.
 */
export const DrawArt = memo(DrawArtImpl);
