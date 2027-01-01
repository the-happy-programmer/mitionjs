# mitionjs library rules

Rules for the published package, on top of the root `CLAUDE.md`.

## What the library promises

Type-safe, secure-by-default API routes and form handling on the Fetch API, as light as possible. Every change is judged against these promises, in this order: **secure, correct, typed, small.**

## Hard constraints

- **Zero runtime dependencies.** `dependencies` and `peerDependencies` stay empty. Validators plug in through Standard Schema (`types.ts`), and frameworks through the `Request`/`Response` contract.
- **Fetch API only.** Use only APIs available in Node 20+, Bun, Deno, Cloudflare Workers and Vercel Edge: `Request`, `Response`, `Headers`, `URL`, `TextDecoder`, streams. No `node:` imports and no `Buffer`.
- **Size budget.** The minified and gzipped server entry stays under **4 KB**, the client entry under **1 KB** and the protect entry (all of it imported at once) under **4 KB**. `pnpm size` fails when a budget is exceeded. A feature that doesn't fit replaces something or ships as a separate entry point.
- **No side effects on import.** `sideEffects: false` must stay true.
- **ESM only**, built with `tsc`. No bundler in the build.

## Source layout

| File               | Contents                                                     |
| ------------------ | ------------------------------------------------------------ |
| `src/types.ts`     | Every exported and internal type, Standard Schema included.  |
| `src/constants.ts` | Defaults, limits, status codes, header values, key lists.    |
| `src/errors.ts`    | `MitionError` and error normalisation.                       |
| `src/headers.ts`   | Header merging, used everywhere headers are combined.        |
| `src/security.ts`  | CSRF checks and security-header resolution.                  |
| `src/parse.ts`     | Body, form and query parsing under limits.                   |
| `src/validate.ts`  | Running Standard Schema validators and shaping their issues. |
| `src/response.ts`  | Building the final `Response` (headers, JSON, errors).       |
| `src/route.ts`     | Running a request through the checks, in order.              |
| `src/mition.ts`    | The builder and `mition()`.                                  |
| `src/client.ts`    | `mitionjs/client`. Imports types only from server modules.   |
| `src/protect/`     | `mitionjs/protect`: abuse protection, one feature per file.  |
| `src/index.ts`     | The public entry: re-exports only.                           |

`client.ts` must never import a runtime value from a server module. It ships to browsers.

## Security rules for the library

- **Order matters.** Request handling always runs: CSRF check, then middleware and wrappers (`.wrap()`) in the order added, then body limits and parsing, then input validation, then the handler, then output validation. Never read the body before middleware has run.
- **Limits apply before work.** Check sizes and counts before allocating, parsing or iterating, and stop reading streams as soon as a limit is passed.
- **Untrusted maps** (query, forms) are null-prototype objects with forbidden keys removed. JSON is sanitised the same way, without recursion, so a deep payload can't overflow the stack.
- **Error exposure.** 5xx errors and unknown errors never expose `message`, `details` or `cause`. Changing what a response reveals is a security review item.
- **Headers.** Never let a later header source silently drop `set-cookie` values. Use `mergeHeaders` from `src/headers.ts`.
- **Tree-shaking.** Module-level constants are plain literals (no property reads or calls between constants), so bundlers can drop the ones an entry doesn't use. This keeps the client entry small.
- **New input sources** (cookies, headers schemas and so on) must go through the same limit, sanitise and validate pipeline.

## Public API

- Anything exported from `src/index.ts` or `src/client.ts` is public. Changing it is a semver decision: breaking changes need a major version.
- Every public API change updates, in the same change: tests, `README.md`, and the docs pages in `apps/docs/app/docs/`.
- Builder methods return a new builder and never mutate the one they're called on.

## Verifying a change

```bash
pnpm --filter mitionjs test
pnpm --filter mitionjs check-types
pnpm --filter mitionjs lint
pnpm --filter mitionjs build && pnpm --filter mitionjs size
pnpm build --filter=docs    # proves Next.js still accepts the route types
```
