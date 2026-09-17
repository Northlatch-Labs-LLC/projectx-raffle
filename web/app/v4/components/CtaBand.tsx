// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
//
// Lifted out of the giveaways page. Three pages render this band, and in the
// App Router a page.tsx exports a page, not a component library — importing a
// component through a route file drags that route into every consumer.

import Link from 'next/link';

export default function CtaBand() {
  return (
    <section className="border-t border-background-200/60 bg-background-50">
      <div className="mx-auto max-w-7xl px-6 lg:px-10 py-20 text-center">
        <h3 className="serif-display text-3xl md:text-5xl text-foreground-950">
          A draw your entrants don&rsquo;t argue about.
        </h3>
        <div className="mt-8 flex flex-col sm:flex-row justify-center gap-3">
          <Link
            href="/v4/contact"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-primary-500 text-background-950 hover:bg-primary-400 whitespace-nowrap cursor-pointer"
          >
            Talk to us
          </Link>
          <Link
            href="/v4/how-it-works"
            className="inline-flex items-center justify-center px-6 py-3 rounded-md border border-background-200 text-foreground-900 hover:bg-background-100 whitespace-nowrap cursor-pointer"
          >
            How it works
          </Link>
        </div>
      </div>
    </section>
  );
}
