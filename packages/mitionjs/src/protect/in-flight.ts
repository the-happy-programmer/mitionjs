import { MitionError } from "../errors.js";
import type { WrapArgs } from "../types.js";
import { assertPositive } from "../assert.js";
import { assertName, bestEffort, fromStore } from "./checks.js";
import { DEFAULT_IN_FLIGHT_NAME, DEFAULT_IN_FLIGHT_TTL_MS } from "./constants.js";
import { heldRequests } from "./held-requests.js";
import { memoryInFlightStore } from "./memory-stores.js";
import type { InFlightOptions } from "./types.js";

/**
 * A wrapper (`.wrap()`) that lets each key run at most `max` requests at once.
 * Extra requests get a 429 straight away instead of waiting. The slot is
 * released when the rest of the route finishes, however it ends. Add it after
 * `timeout()`, so a slot stays taken while a timed-out handler still runs.
 *
 * @example
 * authed.wrap(inFlight({ key: ({ ctx }) => ctx.user.id, max: 2 }))
 */
export function inFlight<TCtx, TMeta>(options: InFlightOptions<TCtx, TMeta>) {
  const { key, max, ttlMs = DEFAULT_IN_FLIGHT_TTL_MS } = options;
  assertPositive("max", max);
  assertPositive("ttlMs", ttlMs);
  const name = assertName(options.name ?? DEFAULT_IN_FLIGHT_NAME);
  const store = options.store ?? memoryInFlightStore();

  return async ({ next, ...args }: WrapArgs<TCtx, TMeta>): Promise<Response> => {
    const storeKey = `${name}:${await key(args)}`;
    const acquired = await fromStore(() => store.acquire(storeKey, max, ttlMs));
    if (!acquired) {
      throw new MitionError(429, undefined, "Too many requests in progress", {
        headers: { "retry-after": "1" },
      });
    }
    heldRequests.add(args.request);
    try {
      return await next();
    } finally {
      // The response is already decided. A failed release only holds the slot
      // until the store's TTL frees it, which is safer than failing the request.
      await bestEffort(() => store.release(storeKey));
    }
  };
}
