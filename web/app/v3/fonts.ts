// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { IBM_Plex_Mono, Instrument_Sans } from 'next/font/google';

/**
 * The v3 type system, per the Owner's ruling of 2026-08-27: display is SANS — Instrument Sans
 * semibold, exactly as the Brand Assets comp specifies — the serif direction is dead ("do not
 * build a newsletter"). Instrument Sans carries body and UI; IBM Plex Mono remains the voice of
 * the chain. Each face sits behind one CSS variable, so replacing any of them is a one-line
 * change here and nowhere else.
 */
export const display = Instrument_Sans({
  subsets: ['latin'],
  weight: ['600', '700'],
  style: ['normal', 'italic'],
  variable: '--v3-display',
});

export const sans = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--v3-sans',
});

export const mono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--v3-mono',
});

/** The class string every v3 page root carries so all three variables resolve. */
export const v3Fonts = `${display.variable} ${sans.variable} ${mono.variable}`;
