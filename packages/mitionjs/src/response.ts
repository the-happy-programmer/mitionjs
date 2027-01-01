import { JSON_HEADERS, NULL_BODY_STATUSES } from "./constants.js";
import { mergeHeaders } from "./headers.js";
import { errorBody, toMitionError, type MitionError } from "./errors.js";
import type { ResponseState } from "./types.js";

/**
 * Builds a route's responses. Headers are layered from least to most
 * specific: the route's configured headers, then `res.headers` set during the
 * request, then headers belonging to the response itself.
 */
export function createResponder(routeHeaders: Headers) {
  // Responses this route built, which a wrapper may hand back unchanged.
  const built = new WeakSet<Response>();
  const respond = (status: number, body: BodyInit | null, ...layers: (HeadersInit | undefined)[]) => {
    const headers = new Headers(routeHeaders);
    for (const layer of layers) mergeHeaders(headers, layer);
    const response = new Response(body, { status, headers });
    built.add(response);
    return response;
  };

  return {
    /**
     * Sends a Response returned by user code, adding the route's headers.
     * `errorHeaders` are those of the error an `onError` Response replaces.
     * One this route built already has them, and adding `res` cookies again
     * would send them twice.
     */
    passThrough: (response: Response, res: ResponseState, errorHeaders?: HeadersInit) =>
      built.has(response)
        ? response
        : respond(response.status, response.body, res.headers, errorHeaders, response.headers),

    /** Sends data as JSON, or no body when there is no data or the status allows none. */
    json: (data: unknown, res: ResponseState) =>
      data === undefined || NULL_BODY_STATUSES.includes(res.status)
        ? respond(res.status === 200 ? 204 : res.status, null, res.headers)
        : respond(res.status, JSON.stringify(data), res.headers, JSON_HEADERS),

    /** Sends the default error body. */
    error: (error: MitionError, res: ResponseState) => {
      try {
        return respond(
          error.status,
          JSON.stringify(errorBody(error)),
          res.headers,
          error.headers,
          JSON_HEADERS,
        );
      } catch {
        // The error can't be sent as it is (details that aren't JSON, invalid
        // headers). onError has already seen it, so a generic 500 is safe.
        return respond(500, JSON.stringify(errorBody(toMitionError(undefined))), res.headers, JSON_HEADERS);
      }
    },
  };
}
