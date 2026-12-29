# mitionjs: project rules

These rules apply to every package and app in this monorepo. `packages/mitionjs/CLAUDE.md` and `apps/docs/CLAUDE.md` add rules for those folders. When a rule here and a folder rule disagree, the folder rule wins for that folder.

## Repository layout

| Path                         | Purpose                                                              |
| ---------------------------- | -------------------------------------------------------------------- |
| `packages/mitionjs`          | The published npm package. Zero runtime dependencies.                |
| `apps/docs`                  | The documentation website (Next.js App Router).                      |
| `packages/ui`                | React components and design tokens shared with the website.          |
| `packages/eslint-config`     | Shared ESLint config. Lint rules that enforce these rules live here. |
| `packages/typescript-config` | Shared `tsconfig` bases.                                             |

Tooling is pnpm workspaces plus Turborepo. Run commands from the repo root:

```bash
pnpm install
pnpm build          # everything, in dependency order
pnpm test           # package tests
pnpm lint           # ESLint, zero warnings allowed
pnpm check-types    # tsc --noEmit everywhere
pnpm format         # Prettier
```

A change isn't finished until `pnpm lint check-types test build` passes from the root.

## Security (the top priority)

Security beats convenience, brevity and speed. If a rule below would make code less secure, the secure option wins.

1. **Treat every external value as hostile.** Request bodies, query strings, params, headers, cookies, form data, files, environment variables and third-party API responses are validated with a schema at the boundary, before any other code reads them.
2. **Secure by default.** New options default to the safer behaviour. Loosening must be explicit (`csrf: false`), never the result of leaving an option out.
3. **Fail closed.** When a check can't complete (a parse error, a validator that throws, a missing header), refuse the request. Never fall through to the unsafe path.
4. **Never leak internals.** Errors sent to clients carry a code and a safe message only. Stack traces, SQL, file paths, library messages and `cause` go to logs (`onError`), never into a response.
5. **No dynamic code.** `eval`, `new Function`, string arguments to `setTimeout` and `setInterval`, and `innerHTML` are banned (ESLint enforces this).
6. **HTML injection.** `dangerouslySetInnerHTML` is allowed only for HTML generated on the server by a library that escapes its input (Shiki). Every use carries an `eslint-disable-next-line` comment that says where the HTML comes from.
7. **Prototype pollution.** Never merge untrusted objects with `Object.assign`, deep-merge helpers or `for…in`. Build untrusted key/value data on `Object.create(null)` objects, and drop `__proto__`, `constructor` and `prototype` keys.
8. **Secrets** never go in the repo, in client bundles or in logs. Only values meant to be public use the `NEXT_PUBLIC_` prefix. Compare secrets in constant time.
9. **Dependencies are attack surface.** Add one only when writing the code yourself would be worse, prefer packages with no dependencies, and run `pnpm audit` before every release. The library has no runtime dependencies at all.
10. **Examples teach.** Code in the docs and README must be code we'd be happy to see copied into production: validated input, no hard-coded secrets, no unsafe comparisons.
11. **Security behaviour needs tests.** Every protection has a test that tries the attack and asserts it fails.

## Code organisation

- **Types live in their own files.** Put every `type` and `interface` in a `types.ts` file in the same folder, or in a `types/` folder split by domain (`types/nav.ts`, `types/lab.ts`) once one file gets crowded. Other files import them with `import type`.
- **Constants live in their own files.** Put module-level values that are data or configuration (defaults, limits, lookup tables, URLs, copy, magic numbers) in `constants.ts`, or in a `constants/` folder split by domain. Name them in `SCREAMING_SNAKE_CASE`.
  - A constants file that must never reach the browser (large data, anything server-only) starts with `import "server-only";`.
- **Exempt from the two rules above:** config files (`next.config.js`, `eslint.config.js`, `tsconfig.json`), tests (local fixtures are fine), and example code shown on the website, which is written the way a user would write it.
- **One job per file.** Split a file when it does two unrelated things. Keep functions short enough to read without scrolling, and give each one a single responsibility.
- **Files** are `kebab-case.ts(x)`. Components are `PascalCase`, functions and variables `camelCase`, constants `SCREAMING_SNAKE_CASE`, types `PascalCase`.

## DRY

- When the same logic, markup, style rule or value appears twice, extract it before adding a third copy. When you notice a duplicate, fix it in the same change.
- Shared helpers go in the lowest common place: inside a package when only that package uses them, in `packages/ui` when the website and UI components share them.
- Design values (colours, radii, fonts) come only from the shadcn theme in `packages/ui/src/styles/globals.css`. Use them through Tailwind classes (`bg-primary`, `text-muted-foreground`) or `var(--…)`. Never hard-code a colour anywhere else. The only exception is brand colours of third-party logos, which come from Simple Icons data.
- Each fact has one source: the sidebar order comes from one list, and the security-header defaults from one constant. Docs describe behaviour, so update them when the behaviour changes, in the same change.

## No dead code

- Delete code you replace. Don't comment it out, don't keep "just in case" copies, don't rename it to `_old`.
- No unused exports, files, dependencies, CSS classes, scripts or assets. When a feature goes away, everything that only served it goes too.
- No placeholder or starter code from templates.
- `TODO` comments need a reason and an owner, or they don't get written. Fix it or leave it out.

## Clean code

- **TypeScript is strict.** No `any`. No non-null assertions (`!`): handle the missing case. Use `as` casts only where TypeScript can't express a type that is correct, and add a comment saying why.
- **Name things by what they mean** to a reader, not by how they're built. Avoid abbreviations except well-known ones (`id`, `url`, `ctx`, `req`/`res` in HTTP code).
- **Comments explain why**, not what. Public APIs get a JSDoc comment that says what they do and what callers must know.
- **Early returns** over nested `if`/`else`. No nested ternaries deeper than one level in logic code (JSX conditionals may go one level further when that's clearer).
- **Pure where possible.** Keep side effects at the edges (handlers, effects), and keep helpers free of them.
- **Formatting is Prettier's job.** Run `pnpm format`. Don't hand-format against it.
- **Errors** are handled where they can be handled meaningfully, and everything else propagates. Never swallow an error without a comment explaining why that's safe.

## Tests

- Every behaviour of the library has a test. Bug fixes start with a failing test.
- Type-level behaviour (inference, compile errors) is tested with `expectTypeOf` and `@ts-expect-error`.
- Tests don't depend on the network, the clock or test order.

## Working agreements (for Claude and other agents)

These two rules override anything else in this file or in a task description.

1. **Never commit or push.** Don't run `git commit`, `git push`, `git merge`, `git rebase`, `git tag` or anything else that writes history or a remote. Leave the changes in the working tree and say what changed. The owner commits and pushes.
2. **Never install a package unless the owner asks for it.** That covers `pnpm add`/`install` of a new dependency, upgrades, global installs and `npx` tools that write into the repo. If a task needs a package, stop and ask, naming the package and why it's needed. Packages the owner names explicitly ("add shadcn", "use simple-icons") count as asked, and so do the dependencies those tools require, which must be listed in the reply. `pnpm install` to restore the existing lockfile is fine.

## Git

- Work on a branch, never directly on `main`.
- One logical change per commit, with a message that says what changed and why.
- Never commit `.env*`, credentials, build output or `node_modules`.
