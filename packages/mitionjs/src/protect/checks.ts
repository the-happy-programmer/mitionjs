import { MitionError } from "../errors.js";
import type { MaybePromise } from "../types.js";
import { LIMIT_NAME_PATTERN, PROTECT_ERROR_CODES } from "./constants.js";

/**
 * Runs a store call. A store that fails refuses the request with a 503 whose
 * cause reaches `onError` only: a protection that can't run must not be skipped.
 */
export async function fromStore<T>(call: () => MaybePromise<T>): Promise<T> {
  try {
    return await call();
  } catch (cause) {
    throw new MitionError(503, PROTECT_ERROR_CODES.storeFailed, undefined, { cause });
  }
}

/**
 * Runs a store call whose failure must not change the response, because the
 * request has already been decided. Each caller says why ignoring it is safe.
 */
export async function bestEffort(call: () => MaybePromise<unknown>): Promise<void> {
  try {
    await call();
  } catch {
    // Deliberately ignored: see the caller.
  }
}

/** Throws at startup for a limit that would never work, instead of failing on requests. */
export function assertPositive(option: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) throw new TypeError(`${option} must be a positive number`);
}

/** Checks a limit name, which goes into headers and store keys. */
export function assertName(name: string): string {
  if (!LIMIT_NAME_PATTERN.test(name)) {
    throw new TypeError(`Invalid limit name "${name}": use letters, digits, "-" and "_"`);
  }
  return name;
}
