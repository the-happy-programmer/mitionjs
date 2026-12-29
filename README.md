# mitionjs

Type-safe, secure-by-default API routes and form handling for Next.js, Hono and any Fetch API runtime. Zero dependencies.

See [packages/mitionjs](./packages/mitionjs/README.md) for the library docs.

```bash
npm i mitionjs
```

## Repository

| Path                                                   | What it is                                                        |
| ------------------------------------------------------ | ----------------------------------------------------------------- |
| `packages/mitionjs`                                    | The published npm package.                                        |
| `apps/docs`                                            | The documentation website (Next.js), which also uses the package. |
| `packages/ui`                                          | shadcn theme and shared React components for the website.         |
| `packages/eslint-config`, `packages/typescript-config` | Shared tooling config.                                            |

## Development

```bash
pnpm install
pnpm build         # build everything
pnpm test          # run the package tests
pnpm dev           # run the docs site (rebuilds the package first)
```
