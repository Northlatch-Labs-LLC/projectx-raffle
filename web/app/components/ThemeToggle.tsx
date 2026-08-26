// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { useEffect, useState } from 'react';

/**
 * Day / night switch.
 *
 * # Three states, not two
 *
 * "System" is the default and is a real state, not the absence of a choice — most people never
 * touch a theme control and expect the site to follow the machine. A two-way toggle that writes a
 * preference on first render takes that away from them silently, so nothing is stored until the
 * button is actually pressed.
 *
 * # Why the stored value is read before paint, not here
 *
 * A `useEffect` runs after the first paint, so a stored light preference would show one frame of
 * the dark theme first — the flash every hand-rolled theme switch has. The read happens in an
 * inline script in `layout.tsx`, before the body renders. This component only mirrors what that
 * script already decided and handles the click.
 *
 * `suppressHydrationWarning` is on the `<html>` element for the same reason: the server cannot
 * know the visitor's preference, so the attribute legitimately differs between server and client.
 */

type Choice = 'light' | 'dark' | 'system';

const KEY = 'px-theme';

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * Web Storage access can be denied outright — Safari's private mode and some enterprise policies
 * throw on `localStorage` rather than returning null. The pre-paint script in `layout.tsx` already
 * guards for it; this component did not, so the very first click threw and the theme never
 * changed. The preference is then not persisted, which is the correct degradation: the toggle
 * still works for the session.
 */
function remember(choice: Choice): void {
  try {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    /* no persistence available; the theme still applies for this session */
  }
}

function stored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function apply(choice: Choice): void {
  const root = document.documentElement;
  const dark = choice === 'dark' || (choice === 'system' && systemPrefersDark());
  root.setAttribute('data-theme', dark ? 'dark' : 'light');
  remember(choice);
}

export function ThemeToggle() {
  // `null` until mounted, so the button renders no label that could disagree with the DOM the
  // pre-paint script produced.
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    setDark(document.documentElement.getAttribute('data-theme') !== 'light');

    // Follow the system while the visitor has expressed no preference of their own. Someone whose
    // machine flips at sunset should see the site flip with it.
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (stored()) return;
      apply('system');
      setDark(mq.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const toggle = () => {
    const next: Choice = dark ? 'light' : 'dark';
    apply(next);
    setDark(next === 'dark');
  };

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggle}
      aria-pressed={dark === true}
      aria-label={dark === false ? 'Switch to dark theme' : 'Switch to light theme'}
      title={dark === false ? 'Switch to dark theme' : 'Switch to light theme'}
    >
      {/* Both glyphs are always in the DOM and one is hidden by CSS, so the control does not
          change width when it is pressed — a button that resizes under the cursor invites a
          mis-click on the thing next to it. */}
      <span className="glyph sun" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
        </svg>
      </span>
      <span className="glyph moon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5z" />
        </svg>
      </span>
    </button>
  );
}
