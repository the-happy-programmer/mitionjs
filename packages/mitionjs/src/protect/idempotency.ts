import { DEFAULT_LIMITS, NULL_BODY_STATUSES, SAFE_METHODS } from "../constants.js";
import { MitionError } from "../errors.js";
import { readBytes } from "../parse.js";
import type { WrapArgs } from "../types.js";
import { assertPositive } from "../assert.js";
import { assertName, bestEffort, fromStore } from "./checks.js";
import {
  BYTE_STRING_CHUNK,
  DEFAULT_IDEMPOTENCY_NAME,
  DEFAULT_IDEMPOTENCY_TTL_MS,
  EVENT_STREAM_MEDIA_TYPE,
  IDEMPOTENCY_KEY_HEADER,
  IDEMPOTENCY_KEY_PATTERN,
  IDEMPOTENCY_REPLAYED_HEADER,
  MULTIPART_BOUNDARY_PATTERN,
  PROTECT_ERROR_CODES,
} from "./constants.js";
import { heldRequests } from "./held-requests.js";
import { memoryIdempotencyStore } from "./memory-stores.js";
import type { IdempotencyOptions, IdempotencyRecord, StoredResponse } from "./types.js";

/** Bytes as text, one character per byte, so nothing is lost on binary bodies. */
function byteString(bytes: Uint8Array): string {
  let text = "";
  for (let start = 0; start < bytes.length; start += BYTE_STRING_CHUNK) {
    text += String.fromCharCode(...bytes.subarray(start, start + BYTE_STRING_CHUNK));
  }
  return text;
}

/**
 * The body as hashed. fetch picks a new random multipart boundary every time
 * it sends a FormData, so the boundary is replaced: a retry of the same form
 * must hash the same.
 */
function hashedBody(body: Uint8Array, contentType: string | null): Uint8Array {
  const match = MULTIPART_BOUNDARY_PATTERN.exec(contentType ?? "");
  const boundary = match?.[1] ?? match?.[2];
  if (boundary === undefined) return body;
  return new TextEncoder().encode(byteString(body).replaceAll(`--${boundary}`, "--"));
}

