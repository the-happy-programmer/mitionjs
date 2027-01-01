# Contributing to mitionjs

Thanks for helping. Bug reports, docs fixes and pull requests are all welcome.

**Security problems are the exception:** don't open a public issue or pull request for one. Report it privately as described in [SECURITY.md](./SECURITY.md).

## Before you start

- **Bugs:** open an issue with the mitionjs version, your runtime (Node, Bun, Deno, Workers, Edge) and the smallest request or code that shows the problem.
- **Features and API changes:** open an issue first so we can agree on the design. mitionjs has a strict size budget (4 KB for the server entry, 1 KB for the client, gzipped) and no runtime dependencies, so some good ideas fit better as a middleware in your own code.
- **Small fixes** (typos, docs, an obvious bug): send a pull request straight away.

## Setting up

You need Node (the version in [`.nvmrc`](./.nvmrc); 22.12 or later works) and pnpm, which Corepack provides.

```bash
git clone https://github.com/<your-username>/mitionjs.git
cd mitionjs
corepack enable
pnpm install
pnpm test         # the package tests
pnpm dev          # the docs site (builds the package first)
```

### Trying a change in another app

Build the package, then install it into your app from its folder:

```bash
pnpm --filter mitionjs build
cd ../your-app
npm install --install-links ../mitionjs/packages/mitionjs
```

`--install-links` copies the package instead of linking it. Next.js 16 with Turbopack doesn't resolve a linked package outside the app's folder ("Module not found: mitionjs"). Because it's a copy, reinstall after each rebuild. npm skips the copy when the version hasn't changed, so run `npm uninstall mitionjs` first.

## Repository layout

| Path                                                   | What it is                                                        |
| ------------------------------------------------------ | ----------------------------------------------------------------- |
| `packages/mitionjs`                                    | The published npm package.                                        |
| `apps/docs`                                            | The documentation website (Next.js), which also uses the package. |
| `packages/ui`                                          | shadcn theme and shared React components for the website.         |
| `packages/eslint-config`, `packages/typescript-config` | Shared tooling config.                                            |

## Making a change

1. Work on a branch in your fork.
2. Follow the project rules in [CLAUDE.md](./CLAUDE.md) and, for the library, [packages/mitionjs/CLAUDE.md](./packages/mitionjs/CLAUDE.md). They're written for AI agents but apply to everyone. The ones reviewers check most:
   - Every behaviour has a test, and a bug fix starts with a test that fails without it.
   - Every security protection has a test that tries the attack and checks it fails.
   - A public API change updates the tests, the package README and the docs pages in the same pull request.
   - No new runtime dependencies in the library.
3. Run the same checks CI runs, from the repo root:

   ```bash
   pnpm format
   pnpm lint check-types test build
   pnpm --filter mitionjs size
   ```

4. Open a pull request that says what changed and why. Keep it to one logical change.

## Releasing (maintainers)

1. Bump `version` in `packages/mitionjs/package.json` and merge to `main`.
2. Push a tag that matches it, e.g. `v0.1.0`. The [release workflow](.github/workflows/release.yml) runs every check again and stages the version on npm with provenance through npm trusted publishing, so no npm token is stored anywhere.
3. Approve the staged version with 2FA on npmjs.com (your account's **Staged Packages** page) or with `npm stage list` and `npm stage approve <stage-id>`. Until then it isn't installable.
4. Check the live version has provenance: `npm view mitionjs@<version> dist.attestations` must print a provenance URL, and the npm page shows "Built and signed on GitHub Actions". If it doesn't, deprecate the version and release again through the workflow.

Never run `npm publish` or `pnpm publish` from your own machine. Provenance can only be created by the workflow, so a release published by hand has none (this is what happened to `0.1.0`).

The trusted publisher for `mitionjs` on npmjs.com (repository `the-happy-programmer/mitionjs`, workflow `release.yml`, environment `npm`) is allowed to stage only, not to publish directly. Keep it that way.

## License

By contributing you agree that your contributions are licensed under the project's [MIT License](./LICENSE).
