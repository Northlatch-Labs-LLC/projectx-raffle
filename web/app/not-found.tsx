// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import Link from 'next/link';
import { v3Fonts } from './v3/fonts';
import { V3Footer, V3Nav } from './v3/Chrome';
import s from './v3.module.css';

/**
 * Next's built-in 404 is an unstyled white page carrying one line of black text.
 *
 * Against a dark site that reads as a blank screen rather than as a message, so a stale link gets
 * reported as "the site is broken" — a visitor cannot tell a missing page from a failed one. This
 * says the same thing in the site's own costume — the v3 chrome, like every public page — and
 * offers routes that go somewhere. The mark here renders large, so it wears the full geometry.
 */
export default function NotFound() {
  return (
    <div className={`${s.page} ${v3Fonts}`} style={{ display: 'flex', flexDirection: 'column' }}>
      <V3Nav active={null} />
      <main className={s.wrap} style={{ flex: 1, width: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '72px 32px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 28, flexWrap: 'wrap' }}>
          <svg viewBox="0 0 512 512" width="96" height="96" aria-hidden="true" style={{ flexShrink: 0, opacity: 0.9 }}>
            <rect x="64" y="64" width="384" height="384" rx="92" fill="none" stroke="var(--v3-brand-vault)" strokeWidth="36" strokeDasharray="46 17" />
            <circle cx="172" cy="172" r="34" fill="var(--v3-brand-vault)" />
            <circle cx="340" cy="172" r="34" fill="var(--v3-brand-vault)" />
            <circle cx="172" cy="340" r="34" fill="var(--v3-brand-vault)" />
            <circle cx="340" cy="340" r="34" fill="var(--v3-brand-vault)" />
            <circle cx="256" cy="256" r="54" fill="var(--v3-brand-seal)" />
          </svg>
          <div>
            <p className={s.kicker} style={{ marginBottom: 10 }}>404 · Not a page</p>
            <h1 className={s.h1} style={{ fontSize: 'clamp(32px, 4.5vw, 50px)', margin: '0 0 14px' }}>
              That page is <em className={s.em}>not here.</em>
            </h1>
            <p className={s.body} style={{ margin: '0 auto 26px', maxWidth: '52ch' }}>
              The link may be old, or it may never have existed. No competition, entry or prize is
              affected by this — it is only a missing page.
            </p>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              <Link className={s.btn} href="/competitions">See competitions</Link>
              <Link className={s.btnGhost} href="/results">Every settled draw</Link>
            </div>
          </div>
        </div>
      </main>
      <V3Footer lastSettlement={null} />
    </div>
  );
}
