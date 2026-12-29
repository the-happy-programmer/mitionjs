import { HTTP_ERROR_CODE, JSON_MEDIA_TYPE } from "./constants.js";
import type { CallArgs, CallOptions, ErrorBody, InferOutput, Route } from "./types.js";

/** Thrown by {@link call} when the server responds with an error status. */
export class MitionClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "MitionClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function withQuery(url: string | URL, query: unknown): string {
  const text = url.toString();
  if (query === undefined || query === null) return text;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) search.append(key, String(item));
  }
  const qs = search.toString();
  if (!qs) return text;
  return text + (text.includes("?") ? "&" : "?") + qs;
}

/** Bodies fetch already knows how to send are passed through; anything else is sent as JSON. */
function encodeBody(body: unknown, headers: Headers): BodyInit | undefined {
  if (body === undefined) return undefined;
  if (body instanceof FormData || body instanceof URLSearchParams || body instanceof Blob) return body;
  if (!headers.has("content-type")) headers.set("content-type", JSON_MEDIA_TYPE);
  return JSON.stringify(body);
}

function parseJson(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined; // a non-JSON body (e.g. a proxy's HTML error page) is treated as empty
  }
}

function toClientError(response: Response, data: unknown): MitionClientError {
  const error = (data as Partial<ErrorBody> | undefined)?.error;
  return new MitionClientError(
    response.status,
    error?.code ?? HTTP_ERROR_CODE,
    error?.message ?? (response.statusText || `Request failed with status ${response.status}`),
    error?.details,
  );
}

/**
 * Calls a mitionjs route with typed input and output. Import the route as a
 * type only, so no server code reaches the browser.
 *
 * @example
 * import type { GET } from "@/app/api/user/route";
 * const user = await call<typeof GET>("/api/user", { query: { id: "1" } });
 */
export async function call<R extends Route>(
  url: string | URL,
  ...[options]: CallArgs<R>
): Promise<InferOutput<R>> {
  // Inside the function the route's generics are erased: work with the widest option shape.
  const opts = (options ?? {}) as CallOptions<Route> & { query?: unknown; body?: unknown };
  const headers = new Headers(opts.headers);
  const body = encodeBody(opts.body, headers);
  if (!headers.has("accept")) headers.set("accept", JSON_MEDIA_TYPE);

  const response = await (opts.fetch ?? fetch)(withQuery(url, opts.query), {
    ...opts.init,
    method: opts.method ?? (body === undefined ? "GET" : "POST"),
    headers,
    body,
    signal: opts.signal,
  });

  const data = parseJson(await response.text());
  if (!response.ok) throw toClientError(response, data);
  // The route's types describe this body; the server validated it against them.
  return data as InferOutput<R>;
}

export type { CallOptions, InferInput, InferOutput, Jsonify } from "./types.js";
