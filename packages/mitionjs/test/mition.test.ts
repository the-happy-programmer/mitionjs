import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import * as v from "valibot";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import { call, MitionClientError, type InferOutput } from "../src/client.js";
import { mition, MitionError, type Limits } from "../src/index.js";

const URL_BASE = "https://api.test";
const req = (path: string, init?: RequestInit) => new Request(URL_BASE + path, init);
const json = (path: string, body: unknown, init: RequestInit = {}) =>
  req(path, {
    method: "POST",
    headers: { "content-type": "application/json", ...init.headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
    ...init,
  });

describe("handlers", () => {
  it("returns typed JSON with security headers", async () => {
    const GET = mition()
      .query(z.object({ id: z.coerce.number() }))
      .handle(({ query }) => ({ id: query.id, name: "Ada" }));

    const res = await GET(req("/user?id=7"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ id: 7, name: "Ada" });
  });

  it("answers 204 when the handler returns nothing", async () => {
    const res = await mition().handle(() => {})(req("/"));
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
  });

  it("passes returned Responses through but still adds headers", async () => {
    const res = await mition({ headers: { "x-api": "1" } }).handle(() => new Response("ok", { status: 202 }))(
      req("/"),
    );
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("ok");
    expect(res.headers.get("x-api")).toBe("1");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
  });

  it("lets handlers set status and headers, keeping every cookie", async () => {
    const res = await mition().handle(({ res }) => {
      res.status = 201;
      res.headers.append("set-cookie", "a=1; HttpOnly");
      res.headers.append("set-cookie", "b=2; HttpOnly");
      return { created: true };
    })(json("/", {}));
    expect(res.status).toBe(201);
    expect(res.headers.getSetCookie()).toEqual(["a=1; HttpOnly", "b=2; HttpOnly"]);
  });

  it("applies header precedence: security < global < route < handler", async () => {
    const res = await mition({
      headers: { "x-a": "global", "x-b": "global" },
      securityHeaders: { "cache-control": "private" },
    })
      .headers({ "x-b": "route", "x-c": "route" })
      .handle(({ res }) => {
        res.headers.set("x-c", "handler");
        return 1;
      })(req("/"));
    expect(res.headers.get("cache-control")).toBe("private");
    expect(res.headers.get("x-a")).toBe("global");
    expect(res.headers.get("x-b")).toBe("route");
    expect(res.headers.get("x-c")).toBe("handler");
  });

  it("can turn security headers off", async () => {
    const res = await mition({ securityHeaders: false }).handle(() => 1)(req("/"));
    expect(res.headers.get("x-frame-options")).toBeNull();
    const res2 = await mition({ securityHeaders: { "x-frame-options": false } }).handle(() => 1)(req("/"));
    expect(res2.headers.get("x-frame-options")).toBeNull();
    expect(res2.headers.get("x-content-type-options")).toBe("nosniff");
  });
});

describe("middleware", () => {
  const api = mition<{ role?: "admin" | "user" }>();
  const authed = api.use(({ request }) => {
    const token = request.headers.get("authorization");
    if (token !== "Bearer good")
      throw new MitionError(401, undefined, undefined, { headers: { "www-authenticate": "Bearer" } });
    return { user: { id: "u1", role: "user" as const } };
  });

  it("adds typed values to ctx", async () => {
    const GET = authed
      .use(({ ctx }) => ({ greeting: `hi ${ctx.user.id}` }))
      .handle(({ ctx }) => {
        expectTypeOf(ctx).toEqualTypeOf<{ user: { id: string; role: "user" }; greeting: string }>();
        return ctx;
      });
    const res = await GET(req("/", { headers: { authorization: "Bearer good" } }));
    expect(await res.json()).toEqual({ user: { id: "u1", role: "user" }, greeting: "hi u1" });
  });

  it("rejects before the body is read", async () => {
    const handler = vi.fn();
    const POST = authed.body(z.object({ a: z.string() })).handle(handler);
    const res = await POST(json("/", "{not json"));
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toBe("Bearer");
    expect(await res.json()).toEqual({ error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
    expect(handler).not.toHaveBeenCalled();
  });

  it("reads route meta", async () => {
    const adminOnly = api.use(({ meta }) => {
      if (meta.role === "admin") throw new MitionError(403);
    });
    expect((await adminOnly.meta({ role: "admin" }).handle(() => 1)(req("/"))).status).toBe(403);
    expect((await adminOnly.meta({ role: "user" }).handle(() => 1)(req("/"))).status).toBe(200);
  });

  it("can answer early with a Response", async () => {
    const res = await api.use(() => Response.redirect("https://x.test/login", 302)).handle(() => 1)(req("/"));
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://x.test/login");
  });

  it("keeps builders immutable", async () => {
    const base = mition();
    base.use(() => {
      throw new MitionError(418);
    });
    expect((await base.handle(() => 1)(req("/"))).status).toBe(200);
  });
});

describe("errors", () => {
  it("hides unknown errors and reports them to onError", async () => {
    const onError = vi.fn();
    const res = await mition({ onError }).handle(() => {
      throw new Error("db password is hunter2");
    })(req("/"));
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain("hunter2");
    expect(JSON.parse(text)).toEqual({
      error: { code: "INTERNAL_SERVER_ERROR", message: "Internal server error" },
    });
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ cause: expect.any(Error) }),
      expect.any(Request),
    );
  });

  it("sends custom codes, messages and details", async () => {
    const res = await mition().handle(() => {
      throw new MitionError(404, "USER_NOT_FOUND", "No such user", { details: { id: 3 } });
    })(req("/"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: { code: "USER_NOT_FOUND", message: "No such user", details: { id: 3 } },
    });
  });

  it("lets onError replace the body", async () => {
    const api = mition({
      onError: (err) => Response.json({ ok: false, reason: err.code }, { status: err.status }),
    });
    const res = await api.handle(() => {
      throw new MitionError(409);
    })(req("/"));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ ok: false, reason: "CONFLICT" });
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("falls back to the default body when onError throws", async () => {
    const res = await mition({
      onError: () => {
        throw new Error("oops");
      },
    }).handle(() => {
      throw new MitionError(400);
    })(req("/"));
    expect(res.status).toBe(400);
  });

  it("returns validation issues with paths", async () => {
    const POST = mition()
      .body(z.object({ user: z.object({ email: z.email() }) }))
      .handle(() => 1);
    const res = await POST(json("/", { user: { email: "nope" } }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details.source).toBe("body");
    expect(body.error.details.issues[0].path).toEqual(["user", "email"]);
  });
});

describe("output", () => {
  const User = z.object({ id: z.string(), email: z.string() });

  it("strips fields not in the output schema", async () => {
    const GET = mition()
      .output(User)
      .handle(() => ({ id: "1", email: "a@b.c", passwordHash: "secret" }));
    const body = await (await GET(req("/"))).json();
    expect(body).toEqual({ id: "1", email: "a@b.c" });
  });

  it("fails closed with a 500 when output is invalid", async () => {
    const GET = mition()
      .output(User)
      .handle(() => ({ id: 1 }) as never);
    const res = await GET(req("/"));
    expect(res.status).toBe(500);
    expect((await res.json()).error.code).toBe("OUTPUT_VALIDATION_FAILED");
  });
});

describe("body parsing", () => {
  const POST = mition()
    .body(z.object({ name: z.string(), tags: z.array(z.string()).optional() }))
    .handle(({ body }) => body);

  it("parses url-encoded forms, repeated keys becoming arrays", async () => {
    const res = await POST(
      req("/", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "name=Ada&tags=a&tags=b",
      }),
    );
    expect(await res.json()).toEqual({ name: "Ada", tags: ["a", "b"] });
  });

  it("parses multipart forms with files", async () => {
    const Upload = mition()
      .body(z.object({ title: z.string(), file: z.instanceof(File) }))
      .handle(async ({ body }) => ({
        title: body.title,
        size: body.file.size,
        text: await body.file.text(),
      }));
    const form = new FormData();
    form.set("title", "doc");
    form.set("file", new File(["hello"], "a.txt", { type: "text/plain" }));
    const res = await Upload(req("/", { method: "POST", body: form }));
    expect(await res.json()).toEqual({ title: "doc", size: 5, text: "hello" });
  });

  it("rejects unsupported and disallowed content types", async () => {
    const xml = await POST(
      req("/", { method: "POST", headers: { "content-type": "text/xml" }, body: "<a/>" }),
    );
    expect(xml.status).toBe(415);
    const jsonOnly = mition({ accept: ["json"] })
      .body(z.object({ name: z.string() }))
      .handle(() => 1);
    const form = await jsonOnly(
      req("/", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "name=a",
      }),
    );
    expect(form.status).toBe(415);
  });

  it("rejects malformed JSON", async () => {
    const res = await POST(json("/", "{oops"));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("INVALID_JSON");
  });
});

