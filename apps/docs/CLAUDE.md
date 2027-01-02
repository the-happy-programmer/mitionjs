# Docs website rules (Next.js)

Rules for `apps/docs`, on top of the root `CLAUDE.md`.

## Purpose

The site explains mitionjs and proves its claims. The home page's request lab runs the real package at build time, so what it shows is genuine output. Never fake library output.

## Structure

| Path                       | Contents                                                                                |
| -------------------------- | --------------------------------------------------------------------------------------- |
| `app/`                     | Routes only: layouts, pages and `globals.css` (MDX prose styles).                       |
| `app/docs/<slug>/page.mdx` | One docs page per folder. Each exports `metadata` from `docMetadata`.                   |
| `components/`              | React components used only by the site.                                                 |
| `lib/`                     | Server logic (the lab runner) and example code shown on the site.                       |
| `constants/`               | Site data split by domain: `site.ts`, `nav.ts`, `home.ts`, `lab.ts`, `og.ts`, `env.ts`. |
| `types/`                   | Types split by domain.                                                                  |
| `mdx-components.tsx`       | How Markdown elements render. Required by `@next/mdx`.                                  |

Shared, reusable UI (shadcn components, code blocks, callouts, the theme switcher, the theme itself) belongs in `packages/ui`, not here.

## SEO and link previews

