// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { ImageResponse } from 'next/og';

export const size = { width: 64, height: 64 };
export const contentType = 'image/png';

/**
 * The browser-tab icon: the ProjectX mark on the site's own ground.
 *
 * Generated rather than shipped as a .ico so it cannot drift from the brand tokens, and drawn
 * at 64px so it stays legible when the browser scales it down to 16.
 */
export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0a1220',
          borderRadius: 14,
          color: '#4da2ff',
          fontSize: 42,
          fontWeight: 700,
          fontFamily: 'sans-serif',
        }}
      >
        X
      </div>
    ),
    size,
  );
}
