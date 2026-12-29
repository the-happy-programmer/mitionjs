import type { BodyKind, Limits } from "./types.js";

export const DEFAULT_LIMITS: Readonly<Limits> = { bodySize: 1024 * 1024, depth: 32, keys: 1000 };

export const DEFAULT_ACCEPT: readonly BodyKind[] = ["json", "form", "multipart"];

/**
 * Locked-down defaults for API responses. A JSON API never needs to be framed,
 * sniffed, cached by shared caches or embedded cross-origin.
 */
export const DEFAULT_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "cross-origin-resource-policy": "same-origin",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};

/** Keys that enable prototype pollution when parsed data is later merged. */
export const FORBIDDEN_KEYS: ReadonlySet<string> = /* @__PURE__ */ new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

/** Methods that must not change state, so CSRF checks skip them. */
export const SAFE_METHODS: ReadonlySet<string> = /* @__PURE__ */ new Set(["GET", "HEAD", "OPTIONS"]);

export const JSON_MEDIA_TYPE = "application/json";
export const JSON_CONTENT_TYPE = `${JSON_MEDIA_TYPE}; charset=utf-8`;
export const JSON_HEADERS: HeadersInit = { "content-type": JSON_CONTENT_TYPE };
export const FORM_MEDIA_TYPE = "application/x-www-form-urlencoded";
export const MULTIPART_MEDIA_TYPE = "multipart/form-data";

/**
 * The default error code for each status. Errors thrown with only a status
 * (`new MitionError(413)`) get their code from here.
 */
export const STATUS_CODES: Readonly<Record<number, string>> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  405: "METHOD_NOT_ALLOWED",
  409: "CONFLICT",
  413: "PAYLOAD_TOO_LARGE",
  415: "UNSUPPORTED_MEDIA_TYPE",
  422: "UNPROCESSABLE_CONTENT",
  429: "TOO_MANY_REQUESTS",
  500: "INTERNAL_SERVER_ERROR",
  503: "SERVICE_UNAVAILABLE",
};

/** Codes mitionjs sends that aren't the default for their status. Codes you throw can be anything. */
export const ERROR_CODES = {
  validation: "VALIDATION_ERROR",
  invalidJson: "INVALID_JSON",
  invalidForm: "INVALID_FORM_DATA",
  tooComplex: "PAYLOAD_TOO_COMPLEX",
  csrf: "CSRF_REJECTED",
  invalidOutput: "OUTPUT_VALIDATION_FAILED",
  /** For statuses with no entry in STATUS_CODES. */
  unknown: "ERROR",
} as const;

/** Used by the client when an error response has no mitionjs body. Kept separate so the client bundle stays small. */
export const HTTP_ERROR_CODE = "HTTP_ERROR";
