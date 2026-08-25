// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import Link from 'next/link';
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';

/**
 * Next's built-in 404 is an unstyled white page carrying one line of black text.
 *
 * Against a dark site that reads as a blank screen rather than as a message, so a stale link gets
 * reported as "the site is broken" — a visitor cannot tell a missing page from a failed one. This
 * says the same thing in the site's own clothes and offers routes that go somewhere.
 */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="home">
        <section className="hero">
          <p className="eyebrow">404</p>
          <h1>That page is not here.</h1>
          <p className="lede">
            The link may be old, or it may never have existed. No competition, entry or prize is
            affected by this — it is only a missing page.
          </p>
          <div className="herocta">
            <Link className="go" href="/">
              See competitions
            </Link>
            <Link className="go ghost" href="/organiser/apply">
              Run a competition
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
