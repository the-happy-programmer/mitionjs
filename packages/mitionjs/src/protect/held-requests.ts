// Per-request state, not a constant: a WeakSet so entries go away with their requests.
/**
 * Requests holding an `inFlight()` slot or an `idempotency()` key, which must
 * stay held for as long as the handler runs. `timeout()` checks it, because
 * inside those wrappers its early 504 would free the slot or key while the
 * handler still runs, and a retry could then run alongside it.
 */
export const heldRequests = /* @__PURE__ */ new WeakSet<Request>();
