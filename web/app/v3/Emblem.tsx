// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { useEffect, useId, useState } from 'react';

/**
 * The live emblems from Brand Assets v1: the Draw Vault with the contract's identity written
 * around it in the chain's own voice. The "-live" in the asset names is the circulation — the
 * ring text travels its path — done here with SMIL on `startOffset`, which CSS cannot animate.
 * SMIL ignores `prefers-reduced-motion`, so the animation is added only after hydration and only
 * when the visitor has not asked for reduced motion; the server renders the still emblem, which
 * matches the department asset files in operations/brand-pack (the kit moved off the website per the Owner; the interior geometry follows his generated asset, which optically compensates for the thin text border).
 *
 * The ring carries the FULL original package id — an address on this brand must resolve on an
 * explorer, so the designer's 20-byte trim was replaced and the type retuned (font-size and
 * letter-spacing measured against each path's true length in-browser, IBM Plex Mono loaded), so
 * the ring still closes seamlessly. Editing the string means re-measuring the spacing. Two textPaths a full path-length
 * apart make the loop continuous. Colours ride the same brand tokens as V3BrandMark, so the
 * light theme gets the sanctioned light colourway.
 */

const RING = 'SUI MAINNET · 0x44a9e92e005b9375750045304268ea57e86f8a16a68dfac41f593d771cf40a6a · SEALED · DRAWN · SETTLED · ';
const RING_FONT = "var(--v3-mono), 'IBM Plex Mono', Menlo, monospace";

/** True once the client knows motion is welcome; false on the server and under reduced motion. */
function useMotion(): boolean {
  const [motion, setMotion] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setMotion(!mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);
  return motion;
}

function RingText({ pathId, fontSize, spacing, fill, dur, motion }: {
  pathId: string; fontSize: number; spacing: number; fill: string; dur: string; motion: boolean;
}) {
  return (
    <>
      {['0%', '-100%'].map((start) => (
        <text key={start} fontSize={fontSize} letterSpacing={spacing} fill={fill} style={{ fontFamily: RING_FONT }}>
          <textPath href={`#${pathId}`} startOffset={start}>
            {RING}
            {motion && (
              <animate
                attributeName="startOffset"
                from={start}
                to={start === '0%' ? '100%' : '0%'}
                dur={dur}
                repeatCount="indefinite"
              />
            )}
          </textPath>
        </text>
      ))}
    </>
  );
}

/** The primary emblem — the contract address IS the vault's border. */
export function V3EmblemBorder({ size = 230 }: { size?: number }) {
  const pathId = useId().replace(/[^a-zA-Z0-9_-]/g, '') + 'vp';
  const motion = useMotion();
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} aria-hidden="true">
      <defs>
        <path
          id={pathId}
          d="M256,64 H356 A92,92 0 0 1 448,156 V356 A92,92 0 0 1 356,448 H156 A92,92 0 0 1 64,356 V156 A92,92 0 0 1 156,64 H256"
          fill="none"
        />
      </defs>
      <RingText pathId={pathId} fontSize={16} spacing={3.016} fill="var(--v3-brand-vault)" dur="60s" motion={motion} />
      <rect x="196" y="36" width="120" height="38" rx="19" fill="var(--v3-brand-seal)" />
      <circle cx="178" cy="178" r="36" fill="var(--v3-brand-vault)" />
      <circle cx="334" cy="178" r="36" fill="var(--v3-brand-vault)" />
      <circle cx="178" cy="334" r="36" fill="var(--v3-brand-vault)" />
      <circle cx="334" cy="334" r="36" fill="var(--v3-brand-vault)" />
      <circle cx="256" cy="256" r="58" fill="var(--v3-brand-seal)" />
    </svg>
  );
}

/** The secondary emblem — the address orbits the chain-block vault. */
export function V3EmblemOrbit({ size = 230 }: { size?: number }) {
  const pathId = useId().replace(/[^a-zA-Z0-9_-]/g, '') + 'rp';
  const motion = useMotion();
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} aria-hidden="true">
      <defs>
        <path
          id={pathId}
          d="M256,36 H366 A110,110 0 0 1 476,146 V366 A110,110 0 0 1 366,476 H146 A110,110 0 0 1 36,366 V146 A110,110 0 0 1 146,36 H256"
          fill="none"
        />
      </defs>
      <g opacity={0.7}>
        <RingText pathId={pathId} fontSize={18} spacing={3.582} fill="var(--v3-brand-vault)" dur="60s" motion={motion} />
      </g>
      <g transform="translate(256,256) scale(0.62) translate(-256,-256)">
        <rect x="64" y="64" width="384" height="384" rx="92" fill="none" stroke="var(--v3-brand-vault)" strokeWidth="36" strokeDasharray="46 17" />
        <rect x="196" y="28" width="120" height="40" rx="20" fill="var(--v3-brand-seal)" />
        <circle cx="172" cy="172" r="34" fill="var(--v3-brand-vault)" />
        <circle cx="340" cy="172" r="34" fill="var(--v3-brand-vault)" />
        <circle cx="172" cy="340" r="34" fill="var(--v3-brand-vault)" />
        <circle cx="340" cy="340" r="34" fill="var(--v3-brand-vault)" />
        <circle cx="256" cy="256" r="54" fill="var(--v3-brand-seal)" />
      </g>
    </svg>
  );
}
