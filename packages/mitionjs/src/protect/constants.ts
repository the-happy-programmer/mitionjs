/** Error codes `mitionjs/protect` sends that aren't the default for their status. */
export const PROTECT_ERROR_CODES = {
  storeFailed: "PROTECTION_UNAVAILABLE",
  keyRequired: "IDEMPOTENCY_KEY_REQUIRED",
  keyInvalid: "IDEMPOTENCY_KEY_INVALID",
  keyReused: "IDEMPOTENCY_KEY_REUSED",
  keyInProgress: "IDEMPOTENCY_KEY_IN_PROGRESS",
} as const;

export const DEFAULT_MEMORY_MAX_KEYS = 10_000;
export const DEFAULT_RATE_LIMIT_NAME = "default";
export const DEFAULT_IN_FLIGHT_NAME = "in-flight";
export const DEFAULT_IN_FLIGHT_TTL_MS = 60_000;
export const DEFAULT_IDEMPOTENCY_NAME = "idempotency";
export const DEFAULT_IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_BEARER_MAX_LENGTH = 4096;
export const DEFAULT_REQUEST_ID_HEADER = "x-request-id";

/** Limit names go into headers and store keys, so they are kept to a plain token. */
export const LIMIT_NAME_PATTERN = /^[\w-]{1,64}$/;

/** `Bearer <token>`: one space, and a token in the RFC 6750 `b64token` alphabet. */
export const BEARER_PATTERN = /^bearer ([\w\-.~+/]+=*)$/i;

/** Visible ASCII only, so a key can't carry control characters into a store or a log. */
export const IDEMPOTENCY_KEY_PATTERN = /^[\x21-\x7e]{1,255}$/;

/** Incoming request IDs that are safe to log and echo. */
export const REQUEST_ID_PATTERN = /^[\w\-.:]{1,128}$/;

/** The `boundary` parameter of a multipart Content-Type, quoted or not. */
export const MULTIPART_BOUNDARY_PATTERN = /;\s*boundary=(?:"([^"]+)"|([^\s;]+))/i;

/** Bytes turned into text per `String.fromCharCode` call, well under engines' argument limits. */
export const BYTE_STRING_CHUNK = 8192;

/** Responses of this type never end, so they are never saved for replay. */
export const EVENT_STREAM_MEDIA_TYPE = "text/event-stream";

/** The longest delay timers support (2^31 - 1 ms, about 24.8 days). Longer ones fire at once. */
export const MAX_TIMEOUT_MS = 2_147_483_647;

export const IDEMPOTENCY_KEY_HEADER = "idempotency-key";
export const IDEMPOTENCY_REPLAYED_HEADER = "idempotent-replayed";
