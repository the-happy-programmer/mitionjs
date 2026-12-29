import { Hono } from "hono";
import { cors } from "hono/cors";
import * as v from "valibot";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import { call, MitionClientError, type InferOutput } from "../src/client.js";
import { mition, MitionError } from "../src/index.js";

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
    const user = await call<typeof GET>("/user", { query: { id: "1" }, fetch: fetcher });
    expectTypeOf(user).toEqualTypeOf<{ id: string; createdAt: string }>();
    expectTypeOf<InferOutput<typeof POST>>().toEqualTypeOf<{ ok: true }>();
    expect(user).toEqual({ id: "1", createdAt: new Date(0).toISOString() });

    // @ts-expect-error query is required
    void (() => call<typeof GET>("/user"));
    // @ts-expect-error wrong body type
    void (() => call<typeof POST>("/user", { body: { name: 1 } }));
  });

  it("throws typed errors", async () => {
    const error = await call<typeof POST>("/user", { body: { name: "taken" }, fetch: fetcher }).catch(
      (e) => e,
    );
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

  it("leaves unvalidated input undefined", () => {
    mition().handle(({ query, body, params }) => {
      expectTypeOf(query).toEqualTypeOf<undefined>();
      expectTypeOf(body).toEqualTypeOf<undefined>();
      expectTypeOf(params).toEqualTypeOf<undefined>();
    });
  });
});
