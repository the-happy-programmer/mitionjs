import { ERROR_CODES, STATUS_CODES } from "./constants.js";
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

  constructor(status: number, code?: string, message?: string, options: MitionErrorOptions = {}) {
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
    this.expose = options.expose ?? status < 500;
  }

  /** The body sent to the client. Unexposed errors only reveal their code. */
  toJSON(): ErrorBody {
    if (!this.expose) return { error: { code: this.code, message: humanize(this.code) } };
    return this.details === undefined
      ? { error: { code: this.code, message: this.message } }
      : { error: { code: this.code, message: this.message, details: this.details } };
  }
}

/** Turns anything thrown into a MitionError, hiding unknown errors behind a generic 500. */
export function toMitionError(error: unknown): MitionError {
  if (error instanceof MitionError) return error;
  return new MitionError(500, undefined, undefined, { cause: error, expose: false });
}
