# @repo/ui

The shadcn/ui theme and shared components for the mitionjs monorepo. Private, not published.

- **Theme**: `src/styles/globals.css`, shadcn preset `b1PzgO` (Nova style, neutral base, blue accent, Inter, small radius), plus syntax-highlighting colours for both themes. Apps import it from their own CSS: `@import "@repo/ui/globals.css";`.
- **Components**: `src/components/`, imported as `@repo/ui/components/<name>`.
  - `button`: shadcn's Button, from the registry.
  - `code-block`: server-rendered Shiki highlighting with the language logo, a copy button and optional line numbers.
  - `callout`, `copy-button`, `language-icon`, `theme-provider`, `theme-toggle`.

Add a shadcn component from this folder:

```bash
pnpm dlx shadcn@latest add <component>
```
