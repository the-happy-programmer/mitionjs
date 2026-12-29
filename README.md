# mitionjs

Type-safe, secure-by-default API routes and form handling for **Next.js**, **Hono** and any Fetch API runtime (Bun, Deno, Cloudflare Workers, Node). Zero dependencies, about 3 KB gzipped.

```bash
npm i mitionjs
```

- **Write middleware once.** Put auth, headers and error handling in a base, then build every route from it.
- **Bring your own validator.** Zod, Valibot, ArkType or anything else that implements [Standard Schema](https://standardschema.dev).
- **Typed end to end.** Handler input comes from your schemas, and the client knows each route's input and output.
- **Secure by default.** CSRF checks, body size limits, prototype-pollution stripping, locked-down response headers, output filtering and errors that never leak internals.

The full API reference is in [packages/mitionjs](./packages/mitionjs/README.md). The examples below show what a typical app looks like.

## Examples

### 1. One base for every route

Create the base once. Each `.use()` returns a new base, so `api`, `authed` and `admin` stay independent.

```ts
// lib/api.ts
import { mition, MitionError } from "mitionjs";
import { getUserFromSession } from "./session";

export const api = mition({
  headers: { "x-api-version": "1" },
  onError: (error, request) => {
    // Logs keep the real cause. The client only ever sees the code and a safe message.
    if (error.status >= 500) console.error(request.url, error.cause);
  },
});

export const authed = api.use(async ({ request }) => {
  const user = await getUserFromSession(request);
  if (!user) throw new MitionError(401);
  return { user }; // added to ctx, fully typed
});

export const admin = authed.use(({ ctx }) => {
  if (ctx.user.role !== "admin") throw new MitionError(403);
});
```

Middleware runs before the body is read, so an anonymous request is refused before the server parses anything it sent.

### 2. Next.js route handlers

```ts
// app/api/posts/route.ts
import { z } from "zod";
import { api, authed } from "@/lib/api";

const Post = z.object({ id: z.string(), title: z.string(), createdAt: z.string() });

export const GET = api
  .query(
    z.object({
      page: z.coerce.number().int().min(1).default(1), // query values arrive as strings
      tag: z.string().max(50).optional(),
    }),
  )
  .output(z.array(Post)) // fields not listed here never leave the server
  .handle(({ query }) => db.posts.list({ page: query.page, tag: query.tag }));

export const POST = authed
  .body(
    z.object({
      title: z.string().trim().min(1).max(200),
      content: z.string().max(10_000),
    }),
  )
  .handle(async ({ body, ctx, res }) => {
    res.status = 201;
    return db.posts.create({ ...body, authorId: ctx.user.id });
  });
```

Dynamic segments are validated with `.params()`:

```ts
// app/api/posts/[id]/route.ts
import { MitionError } from "mitionjs";
import { z } from "zod";
import { authed } from "@/lib/api";

export const DELETE = authed.params(z.object({ id: z.uuid() })).handle(async ({ params, ctx }) => {
  const post = await db.posts.find(params.id);
  if (!post) throw new MitionError(404, "POST_NOT_FOUND", "No post with that id");
  if (post.authorId !== ctx.user.id) throw new MitionError(403);
  await db.posts.delete(params.id); // returning nothing sends a 204
});
```

### 3. Hono

A route is a valid Hono handler, so the same code runs on Workers, Bun, Deno and Node.

```ts
import { Hono } from "hono";
import { z } from "zod";
import { api } from "./api";

const app = new Hono();

app.get(
  "/users/:id",
  api.params(z.object({ id: z.uuid() })).handle(({ params }) => db.users.find(params.id)),
);

export default app;
```

### 4. Typed client

Import the route as a type only. No server code reaches the browser, and the client entry is under 1 KB.

```ts
import { call, MitionClientError } from "mitionjs/client";
import type { GET, POST } from "@/app/api/posts/route";

const posts = await call<typeof GET>("/api/posts", { query: { page: 2 } });
//    ^? { id: string; title: string; createdAt: string }[]

try {
  await call<typeof POST>("/api/posts", { body: { title: "Hello", content: "First post" } });
} catch (error) {
  if (error instanceof MitionClientError && error.code === "VALIDATION_ERROR") {
    console.log(error.details); // { issues: [{ path: ["title"], message: "..." }] }
  }
}
```

A wrong field name or a missing required field is a compile error, not a runtime surprise.

### 5. HTML forms and file uploads

`.body()` accepts JSON, url-encoded forms and multipart forms, so a plain `<form>` can post straight to a route. Form values are strings, so use coercing schemas for numbers and booleans.

```ts
// app/api/avatar/route.ts
import { z } from "zod";
import { authed } from "@/lib/api";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export const POST = authed
  .limits({ bodySize: MAX_AVATAR_BYTES + 64 * 1024 }) // raise the 1 MiB default for this route only
  .body(
    z.object({
      avatar: z
        .instanceof(File)
        .refine((file) => file.size <= MAX_AVATAR_BYTES, "Avatar must be 2 MB or less")
        .refine((file) => ["image/png", "image/jpeg"].includes(file.type), "Use a PNG or JPEG"),
      public: z.coerce.boolean(),
    }),
  )
  .handle(async ({ body, ctx }) => {
    await storage.saveAvatar(ctx.user.id, await body.avatar.arrayBuffer());
    return { ok: true };
  });
```

```html
<form action="/api/avatar" method="post" enctype="multipart/form-data">
  <input type="file" name="avatar" accept="image/png,image/jpeg" required />
  <label><input type="checkbox" name="public" value="true" /> Public</label>
  <button>Upload</button>
</form>
```

### 6. Errors

Throw a `MitionError` anywhere in middleware or a handler.

```ts
throw new MitionError(409, "EMAIL_TAKEN", "That email is already registered", {
  details: { field: "email" }, // sent to the client
  headers: { "retry-after": "30" }, // added to the response
  cause: dbError, // logged through onError, never sent
});
```

Every error response has the same shape:

```json
{
  "error": {
    "code": "EMAIL_TAKEN",
    "message": "That email is already registered",
    "details": { "field": "email" }
  }
}
```

4xx errors are sent as written. 5xx errors and anything that isn't a `MitionError` (a database exception, a typo in your code) reach the client as `{ "error": { "code": "INTERNAL_SERVER_ERROR", "message": "Internal server error" } }`.

### 7. Route metadata

Set metadata per route and let one middleware read it, instead of writing a middleware per case.

```ts
// lib/api.ts
type Meta = { rateLimit?: number };

export const api = mition<Meta>().use(async ({ request, meta, res }) => {
  const { remaining } = await rateLimiter.hit(clientIp(request), meta.rateLimit ?? 100);
  res.headers.set("x-ratelimit-remaining", String(Math.max(remaining, 0)));
  if (remaining < 0) {
    throw new MitionError(429, undefined, undefined, { headers: { "retry-after": "60" } });
  }
});

// app/api/login/route.ts
export const POST = api.meta({ rateLimit: 5 }).body(LoginSchema).handle(login);
```

### 8. Cookies and response headers

Shape the response through `res`. Several `set-cookie` headers are all kept.

```ts
export const POST = api
  .body(z.object({ email: z.email(), password: z.string().min(1).max(200) }))
  .handle(async ({ body, res }) => {
    const user = await verifyCredentials(body.email, body.password);
    if (!user) throw new MitionError(401, "INVALID_CREDENTIALS", "Wrong email or password");

    const session = await createSession(user.id);
    res.headers.append(
      "set-cookie",
      `session=${session.token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`,
    );
    return { id: user.id };
  });
```

### 9. Any Standard Schema validator

Mix validators freely. Here is the same body schema in Valibot:

```ts
import * as v from "valibot";

export const POST = authed
  .body(v.object({ title: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(200)) }))
  .handle(({ body }) => db.posts.create(body));
```

### 10. Changing the secure defaults

Every protection is on unless you turn it off, and turning one off is always explicit.

```ts
export const api = mition({
  csrf: { origins: ["https://app.example.com"] }, // also accept writes from your app's origin
  limits: { bodySize: 256 * 1024 }, // stricter than the 1 MiB default
  accept: ["json"], // refuse form bodies everywhere with a 415
  securityHeaders: { "cache-control": "private, max-age=60" }, // replace one default header
});
```

See the [security model](./packages/mitionjs/README.md#security-model) for what each default protects against.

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

A change is ready when `pnpm lint check-types test build` passes from the root. CI runs the same checks, plus `pnpm audit`, `pnpm format:check` and the package size budget.

## Releasing

1. Bump `version` in `packages/mitionjs/package.json` and merge to `main`.
2. Push a tag that matches it, e.g. `v0.1.0`. The [release workflow](.github/workflows/release.yml) runs every check again and publishes to npm with provenance through npm trusted publishing, so no npm token is stored anywhere.

Before the first release, configure a trusted publisher for `mitionjs` on npmjs.com (repository `the-happy-programmer/mitionjs`, workflow `release.yml`, environment `npm`).

## Security

See [SECURITY.md](./SECURITY.md) to report a vulnerability.

## License

MIT