describe("security", () => {
  const echo = mition()
    .body(z.record(z.string(), z.unknown()))
    .handle(({ body }) => body);

  it("enforces the body limit from Content-Length", async () => {
    const POST = mition({ limits: { bodySize: 10 } })
      .body(z.unknown())
      .handle(() => 1);
    const res = await POST(json("/", { a: "x".repeat(50) }));
    expect(res.status).toBe(413);
  });

  it("enforces the body limit on streamed bodies without Content-Length", async () => {
    const POST = mition({ limits: { bodySize: 10 } })
      .body(z.unknown())
      .handle(() => 1);
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"a":"'));
        controller.enqueue(new TextEncoder().encode("x".repeat(100)));
        controller.enqueue(new TextEncoder().encode('"}'));
        controller.close();
      },
    });
    const res = await POST(
      req("/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: stream,
        duplex: "half",
      } as RequestInit),
    );
    expect(res.status).toBe(413);
  });

  it("lets a route raise its own limit", async () => {
    const POST = mition({ limits: { bodySize: 10 } })
      .limits({ bodySize: 1000 })
      .body(z.unknown())
      .handle(() => 1);
    expect((await POST(json("/", { a: "x".repeat(50) }))).status).toBe(200);
  });

  it("strips prototype pollution keys from JSON", async () => {
    const res = await echo(
      json("/", '{"a":1,"__proto__":{"admin":true},"b":{"constructor":{"prototype":{"x":1}}}}'),
    );
    const body = await res.json();
    expect(body).toEqual({ a: 1, b: {} });
    expect(({} as Record<string, unknown>).admin).toBeUndefined();
  });

  it("strips prototype pollution keys from forms and queries", async () => {
    const POST = mition()
      .query(z.record(z.string(), z.unknown()))
      .body(z.record(z.string(), z.unknown()))
      .handle(({ query, body }) => ({ query, body }));
    const res = await POST(
      req("/?__proto__=1&ok=1", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "__proto__=x&constructor=y&name=a",
      }),
    );
    expect(await res.json()).toEqual({ query: { ok: "1" }, body: { name: "a" } });
  });

  it("rejects deeply nested JSON", async () => {
    const POST = mition({ limits: { depth: 5 } })
      .body(z.unknown())
      .handle(() => 1);
    const res = await POST(json("/", "[".repeat(10) + "]".repeat(10)));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("PAYLOAD_TOO_COMPLEX");
  });

  it("rejects too many keys", async () => {
    const POST = mition({ limits: { keys: 3 } })
      .body(z.unknown())
      .handle(() => 1);
    const res = await POST(
      req("/", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "a=1&b=2&c=3&d=4",
      }),
    );
    expect(res.status).toBe(400);
    expect(
      (
        await mition({ limits: { keys: 3 } })
          .query(z.unknown())
          .handle(() => 1)(req("/?a&b&c&d"))
      ).status,
    ).toBe(400);
  });

  describe("csrf", () => {
    const POST = mition().handle(() => 1);

    it("blocks cross-site form posts", async () => {
      const res = await POST(req("/", { method: "POST", headers: { origin: "https://evil.test" } }));
      expect(res.status).toBe(403);
      expect((await res.json()).error.code).toBe("CSRF_REJECTED");
      const res2 = await POST(req("/", { method: "POST", headers: { "sec-fetch-site": "cross-site" } }));
      expect(res2.status).toBe(403);
      const res3 = await POST(req("/", { method: "POST", headers: { origin: "null" } }));
      expect(res3.status).toBe(403);
    });

    it("allows same-origin, proxied, listed and non-browser requests", async () => {
      expect((await POST(req("/", { method: "POST", headers: { origin: URL_BASE } }))).status).toBe(200);
      expect(
        (
          await POST(
            req("/", {
              method: "POST",
              headers: { origin: "https://public.test", "x-forwarded-host": "public.test" },
            }),
          )
        ).status,
      ).toBe(200);
      expect((await POST(req("/", { method: "POST" }))).status).toBe(200);
      const listed = mition({ csrf: { origins: ["https://app.test"] } }).handle(() => 1);
      expect(
        (await listed(req("/", { method: "POST", headers: { origin: "https://app.test" } }))).status,
      ).toBe(200);
    });

    it("never blocks safe methods and can be disabled", async () => {
      expect((await POST(req("/", { headers: { origin: "https://evil.test" } }))).status).toBe(200);
      const open = mition({ csrf: false }).handle(() => 1);
      expect(
        (await open(req("/", { method: "POST", headers: { origin: "https://evil.test" } }))).status,
      ).toBe(200);
    });
  });
});

