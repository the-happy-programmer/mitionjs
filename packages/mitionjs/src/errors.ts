import { ERROR_CODES, NEXT_CONTROL_DIGEST, STATUS_CODES } from "./constants.js";
import type { ErrorBody, MitionErrorOptions } from "./types.js";

/** "NOT_FOUND" -> "Not found" */
const humanize = (code: string) => code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, " ");

/**
 * Throw this from middleware or handlers to send a controlled error response.
 *
 * @example throw new MitionError(404, "USER_NOT_FOUND", "No user with that id")
 */
export class MitionError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;
  readonly headers: HeadersInit | undefined;
  readonly expose: boolean;

  constructor(requestedStatus: number, code?: string, message?: string, options: MitionErrorOptions = {}) {
    // An error must have an error status. Anything else is a bug in the caller,
    // so it is sent as a 500 that hides its message.
    const valid = Number.isInteger(requestedStatus) && requestedStatus >= 400 && requestedStatus < 600;
    const status = valid ? requestedStatus : 500;
    const resolvedCode =
      code ?? STATUS_CODES[status] ?? (status >= 500 ? STATUS_CODES[500] : undefined) ?? ERROR_CODES.unknown;
    super(
      message ?? humanize(resolvedCode),
      options.cause === undefined ? undefined : { cause: options.cause },
    );
    this.name = "MitionError";
    this.status = status;
    this.code = resolvedCode;
    this.details = options.details;
    this.headers = options.headers;
    this.expose = valid && (options.expose ?? status < 500);
  }

  /** The body sent to the client. Unexposed errors only reveal their code. */
  toJSON(): ErrorBody {
    return errorBody(this);
  }
}

/**
 * The body sent to the client for an error, as a new object built from its
 * public fields only. Responses are built from this rather than from the
 * error itself, so the Error (its stack and cause) can never be serialised.
 */
export function errorBody(error: MitionError): ErrorBody {
  const { code } = error;
  if (!error.expose) return { error: { code, message: humanize(code) } };
  return error.details === undefined
    ? { error: { code, message: error.message } }
    : { error: { code, message: error.message, details: error.details } };
}

/**
 * Whether a thrown value belongs to the framework running the route: Next.js
 * control flow (`redirect()`, `notFound()`, rendering bailouts) or Hono's
 * `HTTPException`. These are rethrown so the framework handles them exactly
 * as it would without mitionjs.
 */
export function isFrameworkError(thrown: unknown): boolean {
  if (thrown === null || typeof thrown !== "object") return false;
  const { digest, getResponse } = thrown as { digest?: unknown; getResponse?: unknown };
  return (
    typeof getResponse === "function" || (typeof digest === "string" && NEXT_CONTROL_DIGEST.test(digest))
  );
}

/** Turns anything thrown into a MitionError, hiding unknown errors behind a generic 500. */
export function toMitionError(error: unknown): MitionError {
  if (error instanceof MitionError) return error;
  return new MitionError(500, undefined, undefined, { cause: error, expose: false });
}
