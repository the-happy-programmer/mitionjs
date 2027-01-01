import { assertPositive } from "./assert.js";
import type { Limits } from "./types.js";

/**
 * Applies a change to request limits. A limit that is missing, `NaN` or not
 * positive throws at startup: `size > undefined` is never true, so such a
 * limit would silently let every request through.
 */
export function resolveLimits(base: Readonly<Limits>, change: Partial<Limits> | undefined): Limits {
  const limits = { ...base, ...change };
  for (const [name, value] of Object.entries(limits)) assertPositive(name, value);
  return limits;
}