describe("frameworks", () => {
  it("reads Next.js params (a Promise in Next 15)", async () => {
    const GET = mition()
      .params(z.object({ id: z.uuid() }))
      .handle(({ params }) => params);
    const id = "3f0b7a5e-6c4d-4b8e-9c1a-2d3e4f5a6b7c";
    expect(await (await GET(req("/"), { params: Promise.resolve({ id }) })).json()).toEqual({ id });
    expect((await GET(req("/"), { params: { id: "nope" } })).status).toBe(400);
  });

  it("works as a Hono handler", async () => {
    const app = new Hono();
    const route = mition()
      .params(z.object({ id: z.string() }))
      .query(z.object({ q: z.string().optional() }))
      .handle(({ params, query }) => ({ id: params.id, q: query.q }));
    app.get("/users/:id", route);
    const res = await app.request("/users/42?q=hi");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "42", q: "hi" });
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("keeps headers from Hono middleware such as CORS", async () => {
    const app = new Hono();
    app.use("*", cors({ origin: "https://app.test" }));
    app.get(
      "/x",
      mition().handle(() => ({ ok: 1 })),
    );
    const res = await app.request("/x", { headers: { origin: "https://app.test" } });
    expect(res.headers.get("access-control-allow-origin")).toBe("https://app.test");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("rethrows Next.js redirect(), notFound() and rendering bailouts for Next to handle", async () => {
    // The shapes Next.js 16 throws: an Error whose `digest` says what it is.
    const signals = [
      "NEXT_REDIRECT;replace;/login;307;",
      "NEXT_HTTP_ERROR_FALLBACK;404",
      "DYNAMIC_SERVER_USAGE",
      "BAILOUT_TO_CLIENT_SIDE_RENDERING",
    ].map((digest) => Object.assign(new Error(digest), { digest }));
    const onError = vi.fn();
    for (const signal of signals) {
      const throwing = () => {
        throw signal;
      };
      await expect(mition({ onError }).handle(throwing)(req("/"))).rejects.toBe(signal);
      await expect(
        mition({ onError })
          .use(throwing)
          .handle(() => 1)(req("/")),
      ).rejects.toBe(signal);
    }
    expect(onError).not.toHaveBeenCalled();
  });

  it("still hides errors whose digest is not a Next.js one", async () => {
    const res = await mition().handle(() => {
      throw Object.assign(new Error("secret"), { digest: "1234567" });
    })(req("/"));
    expect(res.status).toBe(500);
  });

  it("lets Hono handle an HTTPException", async () => {
    const app = new Hono();
    app.get(
      "/",
      mition().handle(() => {
        throw new HTTPException(401, { message: "Sign in first" });
      }),
    );
    const res = await app.request("/");
    expect(res.status).toBe(401);
    expect(await res.text()).toBe("Sign in first");
  });

  it("sends a thrown Response like a returned one", async () => {
    const onError = vi.fn();
    const api = mition({ headers: { "x-api": "1" }, onError });
    const gone = () => {
      throw new Response("gone", { status: 410 });
    };
    for (const route of [api.handle(gone), api.use(gone).handle(() => 1)]) {
      const res = await route(req("/"));
      expect(res.status).toBe(410);
      expect(await res.text()).toBe("gone");
      expect(res.headers.get("x-api")).toBe("1");
      expect(res.headers.get("x-frame-options")).toBe("DENY");
    }
    expect(onError).not.toHaveBeenCalled();
  });

  it("accepts Valibot schemas", async () => {
    const POST = mition()
      .body(v.object({ age: v.pipe(v.number(), v.minValue(18)) }))
      .handle(({ body }) => {
        expectTypeOf(body).toEqualTypeOf<{ age: number }>();
        return body;
      });
    expect((await POST(json("/", { age: 20 }))).status).toBe(200);
    expect((await POST(json("/", { age: 3 }))).status).toBe(400);
  });
});

describe("client", () => {
  const GET = mition()
    .query(z.object({ id: z.string() }))
    .handle(({ query }) => ({ id: query.id, createdAt: new Date(0) }));
  const POST = mition()
    .body(z.object({ name: z.string() }))
    .handle(({ body }) => {
      if (body.name === "taken") throw new MitionError(409, "NAME_TAKEN", "That name is taken");
      return { ok: true as const };
    });
  const fetcher = ((input: RequestInfo | URL, init?: RequestInit) => {
    const r = new Request(new URL(String(input), URL_BASE), init);
    return r.method === "GET" ? GET(r) : POST(r);
  }) as typeof fetch;

  it("types input and the JSON output", async () => {
    const user = await call<typeof GET>("/user", { method: "GET", query: { id: "1" }, fetch: fetcher });
    expectTypeOf(user).toEqualTypeOf<{ id: string; createdAt: string }>();
    expectTypeOf<InferOutput<typeof POST>>().toEqualTypeOf<{ ok: true }>();
    expect(user).toEqual({ id: "1", createdAt: new Date(0).toISOString() });

    // @ts-expect-error query is required
    void (() => call<typeof GET>("/user", { method: "GET" }));
    // @ts-expect-error wrong body type
    void (() => call<typeof POST>("/user", { method: "POST", body: { name: 1 } }));
  });

  it("sends the method it is given, which is required", async () => {
    const DELETE = mition().handle(() => {});
    const methods: string[] = [];
    const record = ((input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(new URL(String(input), URL_BASE), init);
      methods.push(request.method);
      return DELETE(request);
    }) as typeof fetch;
    expect(await call<typeof DELETE>("/user/1", { method: "DELETE", fetch: record })).toBeUndefined();
    expect(methods).toEqual(["DELETE"]);

    // @ts-expect-error the method is required: a route doesn't know which one it is exported as
    void (() => call<typeof DELETE>("/user/1"));
    // @ts-expect-error methods come from a fixed list, so a typo doesn't compile
    void (() => call<typeof DELETE>("/user/1", { method: "DELTE" }));
    // @ts-expect-error method, headers, signal and body have their own options, not init's
    void (() => call<typeof DELETE>("/user/1", { method: "DELETE", init: { method: "GET" } }));
  });

  it("sends a body containing files as multipart form data", async () => {
    const UPLOAD = mition()
      .body(z.object({ title: z.string(), avatar: z.instanceof(File), tags: z.array(z.string()) }))
      .handle(({ body }) => ({
        title: body.title,
        name: body.avatar.name,
        size: body.avatar.size,
        tags: body.tags,
      }));
    const upload = ((input: RequestInfo | URL, init?: RequestInit) =>
      UPLOAD(new Request(new URL(String(input), URL_BASE), init))) as typeof fetch;
    const avatar = new File(["hello"], "a.png", { type: "image/png" });

    const sent = await call<typeof UPLOAD>("/upload", {
      method: "POST",
      body: { title: "Hi", avatar, tags: ["a", "b"] },
      fetch: upload,
    });
    expect(sent).toEqual({ title: "Hi", name: "a.png", size: 5, tags: ["a", "b"] });

    const form = new FormData();
    form.set("title", "Hi");
    form.set("avatar", avatar);
    form.append("tags", "a");
    form.append("tags", "b");
    expect(await call<typeof UPLOAD>("/upload", { method: "POST", body: form, fetch: upload })).toEqual(sent);
  });

  it("sends dates in queries and forms as ISO text, and refuses objects", async () => {
    const urls: string[] = [];
    const record = ((input: RequestInfo | URL) => {
      urls.push(String(input));
      return Promise.resolve(Response.json({}));
    }) as typeof fetch;
    const at = new Date(Date.UTC(2026, 0, 2, 3, 4, 5));
    await call<typeof GET>("/user", { method: "GET", query: { id: "1", at } as never, fetch: record });
    expect(new URL(urls[0] ?? "", URL_BASE).searchParams.get("at")).toBe("2026-01-02T03:04:05.000Z");
    await expect(
      call<typeof GET>("/user", { method: "GET", query: { id: { a: 1 } } as never, fetch: record }),
    ).rejects.toThrow(TypeError);
  });

  it("throws typed errors", async () => {
    const error = await call<typeof POST>("/user", {
      method: "POST",
      body: { name: "taken" },
      fetch: fetcher,
    }).catch((e) => e);
    expect(error).toBeInstanceOf(MitionClientError);
    expect(error).toMatchObject({ status: 409, code: "NAME_TAKEN", message: "That name is taken" });
  });
});

describe("types", () => {
  it("rejects handler output that does not match the output schema", () => {
    const api = mition().output(z.object({ id: z.string() }));
    // @ts-expect-error id must be a string
    api.handle(() => ({ id: 1 }));
    api.handle(() => ({ id: "1" }));
  });

  it("makes ctx values optional when middleware may return nothing", () => {
    const signedIn = (request: Request) => request.headers.has("authorization");
    mition()
      .use(({ request }) => {
        if (signedIn(request)) return { user: { id: "u1" } };
      })
      .handle(({ ctx }) => {
        expectTypeOf(ctx).toEqualTypeOf<{ user?: { id: string } }>();
      });
    mition()
      .use(({ request }) => (signedIn(request) ? { user: { id: "u1" } } : undefined))
      .handle(({ ctx }) => {
        expectTypeOf(ctx).toEqualTypeOf<{ user?: { id: string } }>();
      });
    mition()
      .use(({ request }) =>
        signedIn(request) ? { user: { id: "u1" } } : new Response(null, { status: 401 }),
      )
      .handle(({ ctx }) => {
        expectTypeOf(ctx).toEqualTypeOf<{ user: { id: string } }>();
      });
  });

  it("keeps a ctx value required when only a later, optional middleware replaces it", () => {
    mition()
      .use(() => ({ role: "user" as const }))
      .use(({ request }) => (request.headers.has("x-admin") ? { role: "admin" as const } : undefined))
      .handle(({ ctx }) => {
        expectTypeOf(ctx).toEqualTypeOf<{ role: "user" | "admin" }>();
      });
  });

  it("leaves unvalidated input undefined", () => {
    mition().handle(({ query, body, params }) => {
      expectTypeOf(query).toEqualTypeOf<undefined>();
      expectTypeOf(body).toEqualTypeOf<undefined>();
      expectTypeOf(params).toEqualTypeOf<undefined>();
    });
  });
});

describe("error responses", () => {
  const generic = { error: { code: "INTERNAL_SERVER_ERROR", message: "Internal server error" } };

  it("sends a generic 500 when an error's details can't be sent as JSON", async () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    for (const details of [10n, circular]) {
      const res = await mition().handle(() => {
        throw new MitionError(400, "BAD", "Bad", { details });
      })(req("/"));
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual(generic);
      expect(res.headers.get("x-frame-options")).toBe("DENY");
    }
  });

  it("sends a 500 for an error status that isn't 4xx or 5xx", async () => {
    for (const status of [700, 200, 4.5]) {
      const res = await mition().handle(() => {
        throw new MitionError(status, "ODD", "Secret message");
      })(req("/"));
      expect(res.status).toBe(500);
      expect(await res.text()).not.toContain("Secret");
    }
  });

  it("keeps the error's own headers when onError replaces the body", async () => {
    const res = await mition({
      onError: (error) => Response.json({ code: error.code }, { status: error.status }),
    }).handle(() => {
      throw new MitionError(429, undefined, undefined, { headers: { "retry-after": "30" } });
    })(req("/"));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("30");
  });

  it("gives common statuses their own codes", () => {
    expect(new MitionError(402).code).toBe("PAYMENT_REQUIRED");
    expect(new MitionError(410).code).toBe("GONE");
    expect(new MitionError(501).code).toBe("NOT_IMPLEMENTED");
    expect(new MitionError(502).code).toBe("BAD_GATEWAY");
    expect(new MitionError(504).code).toBe("GATEWAY_TIMEOUT");
  });

  it("reports every invalid input, not only the first", async () => {
    const POST = mition()
      .query(z.object({ page: z.coerce.number() }))
      .body(z.object({ name: z.string() }))
      .handle(() => 1);
    const { error } = await (await POST(json("/?page=x", { name: 1 }))).json();
    expect(error.message).toBe("Invalid query and body");
    expect(error.details.source).toBe("query");
    expect(
      error.details.issues.map((issue: { source: string; path: string[] }) => [issue.source, issue.path]),
    ).toEqual([
      ["query", ["page"]],
      ["body", ["name"]],
    ]);
  });
});

describe("reading the body", () => {
  const echo = mition()
    .body(z.object({ a: z.number() }))
    .handle(({ body }) => body);

  it("reads a body that Hono middleware has already read", async () => {
    const app = new Hono();
    app.use("*", async (c, next) => {
      await c.req.json();
      await next();
    });
    app.post("/", echo);
    app.post(
      "/small",
      mition({ limits: { bodySize: 4 } })
        .body(z.unknown())
        .handle(() => 1),
    );
    const init = { method: "POST", headers: { "content-type": "application/json" }, body: '{"a":1}' };
    const res = await app.request("/", init);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ a: 1 });
    expect((await app.request("/small", init)).status).toBe(413);
  });

  it("lets middleware read a clone of the body", async () => {
    const res = await mition()
      .use(async ({ request }) => ({ raw: await request.clone().text() }))
      .body(z.object({ a: z.number() }))
      .handle(({ body, ctx }) => ({ ...body, raw: ctx.raw }))(json("/", { a: 1 }));
    expect(await res.json()).toEqual({ a: 1, raw: '{"a":1}' });
  });

  it("explains in onError when middleware read the body itself", async () => {
    const onError = vi.fn();
    const res = await mition({ onError })
      .use(async ({ request }) => {
        await request.text();
      })
      .body(z.object({ a: z.number() }))
      .handle(() => 1)(json("/", { a: 1 }));
    expect(res.status).toBe(500);
    expect(String(onError.mock.calls[0]?.[0].cause)).toContain("request.clone()");
  });

  it("answers 400, not 500, when the body stops partway", async () => {
    const onError = vi.fn();
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"a"'));
        controller.error(new Error("socket hang up"));
      },
    });
    const res = await mition({ onError })
      .body(z.unknown())
      .handle(() => 1)(
      req("/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        duplex: "half",
      } as RequestInit),
    );
    expect(res.status).toBe(400);
    expect(onError.mock.calls[0]?.[0].status).toBe(400);
  });

  it("says which part of the request is too complex", async () => {
    const GET = mition({ limits: { keys: 2 } })
      .query(z.unknown())
      .handle(() => 1);
    const { error } = await (await GET(req("/?a=1&b=2&c=3"))).json();
    expect(error.message).toBe("Request query is too complex");
  });

  it("treats an empty file input as a missing field", async () => {
    const POST = mition()
      .body(z.object({ title: z.string(), avatar: z.instanceof(File).optional() }))
      .handle(({ body }) => ({ avatar: body.avatar?.name ?? null }));
    // What a browser sends for a file input left empty (Node's FormData encodes it differently).
    const body = [
      "--b",
      'Content-Disposition: form-data; name="title"',
      "",
      "Hi",
      "--b",
      'Content-Disposition: form-data; name="avatar"; filename=""',
      "Content-Type: application/octet-stream",
      "",
      "",
      "--b--",
      "",
    ].join("\r\n");
    const res = await POST(
      req("/", { method: "POST", headers: { "content-type": "multipart/form-data; boundary=b" }, body }),
    );
    expect(await res.json()).toEqual({ avatar: null });
  });
});

