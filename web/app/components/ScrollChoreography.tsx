// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { useEffect } from 'react';

/**
 * The page's scroll choreography, as one observer instead of many client components.
 *
 * Server components mark elements with `data-reveal` (optionally `data-reveal-delay`, in
 * milliseconds, carried into `--reveal-delay` for the CSS to stagger children). This component
 * renders nothing; it watches those marks and stamps `data-in` when one enters the viewport.
 * All actual motion lives in CSS keyed off `[data-reveal][data-in]`, which keeps every
 * transition in the stylesheet where reduced-motion can flatten it to final frames wholesale —
 * the observer neither knows nor cares whether anything animates.
 *
 * Reveal is one-way. Elements do not hide again on scroll-out: re-running entrances on every
 * pass turns a page into a carousel, and a visitor scrolling back up is re-reading, not
 * re-arriving.
 */
export function ScrollChoreography() {
  useEffect(() => {
    const marked = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (marked.length === 0) return;

    for (const el of marked) {
      el.setAttribute('data-observed', '');
      const delay = el.dataset.revealDelay;
      if (delay) el.style.setProperty('--reveal-delay', `${delay}ms`);
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            (e.target as HTMLElement).setAttribute('data-in', '');
            io.unobserve(e.target);
          }
        }
      },
      // Fire when a moment is genuinely arriving, not at its first clipped pixel.
      { threshold: 0.18, rootMargin: '0px 0px -8% 0px' },
    );
    marked.forEach((el) => io.observe(el));

    // The sticky draw scene: scroll progress through the tall section maps to three phases,
    // stamped as data-phase for the CSS to caption. Reduced motion never reaches here visually —
    // the CSS collapses the scene to a static final frame regardless of what this stamps.
    const scene = document.querySelector<HTMLElement>('[data-scene]');
    let raf = 0;
    const onScroll = () => {
      if (!scene) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const rect = scene.getBoundingClientRect();
        const travel = rect.height - window.innerHeight;
        if (travel <= 0) {
          scene.setAttribute('data-phase', '3');
          return;
        }
        const progress = Math.min(1, Math.max(0, -rect.top / travel));
        scene.setAttribute('data-phase', progress < 1 / 3 ? '1' : progress < 2 / 3 ? '2' : '3');
      });
    };
    if (scene) {
      scene.setAttribute('data-phase', '1');
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }

    return () => {
      io.disconnect();
      if (scene) window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  return null;
}
