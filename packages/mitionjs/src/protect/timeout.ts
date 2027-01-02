import { MitionError } from "../errors.js";
import type { WrapArgs } from "../types.js";
import { assertPositive } from "../assert.js";
import { MAX_TIMEOUT_MS } from "./constants.js";
import { heldRequests } from "./held-requests.js";

/**
 * A wrapper (`.wrap()`) that answers 504 if the rest of the route takes longer
 * than `ms`. It adds `ctx.signal`, which aborts at the deadline: pass it to
 * `fetch` and database calls, because JavaScript can't stop a handler that
 * ignores it. That handler keeps running after the 504, and what it throws
 * later still reaches `onError`. Add it before `inFlight()` and
 * `idempotency()`: inside them, a request fails with a TypeError, because the
 * 504 would free their slot or key while the handler still runs.
 *
 * @example
 * api.wrap(timeout(10_000)).handle(({ ctx }) => fetch(url, { signal: ctx.signal }))
 */
export function timeout(ms: number) {
  assertPositive("ms", ms);
  if (ms > MAX_TIMEOUT_MS) throw new TypeError(`ms must be at most ${MAX_TIMEOUT_MS}`);

  return async ({
    request,
    next,
  }: WrapArgs<unknown, unknown, { signal: AbortSignal }>): Promise<Response> => {
    if (heldRequests.has(request)) {
      throw new TypeError("Add timeout() before inFlight() and idempotency(), not after");
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort(new DOMException("The route timed out", "TimeoutError"));
        reject(new MitionError(504));
      }, ms);
    });
    try {
      return await Promise.race([next({ signal: controller.signal }), deadline]);
    } finally {
      clearTimeout(timer);
    }
  };
}
