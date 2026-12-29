import { JSON_HEADERS } from "./constants.js";
import { mergeHeaders } from "./headers.js";
import type { MitionError } from "./errors.js";
import type { ResponseState } from "./types.js";

/**
 * Builds a route's responses. Headers are layered from least to most
 * specific: the route's configured headers, then `res.headers` set during the
 * request, then headers belonging to the response itself.
 */
export function createResponder(routeHeaders: Headers) {
  const respond = (status: number, body: BodyInit | null, ...layers: (HeadersInit | undefined)[]) => {
    const headers = new Headers(routeHeaders);
    for (const layer of layers) mergeHeaders(headers, layer);
    return new Response(body, { status, headers });
  };

  return {
    /** Sends a Response returned by user code, adding the route's headers. */
    passThrough: (response: Response, res: ResponseState) =>
      respond(response.status, response.body, res.headers, response.headers),

    /** Sends data as JSON, or 204 when there is none and no other status was set. */
    json: (data: unknown, res: ResponseState) =>
      data === undefined
        ? respond(res.status === 200 ? 204 : res.status, null, res.headers)
        : respond(res.status, JSON.stringify(data), res.headers, JSON_HEADERS),

    /** Sends the default error body. */
    error: (error: MitionError, res: ResponseState) =>
      respond(error.status, JSON.stringify(error), res.headers, error.headers, JSON_HEADERS),
  };
}
