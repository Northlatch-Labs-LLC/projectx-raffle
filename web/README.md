# web — the protocolx.io front end

Next.js App Router. Reads the chain directly and connects a wallet; it holds no funds and takes
no custody.

## Run it

```
npm ci
npm run dev      # http://localhost:3020
npm run check    # typecheck + tests + guardrails — all three before a push
```

## Environment

`NEXT_PUBLIC_DRAW_CREATION` gates public competition creation. It fails closed: only the exact
string `true` opens it. Unset, misspelled, `1` or `TRUE` all keep creation shut, because a typo in
an environment variable must not be able to open a legal gate.

Database credentials for the organiser records are read server-side only and never reach the
browser.

## Two things that are easy to get wrong

**The hostname is written in exactly two places** — `SITE_HOST` in `app/site.ts`, which feeds
layout metadata, robots, sitemap and the per-competition OG card, and `next.config.mjs`, which
cannot import it because build configuration loads before the app graph exists. Missing one does
not break a build or fail a test. It quietly points a canonical tag or a shared preview at a host
that is no longer ours.

**Server actions are public HTTP endpoints.** A wallet check in the page protects nothing on the
way in. Every action that reads or writes organiser data authenticates first — see
`app/lib/admin-auth.ts` — and `guardrails.py` fails the build if a new one does not.
