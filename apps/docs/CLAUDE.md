# Docs website rules (Next.js)

Rules for `apps/docs`, on top of the root `CLAUDE.md`.

## Purpose

The site explains mitionjs and proves its claims. The home page's request lab runs the real package at build time, so what it shows is genuine output. Never fake library output.

## Structure

| Path                       | Contents                                                             |
| -------------------------- | -------------------------------------------------------------------- |
| `app/`                     | Routes only: layouts, pages and `globals.css` (MDX prose styles).    |
| `app/docs/<slug>/page.mdx` | One docs page per folder. Each exports `metadata` with a `title`.    |
| `components/`              | React components used only by the site.                              |
| `lib/`                     | Server logic (the lab runner) and example code shown on the site.    |
| `constants/`               | Site data split by domain: `site.ts`, `nav.ts`, `home.ts`, `lab.ts`. |
| `types/`                   | Types split by domain.                                               |
| `mdx-components.tsx`       | How Markdown elements render. Required by `@next/mdx`.               |

Shared, reusable UI (shadcn components, code blocks, callouts, the theme switcher, the theme itself) belongs in `packages/ui`, not here.

## Server and client components

- **Server components by default.** Add `"use client"` only to components that need state, effects, event handlers or browser APIs, and keep those components small and close to the leaves of the tree.
- **Do the work on the server.** Highlighting, parsing, file reads and running the lab happen at build time. Pass client components only the props they render.
- Client components import types, not values, from server modules. Files that must never reach the browser start with `import "server-only";`.
- Every page is static. A change that makes a page dynamic needs a reason in the change description.

## Adding a docs page

1. Create `app/docs/<slug>/page.mdx` starting with `export const metadata = { title: "…" };` and a single `# Heading`.
2. Add it to `NAV` in `constants/nav.ts`. The sidebar and previous/next links both come from there.
3. Make sure every code sample matches the current library API. If a sample can't be checked by building it, check it against the tests.

## Security

- **Response headers** for the site are set in `next.config.js` (`headers()`): CSP, HSTS, `nosniff`, `frame-ancestors 'none'`, a referrer policy and a permissions policy. Don't weaken them without a reason recorded next to the change.
- **No third-party scripts**, trackers, embeds or remote fonts. Fonts are self-hosted with `next/font`.
- **No API routes** unless a page needs one. A route that exists only as a demo is attack surface.
- **`dangerouslySetInnerHTML`** is used only for Shiki output generated on the server (see root rules). The HTML never comes from request data.
- **External links** opened in a new tab use `rel="noopener noreferrer"`.

## Styling

- **shadcn/ui on Tailwind v4.** The theme (preset `b1PzgO`: Nova style, neutral base, blue accent, Inter, small radius) lives in `packages/ui/src/styles/globals.css`. `app/globals.css` imports it, so keep that import first.
- **Add shadcn components to `packages/ui`**: run `pnpm dlx shadcn@latest add <name>` inside `packages/ui`, then import them as `@repo/ui/components/<name>`. Don't copy component code into the site.
- Style with Tailwind utilities that use theme colours (`bg-card`, `text-muted-foreground`, `border-primary/30`). No hex, `rgb()` or `oklch()` values outside the theme file. When a class string repeats, put it in a local constant or a component.
- Custom CSS goes in `app/globals.css` inside `@layer components`, and only for what utilities can't express (MDX prose).
- **Both themes always.** Check every change in light and dark. Use `dark:` variants only when a theme colour can't do the job. The switcher (`ThemeToggle`, or the D key) comes from `next-themes`.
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