/** Hex SHA-256 of the method, path, query and body, so a key reused for another request is caught. */
async function fingerprint(request: Request, maxBodySize: number): Promise<string> {
  const url = new URL(request.url);
  // A clone, so the route still reads the body after this. Read under the size limit, like the route does.
  const body = hashedBody(
    await readBytes(request.clone(), maxBodySize, undefined),
    request.headers.get("content-type"),
  );
  const head = new TextEncoder().encode(`${request.method}\n${url.pathname}${url.search}\n`);
  const bytes = new Uint8Array(head.byteLength + body.byteLength);
  bytes.set(head);
  bytes.set(body, head.byteLength);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The Idempotency-Key header, checked, or undefined when it's absent and allowed to be. */
function readKey(request: Request, required: boolean): string | undefined {
  const key = request.headers.get(IDEMPOTENCY_KEY_HEADER);
  if (key === null) {
    if (!required) return undefined;
    throw new MitionError(400, PROTECT_ERROR_CODES.keyRequired, "An Idempotency-Key header is required");
  }
  if (!IDEMPOTENCY_KEY_PATTERN.test(key)) {
    throw new MitionError(
      400,
      PROTECT_ERROR_CODES.keyInvalid,
      "Idempotency-Key must be 1 to 255 visible ASCII characters",
    );
  }
  return key;
}

/** Answers a repeat of a request that already ran or is running. */
function answerRepeat(record: IdempotencyRecord, fingerprintNow: string): Response {
  if (record.fingerprint !== fingerprintNow) {
    throw new MitionError(
      422,
      PROTECT_ERROR_CODES.keyReused,
      "This Idempotency-Key was used for a different request",
    );
  }
  if (record.state === "running") {
    throw new MitionError(
      409,
      PROTECT_ERROR_CODES.keyInProgress,
      "A request with this Idempotency-Key is still running",
      {
        headers: { "retry-after": "1" },
      },
    );
  }
  const { status, contentType, body } = record.response;
  const headers = new Headers({ [IDEMPOTENCY_REPLAYED_HEADER]: "true" });
  if (contentType !== null) headers.set("content-type", contentType);
  return new Response(NULL_BODY_STATUSES.includes(status) ? null : body, { status, headers });
}

/**
 * Whether a response is kept for replay. Server errors and 429s are not: the
 * request didn't really run, so a retry should run it.
 */
const isFinal = (status: number) => status < 500 && status !== 429;

/**
 * The response as saved for replay, read from a copy under `maxSize`, or
 * `undefined` when it can't be saved: an event stream (it never ends), a
 * larger body, or a stream that fails.
 */
async function toStored(response: Response, maxSize: number): Promise<StoredResponse | undefined> {
  const contentType = response.headers.get("content-type");
  if (contentType?.startsWith(EVENT_STREAM_MEDIA_TYPE)) return undefined;
  try {
    const body = await readBytes(response.clone(), maxSize, undefined);
    return { status: response.status, contentType, body };
  } catch {
    // Not saving is handled by the caller, which keeps the key claimed.
    return undefined;
  }
}

/**
 * A wrapper (`.wrap()`) that runs each unsafe request (POST, PUT, PATCH,
 * DELETE) once per `Idempotency-Key`. A repeat gets the first response back,
 * marked `Idempotent-Replayed: true`, without running the handler. A repeat
 * while the first still runs gets a 409, and a key reused for a different
 * request gets a 422. Only status, body and content type are replayed, never
 * cookies. Add it after the middleware `scope` needs, such as auth.
 *
 * @example
 * authed.wrap(idempotency({ scope: ({ ctx }) => ctx.user.id }))
 */
export function idempotency<TCtx, TMeta>(options: IdempotencyOptions<TCtx, TMeta>) {
  const {
    scope,
    required = true,
    ttlMs = DEFAULT_IDEMPOTENCY_TTL_MS,
    maxBodySize = DEFAULT_LIMITS.bodySize,
    maxResponseSize = DEFAULT_LIMITS.bodySize,
  } = options;
  assertPositive("ttlMs", ttlMs);
  assertPositive("maxBodySize", maxBodySize);
  assertPositive("maxResponseSize", maxResponseSize);
  const name = assertName(options.name ?? DEFAULT_IDEMPOTENCY_NAME);
  const store = options.store ?? memoryIdempotencyStore();

  return async ({ next, ...args }: WrapArgs<TCtx, TMeta>): Promise<Response> => {
    const { request } = args;
    if (SAFE_METHODS.has(request.method)) return next();
    const key = readKey(request, required);
    if (key === undefined) return next();

    // The key can't contain "\n", so the scope and key can't run into each other.
    const storeKey = `${name}:${await scope(args)}\n${key}`;
    const requestFingerprint = await fingerprint(request, maxBodySize);
    const existing = await fromStore(() => store.begin(storeKey, requestFingerprint, ttlMs));
    if (existing) return answerRepeat(existing, requestFingerprint);
    heldRequests.add(request);

    let response: Response;
    try {
      response = await next();
    } catch (thrown) {
      // Framework control flow (a Next.js redirect) left the route: let a retry
      // run again. If freeing the key fails, retries get a 409 until its TTL.
      await bestEffort(() => store.abandon(storeKey));
      throw thrown;
    }
    if (!isFinal(response.status)) {
      // If freeing the key fails, retries get a 409 until its TTL: never a second run.
      await bestEffort(() => store.abandon(storeKey));
      return response;
    }
    // The request has run. A response that can't be saved, or a failed save,
    // leaves the key "running" until its TTL, so retries get a 409 instead of
    // running it twice: send the real response.
    const stored = await toStored(response, maxResponseSize);
    if (stored === undefined) return response;
    const record = { state: "done", fingerprint: requestFingerprint, response: stored } as const;
    await bestEffort(() => store.finish(storeKey, record, ttlMs));
    return response;
  };
}
