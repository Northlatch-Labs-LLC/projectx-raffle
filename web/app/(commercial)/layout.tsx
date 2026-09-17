// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude

/**
 * The commercial surface's own shell.
 *
 * `v4-root` is load-bearing, not cosmetic: the app shell in globals.css caps
 * `main` at 60rem and pads `body`, which is right for a competition page and
 * wrong for a page designed full-bleed at 80rem. The class is what these pages
 * opt out through.
 *
 * Nav is a client component because it listens for scroll and reads the path.
 * Everything below it stays a server component, so the chain reads on the home
 * page happen before the HTML is sent rather than in the visitor's browser.
 */

import type { ReactNode } from 'react';
import Nav from './components/Nav';
import Footer from './components/Footer';

export default function V4Layout({ children }: { children: ReactNode }) {
  return (
    <div className="v4-root min-h-screen bg-background-950 text-foreground-900 flex flex-col">
      <Nav />
      <main className="flex-1 pt-16">{children}</main>
      <Footer />
    </div>
  );
}