describe("request state", () => {
  it("gives each request its own copy of meta", async () => {
    const GET = mition<{ hits: number }>()
      .use(({ meta }) => {
        meta.hits = (meta.hits ?? 0) + 1;
      })
      .meta({ hits: 0 })
      .handle(({ meta }) => ({ hits: meta.hits }));
    expect(await (await GET(req("/"))).json()).toEqual({ hits: 1 });
    expect(await (await GET(req("/"))).json()).toEqual({ hits: 1 });
  });

  it("refuses a class instance from middleware, whose methods would be lost", async () => {
    class Session {
      constructor(readonly id: string) {}
      isAdmin() {
        return false;
      }
    }
    const onError = vi.fn();
    const handler = vi.fn();
    const res = await mition({ onError })
      .use(() => new Session("s1"))
      .handle(handler)(req("/"));
    expect(res.status).toBe(500);
    expect(handler).not.toHaveBeenCalled();
    expect(String(onError.mock.calls[0]?.[0].cause)).toContain("plain object");

    const wrapped = await mition()
      .use(() => ({ session: new Session("s1") }))
      .handle(({ ctx }) => ({ admin: ctx.session.isAdmin() }))(req("/"));
    expect(await wrapped.json()).toEqual({ admin: false });
  });

  it("sends no body when the handler sets a no-content status", async () => {
    const res = await mition().handle(({ res }) => {
      res.status = 204;
      return { ignored: true };
    })(req("/"));
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
  });
});

