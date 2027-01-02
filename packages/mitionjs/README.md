# mitionjs

Type-safe, secure-by-default API routes and form handling for **Next.js**, **Hono** and any Fetch API runtime (Bun, Deno, Cloudflare Workers, Node).

- **Zero dependencies**, under 4 KB gzipped (client: under 1 KB).
- **Bring your own validator**: Zod, Valibot, ArkType or anything implementing [Standard Schema](https://standardschema.dev).
- **Write middleware once**: build a base with your auth, headers and error handling, then reuse it for every route.
- **Typed end to end**: handler input comes from your schemas, and `call()` on the client knows each route's input and JSON output.
- **Secure by default**: CSRF protection, body size limits, prototype-pollution stripping, depth and key limits, locked-down response headers, output filtering, and errors that never leak internals.
- **Abuse protection**: rate limits, concurrency limits, idempotency keys, strict bearer auth, request IDs and timeouts in `mitionjs/protect`.

```bash
npm i mitionjs
```

## Quick start

```ts
// lib/api.ts
import { mition, MitionError } from "mitionjs";

export const api = mition({
  headers: { "x-api-version": "1" }, // your own headers, on every response
  onError: (error) => {
    if (error.status >= 500) console.error(error.cause); // log; the client only sees a generic 500
  },
});

export const authed = api.use(async ({ request }) => {
  const user = await getUser(request);
  if (!user) throw new MitionError(401);
  return { user }; // added to ctx, fully typed
});
```

### Next.js (App Router)

```ts
// app/api/users/[id]/route.ts
import { MitionError } from "mitionjs";
import { z } from "zod";
import { api, authed } from "@/lib/api";

const User = z.object({ id: z.string(), name: z.string() });

export const GET = api
  .params(z.object({ id: z.string() }))
  .output(User) // anything not in User (password hashes...) is stripped
  .handle(({ params }) => db.user.find(params.id));

export const PATCH = authed
  .params(z.object({ id: z.string() }))
  .body(z.object({ name: z.string().min(1).max(100) })) // JSON, form or multipart
  .handle(({ params, body, ctx }) => {
    if (params.id !== ctx.user.id) throw new MitionError(403); // users edit only themselves
    return db.user.update(params.id, body);
  });
```

### Hono

```ts
const app = new Hono();
app.get("/users/:id", GET); // the same route object works directly
```

### Typed client

```ts
import { call } from "mitionjs/client";
import type { GET } from "@/app/api/users/[id]/route"; // type-only: no server code is bundled

const user = await call<typeof GET>("/api/users/42", { method: "GET" });
//    ^? { id: string; name: string }
```

On an error status `call` throws a `MitionClientError` with `status`, `code`, `message` and `details`.

A `body` holding a `File` or `Blob` is sent as multipart form data, so typed upload routes take the file directly.

## Forms

`.body()` accepts `application/json`, `application/x-www-form-urlencoded` and `multipart/form-data`, so a plain HTML form can post straight to a route. A field sent more than once becomes an array, and files arrive as `File`. Form values are strings, so use `z.coerce.number()` for numbers and `z.stringbool().default(false)` for checkboxes. A file input left empty arrives as a missing field.

```ts
export const POST = api
  .body(z.object({ title: z.string(), avatar: z.instanceof(File) }))
  .limits({ bodySize: 5 * 1024 * 1024 }) // raise the limit for this route only
  .handle(async ({ body }) => save(body.title, await body.avatar.arrayBuffer()));
```

## API

### `mition(options?)`

| Option            | Default   | Description                                                                                 |
| ----------------- | --------- | ------------------------------------------------------------------------------------------- |
| `headers`         | none      | Headers added to every response.                                                            |
| `securityHeaders` | `true`    | `false` turns them off. An object changes them, and `false` as a value removes one.         |
| `csrf`            | `true`    | `{ origins: [...] }` allows other origins, and `false` turns the check off.                 |
| `limits`          | see below | `{ bodySize: 1 MiB, depth: 32, keys: 1000 }`                                                |
| `accept`          | all three | Body types `.body()` accepts: `"json"`, `"form"`, `"multipart"`.                            |
| `onError`         | none      | `(error, request) => Response \| void`. Log here, or return a Response to replace the body. |

Pass a type to describe route metadata: `mition<{ auth?: "admin" }>()`.

### Builder methods

Every method returns a new builder, so shared bases are never changed by the routes built from them.

| Method             | Description                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `.use(fn)`         | Middleware: return an object to extend `ctx`, return a `Response` to answer early, or throw a `MitionError`.             |
| `.wrap(fn)`        | Middleware around the rest of the route: `next(addition?)` runs it and resolves to the final `Response`. Return that.    |
| `.meta(obj)`       | Metadata middleware can read through `meta`.                                                                             |
| `.headers(init)`   | Headers for this route's responses.                                                                                      |
| `.limits(partial)` | Request limits for this route.                                                                                           |
| `.query(schema)`   | Validates URL search params.                                                                                             |
| `.params(schema)`  | Validates path params (Next.js `context.params` or Hono `c.req.param()`).                                                |
| `.body(schema)`    | Parses and validates the body.                                                                                           |
| `.output(schema)`  | Validates and filters what the handler returns. If it fails, the client gets a 500. A returned `Response` isn't checked. |
| `.handle(fn)`      | Finishes the route. Return data for JSON (204 if none), or return a `Response`.                                          |

Handlers and middleware receive `{ request, ctx, meta, res }`, and handlers also receive `{ query, params, body }`. Set `res.status` or `res.headers` (for example `res.headers.append("set-cookie", ...)`) to shape the response. With `res.status` set to 204, 205 or 304, no body is sent.

Middleware must return a plain object (wrap a class instance: `{ session }`) and must not read the request body: read `request.clone()` instead. Each request gets its own copy of `meta`.

Wrappers (`.wrap()`) run in order with `.use()` middleware. Use them for work after the handler: releasing a lock, or running the handler inside an `AsyncLocalStorage` scope. Call `next()` once, set `res` headers before calling it, and pass it an object to add to `ctx` (`.wrap<{ id: string }>(({ next }) => next({ id }))`). Errors downstream arrive as responses, so `next()` doesn't throw for them.

### Errors

```ts
throw new MitionError(404, "USER_NOT_FOUND", "No user with that id", {
  details: { id }, // sent to the client
  headers: { "retry-after": "30" }, // added to the response
  cause: originalError, // never sent to the client
});
```

Error bodies look like `{ "error": { "code", "message", "details"? } }`. 4xx errors are sent as written. 5xx errors and anything that isn't a `MitionError` only reveal their code, unless you pass `expose: true`. Validation failures are `400 VALIDATION_ERROR`, with every invalid input reported together: `details.issues` is `[{ source, path, message }]`, and `details.source` is the first invalid input.

A thrown `Response` is sent like a returned one. Next.js `redirect()` and `notFound()`, and Hono's `HTTPException`, are passed on to the framework to handle.

## Security model

| Threat                    | What mitionjs does                                                                                                                                    |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| CSRF                      | Rejects `POST`/`PUT`/`PATCH`/`DELETE` whose `Origin` is not the API's own (or listed), or whose `Sec-Fetch-Site` is `cross-site`.                     |
| Oversized bodies          | Checks `Content-Length`, then counts streamed bytes and stops reading at the limit (default 1 MiB).                                                   |
| Prototype pollution       | Drops `__proto__`, `constructor` and `prototype` keys from JSON, forms and queries. Forms and queries become null-prototype objects.                  |
| Algorithmic DoS           | Limits JSON nesting depth and the total number of keys and fields.                                                                                    |
| Unauthenticated parsing   | Middleware runs before the body is read, so rejected requests never get parsed.                                                                       |
| Data leaks                | `.output()` filters responses, and unknown errors become a generic 500.                                                                               |
| Content sniffing, framing | Sends `nosniff`, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Cache-Control: no-store`, `Referrer-Policy: no-referrer` and CORP `same-origin`. |
| Content-type confusion    | Accepts only the configured body types. Anything else gets a 415.                                                                                     |

Requests with neither `Origin` nor `Sec-Fetch-Site` (servers, CLIs, webhooks) pass the CSRF check, because they cannot carry a victim's browser cookies. CORS depends on your deployment, so write it as a `.use()` middleware.

## Abuse protection

`mitionjs/protect` is a separate entry point (under 4 KB gzipped if you import all of it), for public APIs that clients call in loops, in parallel or with retries.

```ts
import { bearer, idempotency, inFlight, rateLimit, requestId, timeout } from "mitionjs/protect";

export const authed = mition()
  .use(requestId())
  .use(
    bearer(async (token) => {
      const session = await findSession(token);
      return session && { user: session.user };
    }),
  );

export const expensive = authed
  .use(rateLimit({ key: ({ ctx }) => ctx.user.id, limit: 30, windowMs: 60_000 }))
  .wrap(timeout(15_000))
  .wrap(inFlight({ key: ({ ctx }) => ctx.user.id, max: 2 }))
  .wrap(idempotency({ scope: ({ ctx }) => ctx.user.id }));
```

| Export                                | What it does                                                                                                                                                           |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rateLimit({ key, limit, windowMs })` | Sliding-window limit per key. `429` + `Retry-After`, and `RateLimit` headers on every response.                                                                        |
| `inFlight({ key, max })`              | At most `max` requests per key at once. Extras get `429` straight away.                                                                                                |
| `idempotency({ scope })`              | Runs each `POST`/`PUT`/`PATCH`/`DELETE` once per `Idempotency-Key`, and repeats get the saved response. `409` while running, `422` for a key reused with another body. |
| `bearer(verify)`                      | Strict `Authorization: Bearer` parsing, with `401` and `WWW-Authenticate`. `verify`'s result goes into `ctx`.                                                          |
| `safeEqual(a, b)`                     | Constant-time comparison for static secrets.                                                                                                                           |
| `requestId()`                         | `X-Request-Id` on every response, `ctx.requestId`, and `getRequestId(request)` for `onError`.                                                                          |
| `timeout(ms)`                         | `504` at the deadline, when `ctx.signal` also aborts.                                                                                                                  |

Keys have no default: key by something the client can't forge, such as the user's id. Stores are in memory by default and pluggable (`RateLimitStore`, `InFlightStore`, `IdempotencyStore`). When a store fails, the request gets `503` `PROTECTION_UNAVAILABLE`, unless a rate limit sets `failOpen: true`. See the [docs](https://mitionjs.vercel.app/docs/protection).

### Idempotency keys

A client retrying a `POST` after a network error can't tell whether the first attempt ran. With `idempotency()` it sends an `Idempotency-Key` header (1 to 255 visible ASCII characters), and the route runs once per key:

| The request                                   | The answer                                                          |
| --------------------------------------------- | ------------------------------------------------------------------- |
| A new key                                     | The route runs, and its response is saved.                          |
| The same key and the same request             | The saved response, with `Idempotent-Replayed: true`. Nothing runs. |
| The same key while the first is still running | `409` `IDEMPOTENCY_KEY_IN_PROGRESS`, with `Retry-After: 1`.         |
| The same key with a different body or path    | `422` `IDEMPOTENCY_KEY_REUSED`.                                     |
| No key                                        | `400` `IDEMPOTENCY_KEY_REQUIRED`, unless `required: false`.         |
| A malformed key                               | `400` `IDEMPOTENCY_KEY_INVALID`.                                    |

Server errors and `429`s aren't saved, so a retry after one runs again. A replay carries the saved status, body and content type, never cookies. Options: `required` (default `true`, set it to `false` while older clients still send no key), `ttlMs` (24 hours), `maxBodySize` (1 MiB, the largest body hashed: match the route's `bodySize`), `maxResponseSize` (1 MiB, the largest response saved), `name` and `store`. A larger response, or an event stream, isn't saved, and retries get `409` until `ttlMs`. Add `timeout()` before `inFlight()` and `idempotency()`. The other order fails requests with a `TypeError`.

Clients make a new key, such as `crypto.randomUUID()`, for each action, and reuse it only to retry that same action. A key reused for an edited request gets a `422`.

## Contributing

mitionjs is open source. Issues and pull requests are welcome on [GitHub](https://github.com/the-happy-programmer/mitionjs). See the [contributing guide](https://github.com/the-happy-programmer/mitionjs/blob/main/CONTRIBUTING.md). Report vulnerabilities privately, as described in the [security policy](https://github.com/the-happy-programmer/mitionjs/blob/main/SECURITY.md).

## License

MIT
