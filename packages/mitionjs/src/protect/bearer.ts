import { MitionError } from "../errors.js";
import type { MaybePromise, MiddlewareArgs } from "../types.js";
import { assertPositive } from "../assert.js";
import { BEARER_PATTERN, DEFAULT_BEARER_MAX_LENGTH } from "./constants.js";
import type { BearerOptions } from "./types.js";

/** RFC 6750: no error code when credentials are missing, `invalid_token` when they're wrong. */
const unauthorized = (message: string, challenge: string) =>
  new MitionError(401, undefined, message, { headers: { "www-authenticate": challenge } });

/**
 * Middleware that reads `Authorization: Bearer <token>` strictly (one space,
 * RFC 6750 characters, a length cap) and passes the token to `verify`. What
 * `verify` returns is added to `ctx`; `null` or `undefined` means the token is
 * not valid. Both cases get a 401 with `WWW-Authenticate`, and the token is
 * never echoed. An error `verify` throws propagates, so the request fails closed.
 *
 * @example
 * api.use(bearer(async (token) => {
 *   const session = await sessions.find(token);
 *   return session && { user: session.user };
 * }))
 */
export function bearer<TCtx, TMeta, R extends object>(
  verify: (token: string, args: MiddlewareArgs<TCtx, TMeta>) => MaybePromise<R | null | undefined>,
  options: BearerOptions = {},
) {
  const { maxLength = DEFAULT_BEARER_MAX_LENGTH } = options;
  assertPositive("maxLength", maxLength);

  return async (args: MiddlewareArgs<TCtx, TMeta>): Promise<R> => {
    const header = args.request.headers.get("authorization");
    if (header === null) throw unauthorized("Missing bearer token", "Bearer");
    const invalid = () => unauthorized("Invalid bearer token", 'Bearer error="invalid_token"');
    // Length first, so the pattern never runs on an oversized header. "Bearer " is 7 characters.
    const token = header.length <= maxLength + 7 ? BEARER_PATTERN.exec(header)?.[1] : undefined;
    if (token === undefined) throw invalid();
    const result = await verify(token, args);
    if (result === null || result === undefined) throw invalid();
    return result;
  };
}
