// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { memo } from 'react';

/**
 * The homepage illustration: a manifest of entries, sealed, and one row receipted.
 *
 * The first version performed the mechanism as a prize wheel — tickets orbiting a glowing ring.
 * The geometry was honest but the vocabulary was a casino's, and this identity is a clearing
 * house's. Same three beats in the same contract order, redrawn as settlement machinery: entries
 * post as rows on a ledger sheet, the sheet's border closes and takes a SEALED tab, and the
 * beacon — the instrument on the right that stands for the network's randomness — travels its
 * gauge and stops at one row, which fills confirmed green and takes a stamp.
 *
 * Every colour is a token reference so both themes get the drawing for free, and the only green
 * on the sheet is the winning row — chain-state colour on a chain-decided fact. All motion is
 * CSS on classed elements (see globals.css); `prefers-reduced-motion` drops the sequence to its
 * final frame, which is the state that carries the meaning anyway.
 */
const ROWS = [0, 1, 2, 3, 4, 5, 6, 7];
const WINNER = 4; // row "05" — the beacon stops here
const rowY = (i: number) => 44 + i * 32;

function DrawArtImpl({
  className,
  drawNumber = null,
}: {
  className?: string;
  /**
   * How many competitions this platform has created, read from the Platform object.
   *
   * `null` means not read yet, and renders as no number at all rather than a placeholder — a
   * figure nobody read must never be shown in the shape of one that was.
   */
  drawNumber?: number | null;
}) {
  return (
    <svg
      className={`drawart ${className ?? ''}`}
      viewBox="0 0 360 320"
      role="img"
      aria-label={
        drawNumber === null
          ? 'Entries post to a manifest, the list seals, and one row is receipted'
          : `Entries post to a manifest, the list seals, and one row is receipted. This platform has run ${drawNumber} draws.`
      }
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* The ledger sheet. The border is drawn on as beat two — the seal closing. */}
      <rect x="12" y="20" width="204" height="280" fill="var(--px-panel)" stroke="none" />
      <rect
        className="dm-border"
        x="12"
        y="20"
        width="204"
        height="280"
        fill="none"
        stroke="var(--px-border)"
        strokeWidth="1.5"
      />

      {/* Beat 1: entries post as rows — index, dotted leader, entry stub. */}
      {ROWS.map((i) => {
        const y = rowY(i);
        const won = i === WINNER;
        return (
          <g key={i} className="dm-row" style={{ '--i': i } as React.CSSProperties}>
            <line x1="12" y1={y + 16} x2="216" y2={y + 16} stroke="var(--px-border)" strokeOpacity="0.35" strokeWidth="1" />
            <text x="24" y={y + 4} className={`dm-index ${won ? 'dm-winindex' : ''}`}>
              {String(i + 1).padStart(2, '0')}
            </text>
            <line x1="52" y1={y} x2="176" y2={y} stroke="var(--px-border)" strokeWidth="1" strokeDasharray="1 4" />
            <rect x="180" y={y - 6} width="20" height="12" fill="var(--px-panel)" stroke="var(--px-muted)" strokeWidth="1" />
            <rect x="186" y={y - 0.75} width="8" height="1.5" fill="var(--px-muted)" />
            {won && (
              <>
                {/* The receipt: the stub fills confirmed green and the row takes a stamp. */}
                <rect className="dm-winfill" x="180" y={y - 6} width="20" height="12" fill="var(--px-prize)" />
                <rect className="dm-stamp" x="205" y={y - 1.5} width="3" height="3" fill="var(--px-prize)" />
              </>
            )}
          </g>
        );
      })}

      {/* Beat 2's tab: the sheet is sealed. */}
      <g className="dm-sealtab">
        <rect x="168" y="24" width="42" height="13" fill="var(--px-panel)" stroke="var(--px-border)" strokeWidth="1" />
        <text x="189" y="33.5" textAnchor="middle" className="dm-tab-text">
          SEALED
        </text>
      </g>

      {/* The beacon: the network's randomness as an instrument, not a wheel. Its tick travels
          the gauge and stops level with the winning row. */}
      <line className="dm-gauge" x1="288" y1="40" x2="288" y2="228" stroke="var(--px-accent)" strokeWidth="1.5" />
      <line className="dm-tick" x1="276" y1="40" x2="300" y2="40" stroke="var(--px-accent)" strokeWidth="1.5" />

      {/* Beat 3: the connecting leader from the sealed sheet to the beacon's rest. */}
      <line
        className="dm-leader"
        x1="216"
        y1={rowY(WINNER)}
        x2="276"
        y2={rowY(WINNER)}
        stroke="var(--px-prize)"
        strokeWidth="1"
        strokeDasharray="1 4"
      />

      {/* The seal badge at the beacon's foot, carrying the platform's read draw count. */}
      <g transform="translate(288 262)">
        <g className="dm-badge">
          <circle r="28" fill="var(--px-panel)" stroke="var(--px-ink)" strokeWidth="1.5" />
          <circle r="22" fill="none" stroke="var(--px-ink)" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="1 3" />
          <text x="0" y={drawNumber === null ? 4 : -5} textAnchor="middle" className="dm-badge-label">
            DRAW
          </text>
          {drawNumber !== null && (
            <text x="0" y="15" textAnchor="middle" className="dm-badge-num">
              {drawNumber}
            </text>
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
