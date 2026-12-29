# mitionjs docs

The documentation site for [mitionjs](../../packages/mitionjs). See `CLAUDE.md` in this folder for how it's organised and the rules it follows.

```bash
pnpm dev --filter=docs   # from the repo root: http://localhost:3000
```

- Docs pages are MDX files at `app/docs/<slug>/page.mdx`. The sidebar order lives in `constants/nav.ts`.
- The request lab on the home page runs the real mitionjs package at build time (`lib/lab/run.ts`) against the example route in `lib/lab/route.ts`, so every response it shows is genuine output.
