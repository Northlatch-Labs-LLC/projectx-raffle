// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { Fraunces, IBM_Plex_Mono, Instrument_Sans } from 'next/font/google';

/**
 * The v3 type system, decided jointly by the design and UX desks on 2026-08-27 after the Owner
 * rejected all-sans display: Fraunces carries display sizes (the promise voice — engraved-serif
 * authority against the teal night), Instrument Sans keeps body and UI (its small-size dark-mode
 * legibility was never the complaint), and IBM Plex Mono remains the data voice for everything
 * that lives on chain. Each face sits behind one CSS variable, so replacing any of them is a
 * one-line change here and nowhere else.
 */
export const display = Fraunces({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  axes: ['opsz', 'SOFT', 'WONK'],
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
