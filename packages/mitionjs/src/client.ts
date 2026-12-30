import { HTTP_ERROR_CODE, INVALID_RESPONSE_CODE, JSON_MEDIA_TYPE } from "./constants.js";

const NOT_JSON = Symbol("not JSON");
import type { CallOptions, ErrorBody, InferOutput, Route } from "./types.js";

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

/** A query or form value as sent: files as they are, dates as ISO text, other values as text. */
function fieldValue(value: unknown): string | Blob {
  if (value instanceof Blob) return value;
  if (value instanceof Date) return value.toISOString();
  // A URL or form field can't hold an object; failing beats sending "[object Object]".
  if (typeof value === "object") throw new TypeError("Query and form values can't be objects");
  return String(value);
}

/** Appends each field of `fields`. Arrays become repeated fields; `undefined` and `null` are left out. */
function appendFields(fields: object, append: (key: string, value: string | Blob) => void): void {
  for (const [key, value] of Object.entries(fields)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined && item !== null) append(key, fieldValue(item));
    }
  }
}

function withQuery(url: string | URL, query: unknown): string {
  const text = url.toString();
  if (query === undefined || query === null) return text;
  const search = new URLSearchParams();
  appendFields(query, (key, value) => search.append(key, String(value)));
  const qs = search.toString();
  if (!qs) return text;
  // The query goes before any #hash, which never reaches the server.
  const [path = "", hash] = text.split(/(?=#)/, 2);
  return path + (path.includes("?") ? "&" : "?") + qs + (hash ?? "");
}

/**
 * Bodies fetch already knows how to send are passed through. An object
 * holding files is sent as multipart form data, and anything else as JSON.
 */
function encodeBody(body: unknown, headers: Headers): BodyInit | undefined {
  if (body === undefined) return undefined;
  if (body instanceof FormData || body instanceof URLSearchParams || body instanceof Blob) return body;
  if (
    body !== null &&
    typeof body === "object" &&
    Object.values(body)
      .flat()
      .some((v) => v instanceof Blob)
  ) {
    const form = new FormData();
    appendFields(body, (key, value) => form.append(key, value));
    return form;
  }
  if (!headers.has("content-type")) headers.set("content-type", JSON_MEDIA_TYPE);
  return JSON.stringify(body);
}

/** Parses a response body. Returns `NOT_JSON` for a body that isn't JSON, such as an HTML login page. */
function parseJson(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return NOT_JSON;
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
 * const user = await call<typeof GET>("/api/user", { method: "GET", query: { id: "1" } });
 */
export async function call<R extends Route>(
  url: string | URL,
  options: CallOptions<R>,
): Promise<InferOutput<R>> {
  // Inside the function the route's generics are erased: work with the widest option shape.
  const opts = options as CallOptions<Route> & { query?: unknown; body?: unknown };
  const headers = new Headers(opts.headers);
  const body = encodeBody(opts.body, headers);
  if (!headers.has("accept")) headers.set("accept", JSON_MEDIA_TYPE);

  const response = await (opts.fetch ?? fetch)(withQuery(url, opts.query), {
    ...opts.init,
    method: opts.method,
    headers,
    body,
    signal: opts.signal,
  });

  const data = parseJson(await response.text());
  if (!response.ok) throw toClientError(response, data);
  // A success that isn't JSON (a proxy or login page answering instead of the route) is not the route's data.
  if (data === NOT_JSON) {
    throw new MitionClientError(response.status, INVALID_RESPONSE_CODE, "Response is not JSON");
  }
  // The route's types describe this body; the server validated it against them.
  return data as InferOutput<R>;
}

export type { CallOptions, HttpMethod, InferInput, InferOutput, Jsonify } from "./types.js";
