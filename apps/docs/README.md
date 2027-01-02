# mitionjs docs

The documentation site for [mitionjs](../../packages/mitionjs). See `CLAUDE.md` in this folder for how it's organised and the rules it follows.

```bash
pnpm dev --filter=docs   # from the repo root: http://localhost:3000
```

- Docs pages are MDX files at `app/docs/<slug>/page.mdx`. The sidebar order lives in `constants/nav.ts`.
- The request lab on the home page runs the real mitionjs package at build time (`lib/lab/run.ts`) against the example route in `lib/lab/route.ts`, so every response it shows is genuine output.

## Deploying

The site is fully static. On Vercel, create a project with **Root Directory** `apps/docs`; the framework, build command and Turborepo are detected.

| Variable                   | Required                                     | Purpose                                                                                                             |
| -------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `SITE_URL`                 | Off Vercel, or to override the Vercel domain | The public origin, e.g. `https://mitionjs.dev`. Used for canonical URLs, the sitemap, robots.txt and link previews. |
| `GOOGLE_SITE_VERIFICATION` | No                                           | The `content` of Google Search Console's "HTML tag" verification. Adds the meta tag to every page.                  |

Keep the project's **Bot Protection** (Firewall, managed rules) on "log" or off. Set to "challenge", it answers link-preview bots (iMessage, WhatsApp, Slack, LinkedIn) with a checkpoint page, so shared links show no preview.

On Vercel, `VERCEL_PROJECT_PRODUCTION_URL` supplies the origin when `SITE_URL` isn't set, and preview deployments are kept out of search results. An invalid value fails the build. Without either variable the build uses `http://localhost:3000`, which is only right for local builds.