- Every page sets its metadata with `pageMetadata()` or `docMetadata()` from `lib/metadata.ts`: title, description, canonical URL and Open Graph tags. Next.js replaces a layout's `openGraph` rather than merging it, so don't set `openGraph` by hand.
- The public origin comes from `siteUrl()` in `lib/site.ts`: `SITE_URL`, else Vercel's production domain, else localhost. Its environment variables are validated by `SITE_ENV_SCHEMA` in `constants/env.ts`; add any new one there and to `env` in `turbo.json`.
- `app/sitemap.ts` lists the home page plus `NAV`. `app/robots.ts` and the root layout block indexing on Vercel preview builds; production builds allow large image previews and full snippets.
- Link previews are rendered at build time by `renderOgImage()` in `lib/og-image.tsx`: `app/opengraph-image.tsx` for the home page, and `app/og/[...path]/route.tsx` for each docs page (its section and title from `NAV`, served at `/og` plus the page's path). Their colours mirror the theme in `constants/og.ts`, because generated images can't read CSS variables.
- `app/apple-icon.tsx` draws the iOS icon from `app/icon.svg`, so change the favicon there only.
- The home page carries JSON-LD (`lib/structured-data.ts`, rendered by `components/json-ld.tsx`): `WebSite`, which gives search results the site's name, and `SoftwareSourceCode`. `JsonLd` renders the JSON as the script's text, so it needs no `dangerouslySetInnerHTML`.
- The Vercel firewall must let link-preview bots through. Bot protection set to "challenge" answers them with a checkpoint page, and previews show nothing.

## Server and client components

- **Server components by default.** Add `"use client"` only to components that need state, effects, event handlers or browser APIs, and keep those components small and close to the leaves of the tree.
- **Do the work on the server.** Highlighting, parsing, file reads and running the lab happen at build time. Pass client components only the props they render.
- Client components import types, not values, from server modules. Files that must never reach the browser start with `import "server-only";`.
- Every page is static. A change that makes a page dynamic needs a reason in the change description.

## Adding a docs page

1. Create `app/docs/<slug>/page.mdx` starting with `export const metadata = docMetadata("/docs/<slug>", "…");` (imported from `@/lib/metadata`) and a single `# Heading`. The description is one or two sentences for search results and link previews; write a distinct one per page.
2. Add it to `NAV` in `constants/nav.ts`. The sidebar, previous/next links, page title and sitemap all come from there, and the build fails if a page is missing from it.
3. Make sure every code sample matches the current library API. If a sample can't be checked by building it, check it against the tests.

## Security

- **Response headers** for the site are set in `next.config.js` (`headers()`): CSP, HSTS, `nosniff`, `frame-ancestors 'none'`, a referrer policy and a permissions policy. Don't weaken them without a reason recorded next to the change.
- **No third-party scripts**, trackers, embeds or remote fonts. Fonts are self-hosted with `next/font`.
- **No API routes** unless a page needs one. A route that exists only as a demo is attack surface.
- **`dangerouslySetInnerHTML`** is used only for Shiki output generated on the server (see root rules). The HTML never comes from request data.
- **External links** opened in a new tab use `rel="noopener noreferrer"`.

## Styling

- **shadcn/ui on Tailwind v4.** The theme (preset `b1PzgO`: Nova style, neutral base, blue accent, Inter, with `--radius: 0`) lives in `packages/ui/src/styles/globals.css`. `app/globals.css` imports it, so keep that import first.
- **Add shadcn components to `packages/ui`**: run `pnpm dlx shadcn@latest add <name>` inside `packages/ui`, then import them as `@repo/ui/components/<name>`. Don't copy component code into the site.
- Style with Tailwind utilities that use theme colours (`bg-card`, `text-muted-foreground`, `border-primary/30`). No hex, `rgb()` or `oklch()` values outside the theme file. When a class string repeats, put it in a local constant or a component.
- Custom CSS goes in `app/globals.css` inside `@layer components`, and only for what utilities can't express (MDX prose).
- **Accent text uses `text-link`** (`var(--link)`), never `text-primary`. `--primary` is a fill colour (buttons) and is too dark to read as text on the dark background.
- **Code colours** are the `--syntax-*` tokens in the theme, inspired by Tokyo Night and tuned per theme so every token passes WCAG AA (4.5:1) on the code background. Check contrast when changing one.
- **Both themes always.** Check every change in light and dark. Use `dark:` variants only when a theme colour can't do the job. The switcher (`ThemeToggle`, or the D key) comes from `next-themes`.
- **Exposed grid.** Every page is built from `GridRow` bands (`components/grid-row.tsx`) stacked with no gap: each draws a rule across the whole window, rails either side of the `max-w-6xl` content, and a plus mark where they meet. Inside a row, split cells with lines, not gaps: `divide-x`/`divide-y`, or `gap-px bg-border` with `bg-background` cells. Content sits flush against the lines; panels and code blocks inside a row drop their own outer border (`border-0 my-0`) so lines are never doubled.
- **Everything is square.** Panels, code blocks, callouts, tables, cells and buttons all have square corners: the theme sets `--radius: 0`. Don't add `rounded-*` classes; `rounded-full` is allowed only for something that is truly round.
- **Docs pages** follow the grid too: the sidebar is a column of cells divided by lines (below `md` it folds into a sticky bar naming the current page, which opens the list over the content), and a page's title band and each `h2` are ruled off across the whole content column. Those rules reach past the text and `main` clips them (`overflow-x-clip`), so keep that class when changing the layout.
- **The home page hero** draws one column per check, straight from `STAGES`, so adding or renaming a check updates it. Its trace is the page's one load-time animation.
- **Selected states** are cells, not accents: a filled `bg-muted` row with lines above and below (the docs sidebar), or a filled square radio (the lab's request picker).
- **The GitHub star count** in the header comes from GitHub's API once per build (`lib/github.ts`), validated by `GITHUB_REPO_SCHEMA`. If GitHub can't be reached the header leaves the number out, and the build still passes. Don't add a revalidate: the home page's lab reads its source file from disk, which only exists at build time.
- **Shared lines.** The header's logo cell is as wide as the docs sidebar (`md:w-60` and `15rem`), so its line continues down the docs. Keep the two in step.
- **Code samples** go through `CodeBlock`, which shows the language logo (Simple Icons) and highlights with the theme's syntax colours. Add a language by extending `CODE_LANGS` and `CODE_LANGUAGES` in `packages/ui/src/constants/`.
- **Icons** come from `lucide-react` (the preset's icon library). Brand logos come from `simple-icons`.
- Layout is responsive down to 320px wide. Check at 390px and 1440px.

## Accessibility

- Use semantic HTML first (`nav`, `main`, `article`, headings in order, lists, `dl` for term/description pairs), and ARIA only where HTML can't express the role.
- Every interactive element is reachable by keyboard and has a visible focus style.
- Respect `prefers-reduced-motion`. Motion only responds to what a user did, except for at most one load-time moment.
- Text contrast meets WCAG AA in both light and dark mode.

## Writing

- Sentence case for headings, buttons and labels. Plain words, active voice, no marketing filler.
- Describe what something does for the reader ("Refuses cross-site form posts"), not how it is implemented.
- Errors in examples say what went wrong and what to do.
