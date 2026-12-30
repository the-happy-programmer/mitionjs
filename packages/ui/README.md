# @repo/ui

The shadcn/ui theme and shared components for the mitionjs monorepo. Private, not published.

- **Theme**: `src/styles/globals.css`, shadcn preset `b1PzgO` (Nova style, neutral base, blue accent, Inter) with the radius set to 0, plus syntax-highlighting colours for both themes. Apps import it from their own CSS: `@import "@repo/ui/globals.css";`. Everything is square, buttons included, to suit the site's exposed grid.
- **Components**: `src/components/`, imported as `@repo/ui/components/<name>`.
  - `button`: shadcn's Button, from the registry.
  - `code-block`: server-rendered Shiki highlighting with the language logo, a copy button and optional line numbers.
  - `copy-command`: a shell command shown as one button that copies it.
  - `brand-icon`: a Simple Icons logo; `github-icon` and `language-icon` are built on it.
  - `callout`, `copy-button`, `theme-provider`, `theme-toggle`.
- **Hooks**: `src/lib/use-copy.ts`, the clipboard logic shared by `copy-button` and `copy-command`.

Add a shadcn component from this folder:

```bash
pnpm dlx shadcn@latest add <component>
```