describe("security edge cases", () => {
  const POST = mition().handle(() => 1);
  const post = (headers: Record<string, string>, url = "/") => POST(req(url, { method: "POST", headers }));

  it("removes security headers whatever their case", async () => {
    const res = await mition({
      securityHeaders: { "X-Frame-Options": false, "Cache-Control": "private" },
    }).handle(() => 1)(req("/"));
    expect(res.headers.get("x-frame-options")).toBeNull();
    expect(res.headers.get("cache-control")).toBe("private");
  });

  it("matches listed origins written with a trailing slash, and refuses invalid ones", async () => {
    const listed = mition({ csrf: { origins: ["https://app.test/"] } }).handle(() => 1);
    expect((await listed(req("/", { method: "POST", headers: { origin: "https://app.test" } }))).status).toBe(
      200,
    );
    expect(() => mition({ csrf: { origins: ["app.test"] } })).toThrow(TypeError);
  });

  it("refuses listed origins that resolve to the opaque origin null", async () => {
    // "localhost:3000" parses as a URL with the scheme "localhost:", whose origin is "null".
    expect(() => mition({ csrf: { origins: ["localhost:3000"] } })).toThrow(TypeError);
    expect(() => mition({ csrf: { origins: ["null"] } })).toThrow(TypeError);
    // The attack: a sandboxed iframe on any site posts with `Origin: null`.
    const listed = mition({ csrf: { origins: ["https://app.test"] } }).handle(() => 1);
    const sandboxed = req("/", {
      method: "POST",
      headers: { origin: "null", "sec-fetch-site": "cross-site" },
    });
    expect((await listed(sandboxed)).status).toBe(403);
  });

  it("refuses limits that would switch a check off, at startup", () => {
    for (const value of [undefined, Number.NaN, 0, -1, Number.POSITIVE_INFINITY]) {
      // Plain JavaScript, or an unset environment variable, can pass any of these.
      const limits = { bodySize: value, depth: value, keys: value } as unknown as Partial<Limits>;
      expect(() => mition({ limits })).toThrow(TypeError);
      expect(() => mition().limits(limits)).toThrow(TypeError);
      expect(() => mition({ limits: { depth: limits.depth } })).toThrow(TypeError);
      expect(() => mition().limits({ keys: limits.keys })).toThrow(TypeError);
    }
  });

  it("keeps enforcing the body limit when a route changes another limit", async () => {
    const POST = mition({ limits: { bodySize: 10 } })
      .limits({ depth: 4 })
      .body(z.unknown())
      .handle(() => 1);
    expect((await POST(json("/", { a: "x".repeat(50) }))).status).toBe(413);
  });

  it("ignores a default port in x-forwarded-host", async () => {
    const proxied = (forwardedHost: string) =>
      POST(
        new Request("http://internal:3000/", {
          method: "POST",
          headers: { origin: "https://public.test", "x-forwarded-host": forwardedHost },
        }),
      );
    expect((await proxied("public.test:443")).status).toBe(200);
    expect((await proxied("public.test:8443")).status).toBe(403);
  });

  it("trusts Sec-Fetch-Site: same-origin, even with Origin: null", async () => {
    expect((await post({ origin: "null", "sec-fetch-site": "same-origin" })).status).toBe(200);
    expect((await post({ origin: "null", "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await post({ origin: "https://evil.test", "sec-fetch-site": "cross-site" })).status).toBe(403);
  });
});

describe("output types", () => {
  it("keeps undefined in the client output when the handler may return nothing", async () => {
    const GET = mition().handle(({ request }) => (request.headers.has("x-id") ? { id: "1" } : undefined));
    expectTypeOf<InferOutput<typeof GET>>().toEqualTypeOf<{ id: string } | undefined>();
    const DELETE = mition().handle(() => {});
    expectTypeOf<InferOutput<typeof DELETE>>().toEqualTypeOf<undefined>();
    expect((await GET(req("/"))).status).toBe(204);
    expect((await DELETE(req("/"))).status).toBe(204);
  });

  it("requires a return value when there is an output schema", () => {
    const api = mition().output(z.object({ id: z.string() }));
    // @ts-expect-error the handler must return the output
    api.handle(() => {});
    // @ts-expect-error the handler must return the output
    api.handle(async () => {});
    api.handle(() => new Response(null, { status: 204 }));
  });
});

describe("client edge cases", () => {
  const GET = mition()
    .query(z.object({ page: z.coerce.number() }))
    .handle(({ query }) => ({ page: query.page }));
  const respondWith = (response: Response) => (() => Promise.resolve(response)) as typeof fetch;

  it("throws when a successful response isn't JSON", async () => {
    const html = respondWith(
      new Response("<html>Sign in</html>", { headers: { "content-type": "text/html" } }),
    );
    const error = await call<typeof GET>("/", { method: "GET", query: { page: 1 }, fetch: html }).catch(
      (e) => e,
    );
    expect(error).toBeInstanceOf(MitionClientError);
    expect(error).toMatchObject({ status: 200, code: "INVALID_RESPONSE" });
  });

  it("puts query params before a #hash", async () => {
    const urls: string[] = [];
    const route = ((input: RequestInfo | URL, init?: RequestInit) => {
      urls.push(String(input));
      return GET(new Request(new URL(String(input), URL_BASE), init));
    }) as typeof fetch;
    expect(await call<typeof GET>("/list#top", { method: "GET", query: { page: 2 }, fetch: route })).toEqual({
      page: 2,
    });
    expect(urls).toEqual(["/list?page=2#top"]);
  });

  it("only accepts values a URL can carry for coerced query fields", () => {
    void (() => call<typeof GET>("/", { method: "GET", query: { page: "2" } }));
    void (() => call<typeof GET>("/", { method: "GET", query: { page: new Date() } }));
    // @ts-expect-error objects can't be sent in a query
    void (() => call<typeof GET>("/", { method: "GET", query: { page: { n: 2 } } }));
  });
});
