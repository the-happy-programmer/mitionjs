import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import { mition } from "../src/index.js";
import {
  bearer,
  getRequestId,
  idempotency,
  inFlight,
  memoryIdempotencyStore,
  memoryRateLimitStore,
  rateLimit,
  requestId,
  safeEqual,
  timeout,
} from "../src/protect/index.js";

const req = (init?: RequestInit, path = "/") => new Request(`https://api.test${path}`, init);
const post = (body: unknown, headers: Record<string, string> = {}) =>
  req({
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
const as = (user: string, headers: Record<string, string> = {}) =>
  req({ headers: { "x-user": user, ...headers } });

/** A base whose ctx has a user, the way an auth middleware would add one. */
const authed = mition().use(({ request }) => ({ user: { id: request.headers.get("x-user") ?? "anon" } }));

/** A promise and the function that settles it, to hold a handler open. */
function gate() {
  let open = () => {};
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { open, opened };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("rateLimit", () => {
  const clock = { now: 0 };
  const limited = (limit = 2) =>
    authed
      .use(
        rateLimit({
          key: ({ ctx }) => ctx.user.id,
          limit,
          windowMs: 60_000,
          store: memoryRateLimitStore({ now: () => clock.now }),
        }),
      )
      .handle(() => "ok");

  it("refuses requests over the limit with 429 and Retry-After", async () => {
    clock.now = 0;
    const GET = limited();
    expect((await GET(as("a"))).status).toBe(200);
    const second = await GET(as("a"));
    expect(second.headers.get("ratelimit-policy")).toBe('"default";q=2;w=60');
    expect(second.headers.get("ratelimit")).toBe('"default";r=0;t=60');

    clock.now = 15_000;
    const refused = await GET(as("a"));
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("45");
    expect(await refused.json()).toEqual({
      error: { code: "TOO_MANY_REQUESTS", message: "Too many requests" },
    });
  });

  it("counts each key separately", async () => {
    clock.now = 0;
    const GET = limited(1);
    expect((await GET(as("a"))).status).toBe(200);
    expect((await GET(as("a"))).status).toBe(429);
    expect((await GET(as("b"))).status).toBe(200);
  });

  it("uses a sliding window, so a burst at a window edge doesn't double the limit", async () => {
    clock.now = 0;
    const GET = limited(2);
    clock.now = 59_000;
    await GET(as("a"));
    await GET(as("a"));
    clock.now = 61_000;
    expect((await GET(as("a"))).status).toBe(429);
    clock.now = 119_001;
    expect((await GET(as("a"))).status).toBe(200);
  });

  it("types the key function's ctx from earlier middleware", () => {
    authed.use(
      rateLimit({
        key: ({ ctx }) => {
          expectTypeOf(ctx.user.id).toEqualTypeOf<string>();
          return ctx.user.id;
        },
        limit: 1,
        windowMs: 1,
      }),
    );
  });

  it("fails closed with a 503 when the store fails, without leaking why", async () => {
    const onError = vi.fn();
    const GET = mition({ onError })
      .use(
        rateLimit({
          key: () => "k",
          limit: 1,
          windowMs: 1000,
          store: {
            take: () => {
              throw new Error("redis at 10.0.0.5 refused");
            },
          },
        }),
      )
      .handle(() => "ok");
    const res = await GET(req());
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(text).toContain("PROTECTION_UNAVAILABLE");
    expect(text).not.toContain("10.0.0.5");
    expect(onError.mock.calls[0]?.[0].cause).toBeInstanceOf(Error);
  });

  it("lets requests through a failing store only when failOpen is set", async () => {
    const GET = mition()
      .use(
        rateLimit({
          key: () => "k",
          limit: 1,
          windowMs: 1000,
          failOpen: true,
          store: { take: () => Promise.reject(new Error("down")) },
        }),
      )
      .handle(() => "ok");
    expect((await GET(req())).status).toBe(200);
  });

  it("rejects options that could never work at startup", () => {
    expect(() => rateLimit({ key: () => "", limit: 0, windowMs: 1 })).toThrow(TypeError);
    expect(() => rateLimit({ key: () => "", limit: 1, windowMs: Number.NaN })).toThrow(TypeError);
    expect(() => rateLimit({ key: () => "", limit: 1, windowMs: 1, name: 'a";q=9' })).toThrow(TypeError);
  });

  it("forgets the least recently used key past maxKeys", async () => {
    const store = memoryRateLimitStore({ maxKeys: 2, now: () => 0 });
    await store.take("a", 1, 1000);
    await store.take("b", 1, 1000);
    await store.take("c", 1, 1000);
    expect((await store.take("a", 1, 1000)).allowed).toBe(true);
    expect((await store.take("c", 1, 1000)).allowed).toBe(false);
  });
});

describe("inFlight", () => {
  it("refuses a request over the limit while others run, then frees the slot", async () => {
    const { open, opened } = gate();
    const GET = authed.wrap(inFlight({ key: ({ ctx }) => ctx.user.id, max: 1 })).handle(async () => {
      await opened;
      return "done";
    });

    const first = GET(as("a"));
    const refused = await GET(as("a"));
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("1");
    const otherUser = GET(as("b"));

    open();
    expect((await first).status).toBe(200);
    expect((await otherUser).status).toBe(200);
    expect((await GET(as("a"))).status).toBe(200);
  });

  it("frees the slot however the route ends", async () => {
    let mode = "throw";
    const GET = mition()
      .wrap(inFlight({ key: () => "k", max: 1 }))
      .query(z.object({ n: z.coerce.number() }))
      .handle(() => {
        if (mode === "throw") throw new Error("boom");
        if (mode === "response") throw new Response("nope", { status: 418 });
        return "ok";
      });
    expect((await GET(req(undefined, "/?n=1"))).status).toBe(500);
    mode = "response";
    expect((await GET(req(undefined, "/?n=1"))).status).toBe(418);
    expect((await GET(req(undefined, "/?n=x"))).status).toBe(400);
    mode = "ok";
    expect((await GET(req(undefined, "/?n=1"))).status).toBe(200);
  });

  it("fails closed when the store fails", async () => {
    const GET = mition()
      .wrap(
        inFlight({
          key: () => "k",
          max: 1,
          store: { acquire: () => Promise.reject(new Error("down")), release: () => {} },
        }),
      )
      .handle(() => "ok");
    expect((await GET(req())).status).toBe(503);
  });

  it("still answers when releasing fails", async () => {
    const GET = mition()
      .wrap(
        inFlight({
          key: () => "k",
          max: 1,
          store: {
            acquire: () => true,
            release: () => {
              throw new Error("down");
            },
          },
        }),
      )
      .handle(() => "ok");
    expect((await GET(req())).status).toBe(200);
  });
});

describe("idempotency", () => {
  const route = (
    handler: () => unknown = vi.fn(() => ({ charged: true })),
    store = memoryIdempotencyStore(),
  ) => ({
    handler,
    POST: authed
      .wrap(idempotency({ scope: ({ ctx }) => ctx.user.id, store }))
      .body(z.object({ amount: z.number() }))
      .handle(({ res }) => {
        res.headers.append("set-cookie", "session=new");
        res.status = 201;
        return handler();
      }),
  });
  const charge = (key: string | undefined, amount = 5, user = "a") =>
    post({ amount }, { "x-user": user, ...(key === undefined ? {} : { "idempotency-key": key }) });

  it("runs a retried request once and replays the first response", async () => {
    const { POST, handler } = route();
    const first = await POST(charge("k1"));
    const retry = await POST(charge("k1"));

    expect(handler).toHaveBeenCalledOnce();
    expect(retry.status).toBe(201);
    expect(await retry.json()).toEqual(await first.json());
    expect(retry.headers.get("idempotent-replayed")).toBe("true");
    expect(retry.headers.getSetCookie()).toEqual([]);
    expect(retry.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("answers 409 to a repeat that arrives while the first still runs", async () => {
    const { open, opened } = gate();
    const { POST } = route(
      vi.fn(async () => {
        await opened;
        return { charged: true };
      }),
    );
    const first = POST(charge("k1"));
    const repeat = await POST(charge("k1"));
    expect(repeat.status).toBe(409);
    expect((await repeat.json()).error.code).toBe("IDEMPOTENCY_KEY_IN_PROGRESS");
    open();
    expect((await first).status).toBe(201);
  });

  it("refuses a key reused for a different request", async () => {
    const { POST, handler } = route();
    await POST(charge("k1", 5));
    const reused = await POST(charge("k1", 5000));
    expect(reused.status).toBe(422);
    expect((await reused.json()).error.code).toBe("IDEMPOTENCY_KEY_REUSED");
    expect(handler).toHaveBeenCalledOnce();
  });

  it("never replays one user's response to another", async () => {
    const { POST, handler } = route();
    await POST(charge("shared", 5, "a"));
    const other = await POST(charge("shared", 5, "b"));
    expect(other.headers.get("idempotent-replayed")).toBeNull();
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("requires a well-formed key by default", async () => {
    const { POST, handler } = route();
    expect((await (await POST(charge(undefined))).json()).error.code).toBe("IDEMPOTENCY_KEY_REQUIRED");
    const long = await POST(charge("x".repeat(256)));
    expect((await long.json()).error.code).toBe("IDEMPOTENCY_KEY_INVALID");
    expect((await POST(charge("has space"))).status).toBe(400);
    expect(handler).not.toHaveBeenCalled();
  });

  it("runs requests without a key when required is false", async () => {
    const POST = mition()
      .wrap(idempotency({ scope: () => "a", required: false }))
      .handle(() => "ok");
    expect((await POST(req({ method: "POST" }))).status).toBe(200);
  });

  it("lets a retry run again after a server error", async () => {
    let calls = 0;
    const { POST } = route(
      vi.fn(() => {
        if (++calls === 1) throw new Error("timeout");
        return { charged: true };
      }),
    );
    expect((await POST(charge("k1"))).status).toBe(500);
    expect((await POST(charge("k1"))).status).toBe(201);
  });

  it("ignores safe methods", async () => {
    const handler = vi.fn(() => "ok");
    const GET = mition()
      .wrap(idempotency({ scope: () => "a" }))
      .handle(handler);
    await GET(req({ headers: { "idempotency-key": "k" } }));
    await GET(req({ headers: { "idempotency-key": "k" } }));
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("reads the body under a size limit and leaves it for the route", async () => {
    const POST = mition()
      .wrap(idempotency({ scope: () => "a", maxBodySize: 64 }))
      .body(z.object({ note: z.string() }))
      .handle(({ body }) => body);
    const ok = await POST(post({ note: "hi" }, { "idempotency-key": "k1" }));
    expect(await ok.json()).toEqual({ note: "hi" });
    const big = await POST(post({ note: "x".repeat(100) }, { "idempotency-key": "k2" }));
    expect(big.status).toBe(413);
  });

  it("forgets keys after their TTL", async () => {
    const clock = { now: 0 };
    const { POST, handler } = route(undefined, memoryIdempotencyStore({ now: () => clock.now }));
    await POST(charge("k1"));
    clock.now = 24 * 60 * 60 * 1000 + 1;
    await POST(charge("k1"));
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("replays a retried multipart form, though fetch picks a new boundary each send", async () => {
    const handler = vi.fn(() => ({ uploaded: true }));
    const POST = authed
      .wrap(idempotency({ scope: ({ ctx }) => ctx.user.id }))
      .body(z.object({ title: z.string(), file: z.instanceof(File) }))
      .handle(handler);
    const upload = (bytes: number[]) => {
      const form = new FormData();
      form.append("title", "avatar");
      form.append("file", new File([new Uint8Array(bytes)], "a.png", { type: "image/png" }));
      return req({ method: "POST", headers: { "x-user": "a", "idempotency-key": "k1" }, body: form });
    };
    const [first, retry] = [upload([0, 159, 255]), upload([0, 159, 255])];
    expect(first.headers.get("content-type")).not.toBe(retry.headers.get("content-type"));

    expect((await POST(first)).status).toBe(200);
    const replayed = await POST(retry);
    expect(replayed.headers.get("idempotent-replayed")).toBe("true");
    expect(handler).toHaveBeenCalledTimes(1);
    // A different file under the same key is still caught, binary bytes included.
    expect((await POST(upload([0, 159, 254]))).status).toBe(422);
  });

  it("sends an event stream straight away, without saving it, and never runs it twice", async () => {
    const handler = vi.fn(
      () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode("data: 1\n\n")); // and never closes
            },
          }),
          { headers: { "content-type": "text/event-stream" } },
        ),
    );
    const POST = authed.wrap(idempotency({ scope: ({ ctx }) => ctx.user.id })).handle(handler);
    const send = () => POST(req({ method: "POST", headers: { "x-user": "a", "idempotency-key": "k1" } }));

    const res = await send();
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    await res.body?.cancel();
    expect((await send()).status).toBe(409);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("doesn't save a response over maxResponseSize, and keeps the key claimed", async () => {
    const handler = vi.fn(() => ({ data: "x".repeat(100) }));
    const POST = authed
      .wrap(idempotency({ scope: ({ ctx }) => ctx.user.id, maxResponseSize: 50 }))
      .handle(handler);
    const send = () => POST(req({ method: "POST", headers: { "x-user": "a", "idempotency-key": "k1" } }));

    const res = await send();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: "x".repeat(100) });
    expect((await send()).status).toBe(409);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(() => idempotency({ scope: () => "a", maxResponseSize: Number.NaN })).toThrow(TypeError);
  });

  it("fails closed when the store can't claim the key", async () => {
    const handler = vi.fn(() => "ok");
    const POST = mition()
      .wrap(
        idempotency({
          scope: () => "a",
          store: { begin: () => Promise.reject(new Error("down")), finish: () => {}, abandon: () => {} },
        }),
      )
      .handle(handler);
    expect((await POST(req({ method: "POST", headers: { "idempotency-key": "k" } }))).status).toBe(503);
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("bearer", () => {
  const GET = mition()
    .use(bearer(async (token) => (token === "good-token" ? { user: { id: "u1" } } : null)))
    .handle(({ ctx }) => {
      expectTypeOf(ctx).toEqualTypeOf<{ user: { id: string } }>();
      return ctx.user;
    });
  const withAuth = (authorization: string) => req({ headers: { authorization } });

  it("adds what verify returns to ctx", async () => {
    expect(await (await GET(withAuth("Bearer good-token"))).json()).toEqual({ id: "u1" });
    expect((await GET(withAuth("bearer good-token"))).status).toBe(200);
  });

  it("answers 401 with a bare challenge when there is no token", async () => {
    const res = await GET(req());
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toBe("Bearer");
  });

  it.each([
    ["a wrong token", "Bearer bad-token"],
    ["another scheme", "Basic Z29vZC10b2tlbg=="],
    ["two spaces", "Bearer  good-token"],
    ["trailing text", "Bearer good-token extra"],
    ["characters outside RFC 6750", "Bearer good<script>"],
    ["an empty token", "Bearer "],
    ["an oversized token", `Bearer ${"a".repeat(5000)}`],
  ])("refuses %s with invalid_token, without echoing it", async (_, authorization) => {
    const res = await GET(withAuth(authorization));
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toBe('Bearer error="invalid_token"');
    const text = await res.text();
    expect(text).not.toContain("script");
    expect(text).not.toContain("bad-token");
  });

  it("fails closed when verify throws", async () => {
    const BROKEN = mition()
      .use(
        bearer(() => {
          throw new Error("auth db down");
        }),
      )
      .handle(() => "ok");
    const res = await BROKEN(withAuth("Bearer good-token"));
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("auth db");
  });
});

describe("safeEqual", () => {
  it("compares secrets", async () => {
    expect(await safeEqual("sk_live_abc", "sk_live_abc")).toBe(true);
    expect(await safeEqual("sk_live_abc", "sk_live_abd")).toBe(false);
    expect(await safeEqual("short", "much longer value")).toBe(false);
    expect(await safeEqual("", "")).toBe(true);
    expect(await safeEqual("", "x")).toBe(false);
  });
});

describe("requestId", () => {
  it("sends an ID on every response, errors included, and hands it to onError", async () => {
    const onError = vi.fn((_, request: Request) => {
      expect(getRequestId(request)).toMatch(/^[\w-]{36}$/);
    });
    const GET = mition({ onError })
      .use(requestId())
      .handle(({ ctx }) => {
        throw new Error(ctx.requestId);
      });
    const res = await GET(req());
    expect(res.status).toBe(500);
    expect(res.headers.get("x-request-id")).toMatch(/^[\w-]{36}$/);
    expect(onError).toHaveBeenCalledOnce();
  });

  it("refuses an invalid header name at startup", () => {
    expect(() => requestId({ header: "x request id" })).toThrow(TypeError);
  });

  it("ignores an incoming ID unless trusted, and then only a safe one", async () => {
    const echo = (trustIncoming: boolean) =>
      mition()
        .use(requestId({ trustIncoming }))
        .handle(({ ctx }) => ctx.requestId);
    const withId = (id: string) => req({ headers: { "x-request-id": id } });

    expect(await (await echo(false)(withId("lb-123"))).json()).not.toBe("lb-123");
    expect(await (await echo(true)(withId("lb-123"))).json()).toBe("lb-123");
    expect(await (await echo(true)(withId("<img src=x>"))).json()).not.toBe("<img src=x>");
  });
});

describe("timeout", () => {
  it("answers 504 at the deadline and aborts ctx.signal", async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const GET = mition()
      .wrap(timeout(1000))
      .handle(({ ctx }) => {
        signal = ctx.signal;
        return new Promise<never>(() => {});
      });
    const pending = GET(req());
    await vi.advanceTimersByTimeAsync(1000);
    const res = await pending;
    expect(res.status).toBe(504);
    expect(signal?.aborted).toBe(true);
    expect(signal?.reason).toBeInstanceOf(DOMException);
  });

  it("refuses a delay timers can't hold, which would fire at once", () => {
    expect(() => timeout(2 ** 31)).toThrow(TypeError);
    expect(() => timeout(2 ** 31 - 1)).not.toThrow();
  });

  it("refuses to run inside idempotency(), where its 504 would let a retry run twice", async () => {
    const handler = vi.fn(() => ({ charged: true }));
    const POST = authed
      .wrap(idempotency({ scope: ({ ctx }) => ctx.user.id }))
      .wrap(timeout(1000))
      .handle(handler);
    const send = () => POST(req({ method: "POST", headers: { "x-user": "a", "idempotency-key": "k1" } }));

    expect((await send()).status).toBe(500);
    expect((await send()).status).toBe(500);
    expect(handler).not.toHaveBeenCalled();
  });

  it("refuses to run inside inFlight(), where its 504 would free the slot early", async () => {
    const handler = vi.fn(() => 1);
    const GET = authed
      .wrap(inFlight({ key: ({ ctx }) => ctx.user.id, max: 1 }))
      .wrap(timeout(1000))
      .handle(handler);
    expect((await GET(as("a"))).status).toBe(500);
    expect(handler).not.toHaveBeenCalled();
  });

  it("runs before inFlight() and idempotency(), keeping the key claimed past the 504", async () => {
    vi.useFakeTimers();
    const { open, opened } = gate();
    const handler = vi.fn(async () => {
      await opened;
      return { charged: true };
    });
    const POST = authed
      .wrap(timeout(1000))
      .wrap(inFlight({ key: ({ ctx }) => ctx.user.id, max: 1 }))
      .wrap(idempotency({ scope: ({ ctx }) => ctx.user.id }))
      .handle(handler);
    const send = () => POST(req({ method: "POST", headers: { "x-user": "a", "idempotency-key": "k1" } }));

    const first = send();
    await vi.advanceTimersByTimeAsync(1000);
    expect((await first).status).toBe(504);
    // The handler still runs: the slot is still taken.
    expect((await send()).status).toBe(429);
    open();
    await vi.advanceTimersByTimeAsync(0);
    const replayed = await send();
    expect(replayed.headers.get("idempotent-replayed")).toBe("true");
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("lets a fast handler answer and clears the timer", async () => {
    vi.useFakeTimers();
    const GET = mition()
      .wrap(timeout(1000))
      .handle(({ ctx }) => ({ aborted: ctx.signal.aborted }));
    expect(await (await GET(req())).json()).toEqual({ aborted: false });
    expect(vi.getTimerCount()).toBe(0);
  });
});
