import type { MiddlewareArgs } from "../types.js";
import { DEFAULT_REQUEST_ID_HEADER, REQUEST_ID_PATTERN } from "./constants.js";
import type { RequestIdOptions } from "./types.js";

// Per-request state, not a constant: a WeakMap so IDs go away with their requests.
const ids = /* @__PURE__ */ new WeakMap<Request, string>();

/**
 * The ID `requestId()` gave a request, for `onError`, which gets the request
 * but not `ctx`. Undefined before the middleware ran (e.g. a CSRF rejection).
 */
export function getRequestId(request: Request): string | undefined {
  return ids.get(request);
}

/**
 * Middleware that gives each request an ID, sends it in `X-Request-Id` (error
 * responses included) and adds it to `ctx` as `requestId`. Log it in `onError`
 * with `getRequestId(request)`, so a user can quote the header and you can find
 * the error, without the response revealing anything else. Add it first.
 */
export function requestId(options: RequestIdOptions = {}) {
  const { header = DEFAULT_REQUEST_ID_HEADER, trustIncoming = false } = options;
  // Headers checks the name, so a bad one throws here, at startup, not on every request.
  new Headers().set(header, "");

  return ({ request, res }: MiddlewareArgs<unknown, unknown>): { requestId: string } => {
    const incoming = trustIncoming ? request.headers.get(header) : null;
    const id = incoming !== null && REQUEST_ID_PATTERN.test(incoming) ? incoming : crypto.randomUUID();
    ids.set(request, id);
    res.headers.set(header, id);
    return { requestId: id };
  };
}
