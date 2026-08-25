// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { memo } from 'react';

/**
 * A seven-segment readout, for values the contract actually returned.
 *
 * The idiom is borrowed from an instrument reference; the artwork is not. What makes a segmented
 * display worth using here is that it reads as *a machine reporting a live measurement* — which is
 * precisely this product's claim about its draws. It is used only where that is literally true:
 * time remaining, computed from the competition's own `closesAtMs`. It must never be used for a
 * figure that was not read from chain, which is the rule that made the reference's own numbers
 * (`H-3110`, `890`, `674`) unusable.
 *
 * # Why the unlit segments are drawn
 *
 * A real display's dark segments are still physically there. Drawing them at low opacity is what
 * separates this from a font that happens to look angular: the digit changes by segments lighting
 * and dimming in place, rather than by glyphs being swapped. It also fixes the width of every
 * digit for free, so a countdown never reflows as it ticks — the failure that makes a live clock
 * feel like a jitter rather than a measurement.
 *
 * # Accessibility
 *
 * The SVG is `aria-hidden`. The real value is carried by the caller on a text node, so a screen
 * reader hears "04 hours", not eighty-something path elements.
 */

/** Standard segment naming, clockwise from the top bar, `g` last. */
type Segment = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g';

/**
 * Hexagonal segments with mitred ends, which is what real displays use — a plain rectangle leaves
 * a visible square notch where two segments meet at a corner.
 */
const SHAPE: Record<Segment, string> = {
  a: '5,3 7,1 17,1 19,3 17,5 7,5',
  b: '20,4 22,6 22,18 20,20 18,18 18,6',
  f: '4,4 6,6 6,18 4,20 2,18 2,6',
  g: '5,23 7,21 17,21 19,23 17,25 7,25',
  c: '20,26 22,28 22,40 20,42 18,40 18,28',
  e: '4,26 6,28 6,40 4,42 2,40 2,28',
  d: '5,43 7,41 17,41 19,43 17,45 7,45',
};

const ORDER: Segment[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

const LIT: Record<string, readonly Segment[]> = {
  '0': ['a', 'b', 'c', 'd', 'e', 'f'],
  '1': ['b', 'c'],
  '2': ['a', 'b', 'g', 'e', 'd'],
  '3': ['a', 'b', 'g', 'c', 'd'],
  '4': ['f', 'g', 'b', 'c'],
  '5': ['a', 'f', 'g', 'c', 'd'],
  '6': ['a', 'f', 'g', 'e', 'c', 'd'],
  '7': ['a', 'b', 'c'],
  '8': ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
  '9': ['a', 'b', 'c', 'd', 'f', 'g'],
  '-': ['g'],
  ' ': [],
};

function DigitImpl({ char }: { char: string }) {
  const lit = new Set(LIT[char] ?? LIT[' ']);
  return (
    <svg className="seg" viewBox="0 0 24 46" aria-hidden="true" focusable="false">
      {ORDER.map((s) => (
        <polygon key={s} className={lit.has(s) ? 'seg-on' : 'seg-off'} points={SHAPE[s]} />
      ))}
    </svg>
  );
}

/**
 * Memoised on the character alone. Every card re-renders once a second to advance its clock, and
 * only the seconds digits actually change — without this, all eight digits of every card rebuild
 * their seven paths every tick for no reason.
 */
const Digit = memo(DigitImpl);

export function SegmentReadout({ value, urgent = false }: { value: string; urgent?: boolean }) {
  return (
    <span className={`segset ${urgent ? 'segset-urgent' : ''}`}>
      {value.split('').map((c, i) => (
        <Digit key={i} char={c} />
      ))}
    </span>
  );
}
