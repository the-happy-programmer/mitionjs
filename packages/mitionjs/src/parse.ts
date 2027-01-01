import {
  ERROR_CODES,
  FORBIDDEN_KEYS,
  FORM_MEDIA_TYPE,
  JSON_MEDIA_TYPE,
  MULTIPART_MEDIA_TYPE,
} from "./constants.js";
import { MitionError } from "./errors.js";
import type { BodyCache, BodyKind, Limits } from "./types.js";

const tooLarge = () => new MitionError(413, undefined, "Request body is too large");
const tooComplex = (part: string) =>
  new MitionError(400, ERROR_CODES.tooComplex, `Request ${part} is too complex`);
const unsupported = (message: string) => new MitionError(415, undefined, message);

function concat(chunks: Uint8Array[], size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** A body Hono's middleware already read, from Hono's cache. It is already in memory, so only its size is checked. */
async function readCached(cache: BodyCache | undefined, limit: number): Promise<Uint8Array> {
  if (!cache?.arrayBuffer) {
    throw new TypeError("Body already read: read request.clone() in middleware");
  }
  const bytes = new Uint8Array(await cache.arrayBuffer());
  if (bytes.byteLength > limit) throw tooLarge();
  return bytes;
}

/** Reads the body as bytes, stopping as soon as the limit is passed, whatever Content-Length claims. */
export async function readBytes(
  request: Request,
  limit: number,
  cache: BodyCache | undefined,
): Promise<Uint8Array> {
  const declared = request.headers.get("content-length");
  if (declared !== null && Number(declared) > limit) throw tooLarge();
  if (request.bodyUsed) return readCached(cache, limit);
  if (!request.body) return new Uint8Array(0);

  const reader = request.body.getReader();
  // A body that stops partway (a client disconnecting) is the request's fault, not the server's.
  const next = () =>
    reader.read().catch((cause: unknown) => {
      throw new MitionError(400, undefined, "Request body could not be read", { cause });
    });
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (let read = await next(); !read.done; read = await next()) {
    size += read.value.byteLength;
    if (size > limit) {
      // Not awaited: on a clone's stream, cancel only settles once the other
      // copy is cancelled too. It can fail if the stream already errored; the
      // request is refused either way.
      void reader.cancel().catch(() => {});
      throw tooLarge();
    }
    chunks.push(read.value);
  }
  return concat(chunks, size);
}

/** Strips forbidden keys and enforces depth and key limits, without recursion. */
function sanitizeJson(root: unknown, limits: Limits): unknown {
  let keys = 0;
  const stack: [unknown, number][] = [[root, 1]];
  for (let item = stack.pop(); item !== undefined; item = stack.pop()) {
    const [value, depth] = item;
    if (value === null || typeof value !== "object") continue;
    if (depth > limits.depth) throw tooComplex("body");
    if (Array.isArray(value)) {
      for (const child of value) stack.push([child, depth + 1]);
      continue;
    }
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      if (++keys > limits.keys) throw tooComplex("body");
      if (FORBIDDEN_KEYS.has(key)) delete record[key];
      else stack.push([record[key], depth + 1]);
    }
  }
  return root;
}

/**
 * Turns form fields or query params into a null-prototype object.
 * A key sent more than once becomes an array, in the order sent.
 */
export function entriesToObject<V>(
  entries: Iterable<[string, V]>,
  limits: Limits,
  part: string,
): Record<string, V | V[]> {
  const out: Record<string, V | V[]> = Object.create(null);
  let count = 0;
  for (const [key, value] of entries) {
    if (++count > limits.keys) throw tooComplex(part);
    if (FORBIDDEN_KEYS.has(key)) continue;
    const existing = out[key];
    if (existing === undefined) out[key] = value;
    else if (Array.isArray(existing)) existing.push(value);
    else out[key] = [existing, value];
  }
  return out;
}

/** Parses the URL's search params under the key limit. */
export function parseQuery(request: Request, limits: Limits): Record<string, string | string[]> {
  return entriesToObject(new URL(request.url).searchParams, limits, "query");
}

function bodyKindOf(contentType: string): BodyKind | undefined {
  const [mediaType = ""] = contentType.split(";");
  const type = mediaType.trim().toLowerCase();
  if (type === JSON_MEDIA_TYPE || (type.startsWith("application/") && type.endsWith("+json"))) return "json";
  if (type === FORM_MEDIA_TYPE) return "form";
  if (type === MULTIPART_MEDIA_TYPE) return "multipart";
  return undefined;
}

function parseJson(bytes: Uint8Array, limits: Limits): unknown {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new MitionError(400, ERROR_CODES.invalidJson, "Request body is not valid JSON");
  }
  return sanitizeJson(parsed, limits);
}

async function parseMultipart(bytes: Uint8Array, contentType: string, limits: Limits): Promise<unknown> {
  let form: FormData;
  try {
    // The bytes are already bounded, so letting the runtime parse multipart is safe.
    form = await new Response(bytes as BodyInit, { headers: { "content-type": contentType } }).formData();
  } catch {
    throw new MitionError(400, ERROR_CODES.invalidForm, "Request body is not valid form data");
  }
  // FormData is iterable at runtime everywhere, but older DOM typings don't say so.
  const entries = [...(form as unknown as Iterable<[string, FormDataEntryValue]>)];
  // Browsers send an empty file input as a nameless, empty file: treat it as missing.
  return entriesToObject(
    entries.filter(([, value]) => typeof value === "string" || value.name !== "" || value.size > 0),
    limits,
    "body",
  );
}

/**
 * Parses a request body under size, depth and key limits.
 * Returns `undefined` when the request has no body.
 */
export async function parseBody(
  request: Request,
  limits: Limits,
  accept: readonly BodyKind[],
  cache?: BodyCache,
): Promise<unknown> {
  const contentType = request.headers.get("content-type");
  if (contentType === null) {
    const bytes = await readBytes(request, limits.bodySize, cache);
    if (bytes.byteLength === 0) return undefined;
    throw unsupported("Missing Content-Type header");
  }

  const kind = bodyKindOf(contentType);
  if (kind === undefined || !accept.includes(kind)) throw unsupported("Unsupported Content-Type");

  const bytes = await readBytes(request, limits.bodySize, cache);
  if (bytes.byteLength === 0) return undefined;

  if (kind === "json") return parseJson(bytes, limits);
  if (kind === "form") {
    return entriesToObject(new URLSearchParams(new TextDecoder().decode(bytes)), limits, "body");
  }
  return parseMultipart(bytes, contentType, limits);
}
