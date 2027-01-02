import { MitionError } from "../errors.js";
import type { MiddlewareArgs } from "../types.js";
import { assertPositive } from "../assert.js";
import { assertName, fromStore } from "./checks.js";
import { DEFAULT_RATE_LIMIT_NAME } from "./constants.js";
import { memoryRateLimitStore } from "./memory-stores.js";
import type { RateLimitOptions } from "./types.js";

/** Whole seconds, rounded up, for headers: a client waiting that long is never early. */
const seconds = (ms: number) => Math.max(0, Math.ceil(ms / 1000));

/**
 * Middleware that limits how many requests each key makes per window. A
 * request over the limit gets a 429 with `Retry-After`. Every response carries
 * the `RateLimit-Policy` and `RateLimit` headers (IETF draft), so clients can
 * pace themselves. When the store fails, requests get a 503 unless `failOpen`.
 *
 * @example
 * authed.use(rateLimit({ key: ({ ctx }) => ctx.user.id, limit: 30, windowMs: 60_000 }))
 */
export function rateLimit<TCtx, TMeta>(options: RateLimitOptions<TCtx, TMeta>) {
  const { key, limit, windowMs, failOpen = false } = options;
  assertPositive("limit", limit);
  assertPositive("windowMs", windowMs);
  const name = assertName(options.name ?? DEFAULT_RATE_LIMIT_NAME);
  const store = options.store ?? memoryRateLimitStore();
  const policy = `"${name}";q=${limit};w=${seconds(windowMs)}`;

  return async (args: MiddlewareArgs<TCtx, TMeta>): Promise<void> => {
    const storeKey = `${name}:${await key(args)}`;
    const take = () => store.take(storeKey, limit, windowMs);
    const result = failOpen
      ? // Opted into: a broken store lets requests through rather than refusing them all.
        await Promise.resolve()
          .then(take)
          .catch(() => undefined)
      : await fromStore(take);
    if (!result) return;

    const reset = seconds(result.resetMs);
    // Appended, so several limits on one route are each listed.
    args.res.headers.append("ratelimit-policy", policy);
    args.res.headers.append("ratelimit", `"${name}";r=${result.remaining};t=${reset}`);
    if (!result.allowed) {
      throw new MitionError(429, undefined, "Too many requests", {
        headers: { "retry-after": String(reset) },
      });
    }
  };
}
