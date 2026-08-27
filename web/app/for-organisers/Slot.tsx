// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import fs from 'node:fs';
import path from 'node:path';
import type { ReactNode } from 'react';
import styles from './pg.module.css';

/**
 * A Precision Glass image slot.
 *
 * The approved design reserves eight image positions for generated artwork. The artwork is
 * produced outside this repository and arrives file-by-file; the page must be complete on every
 * deploy in between. So a slot renders the generated image when
 * `public/for-organisers/<id>.(webp|png|jpg)` exists at build time, and the section's vector
 * diagram otherwise — a real depiction of the same mechanism, never an empty frame. Dropping a
 * correctly named file into that directory upgrades the slot with no code change.
 */
const EXTS = ['webp', 'png', 'jpg'];

function artFor(id: string): string | null {
  for (const ext of EXTS) {
    const rel = `for-organisers/${id}.${ext}`;
    if (fs.existsSync(path.join(process.cwd(), 'public', rel))) return `/${rel}`;
  }
  return null;
}

export function Slot({ id, ratio, alt, fallback }: {
  id: string; ratio: string; alt: string; fallback: ReactNode;
}) {
  const src = artFor(id);
  return (
    <div className={styles.slotFrame} style={{ aspectRatio: ratio }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- static art, sized by the frame
        <img src={src} alt={alt} />
      ) : (
        <div className={styles.slotPlaceholder} aria-label={alt}>{fallback}</div>
      )}
    </div>
  );
}
