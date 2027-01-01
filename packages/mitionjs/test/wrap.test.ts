import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import { mition, MitionError } from "../src/index.js";

const req = (path = "/", init?: RequestInit) => new Request(`https://api.test${path}`, init);
const post = (body: unknown) =>
  req("/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe(".wrap()", () => {
  it("runs code before and after the rest of the route and sees its response", async () => {
    const events: string[] = [];
    const GET = mition()
      .wrap(async ({ next }) => {
        events.push("before");
        const response = await next();
        events.push(`after ${response.status}`);
        return response;
      })
      .handle(() => {
        events.push("handler");
        return { ok: true };
      });

    const res = await GET(req());
    expect(await res.json()).toEqual({ ok: true });
    expect(events).toEqual(["before", "handler", "after 200"]);
  });

  it("keeps the handler inside a scope the wrapper opens", async () => {
    let scope: string | undefined;
    const inScope = async <T>(value: string, run: () => Promise<T>) => {
      scope = value;
      try {
        return await run();
      } finally {
        scope = undefined;
      }
    };
    const GET = mition()
      .wrap(({ next }) => inScope("user-1", () => next()))
      .handle(() => ({ scope }));
    expect(await (await GET(req())).json()).toEqual({ scope: "user-1" });
    expect(scope).toBeUndefined();
  });

  it("adds what next() is given to ctx, typed", async () => {
    const GET = mition()
      .use(() => ({ user: "ada" }))
      .wrap<{ started: number }>(({ next, ctx }) => {
        expectTypeOf(ctx).toEqualTypeOf<{ user: string }>();
        return next({ started: 1 });
      })
      .handle(({ ctx }) => {
        expectTypeOf(ctx).toEqualTypeOf<{ user: string; started: number }>();
        return ctx;
      });
    expect(await (await GET(req())).json()).toEqual({ user: "ada", started: 1 });
  });

  it("requires next() to be given the addition it declares", () => {
    mition().wrap<{ id: string }>(
      // @ts-expect-error next needs { id }
      ({ next }) => next(),
    );
    mition().wrap(({ next }) => next());
  });

  it("gets downstream errors as responses, reported to onError once", async () => {
    const onError = vi.fn();
    let seen = 0;
    const GET = mition({ onError })
      .wrap(async ({ next }) => {
        const response = await next();
        seen = response.status;
        return response;
      })
      .handle(() => {
        throw new Error("database password is hunter2");
      });

    const res = await GET(req());
    expect(res.status).toBe(500);
    expect(seen).toBe(500);
    expect(await res.text()).not.toContain("hunter2");
    expect(onError).toHaveBeenCalledOnce();
  });

  it("turns validation failures downstream into a 400 the wrapper sees", async () => {
    let seen = 0;
    const POST = mition()
      .wrap(async ({ next }) => {
        const response = await next();
        seen = response.status;
        return response;
      })
      .body(z.object({ name: z.string() }))
      .handle(({ body }) => body);
    expect((await POST(post({ name: 1 }))).status).toBe(400);
    expect(seen).toBe(400);
  });

  it("sends a MitionError the wrapper throws as an error response", async () => {
    const handler = vi.fn();
    const GET = mition()
      .wrap(() => {
        throw new MitionError(429);
      })
      .handle(handler);
    const res = await GET(req());
    expect(res.status).toBe(429);
    expect(handler).not.toHaveBeenCalled();
  });

  it("doesn't send cookies twice when the wrapper returns next()'s response", async () => {
    const GET = mition()
      .use(({ res }) => {
        res.headers.append("set-cookie", "a=1");
      })
      .wrap(({ next }) => next())
      .wrap(({ next }) => next())
      .handle(({ res }) => {
        res.headers.append("set-cookie", "b=2");
        return 1;
      });
    expect((await GET(req())).headers.getSetCookie()).toEqual(["a=1", "b=2"]);
  });

  it("adds security headers to a Response the wrapper builds itself", async () => {
    const GET = mition()
      .wrap(() => new Response("cached"))
      .handle(() => 1);
    const res = await GET(req());
    expect(await res.text()).toBe("cached");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("fails closed when a wrapper doesn't return a Response", async () => {
    const onError = vi.fn();
    const GET = mition({ onError })
      // @ts-expect-error a wrapper must return a Response
      .wrap(() => ({ ok: true }))
      .handle(() => 1);
    expect((await GET(req())).status).toBe(500);
    expect(onError).toHaveBeenCalledOnce();
  });

  it("lets framework control flow pass through", async () => {
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;replace;/login;307;",
    });
    const cleanup = vi.fn();
    const GET = mition()
      .wrap(async ({ next }) => {
        try {
          return await next();
        } finally {
          cleanup();
        }
      })
      .handle(() => {
        throw redirect;
      });
    await expect(GET(req())).rejects.toBe(redirect);
    expect(cleanup).toHaveBeenCalledOnce();
  });

  it("still rejects cross-site posts before any wrapper runs", async () => {
    const wrapper = vi.fn();
    const POST = mition()
      .wrap(wrapper)
      .handle(() => 1);
    const res = await POST(req("/", { method: "POST", headers: { origin: "https://evil.test" } }));
    expect(res.status).toBe(403);
    expect(wrapper).not.toHaveBeenCalled();
  });

  it("doesn't change the builder it's called on", async () => {
    const base = mition();
    base.wrap(() => new Response("wrapped"));
    expect(await (await base.handle(() => "plain")(req())).json()).toBe("plain");
  });

  it("refuses a second next() call, so the handler can't run twice", async () => {
    const handler = vi.fn(() => ({ ok: true }));
    const onError = vi.fn();
    const GET = mition({ onError })
      .wrap(async ({ next }) => {
        await next();
        return next();
      })
      .handle(handler);

    const res = await GET(req());
    expect(res.status).toBe(500);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0]?.[0].cause).toBeInstanceOf(TypeError);
  });
});
