import type { MaybePromise, MiddlewareArgs } from "../types.js";

/**
 * Picks who a limit applies to, from the request and the `ctx` built so far:
 * usually the signed-in user's id. Whatever it returns is trusted, so don't
 * return a header a client can set (such as a raw `X-Forwarded-For`) unless a
 * proxy you control sets it.
 */
export type KeyFunction<TCtx, TMeta> = (args: MiddlewareArgs<TCtx, TMeta>) => MaybePromise<string>;

/** Options every in-memory store takes. */
export interface MemoryStoreOptions {
  /** Most keys kept. Past it the least recently used key is dropped. Default 10 000. */
  maxKeys?: number;
  /** The clock, in milliseconds. Default `Date.now`. For tests. */
  now?: () => number;
}

/* ------------------------------------------------------------------------ */
/* Rate limits                                                               */
/* ------------------------------------------------------------------------ */

export interface RateLimitResult {
  /**
   * Whether this request is within the limit. The memory store doesn't count
   * refused requests; a store may count them, which only makes it stricter.
   */
  allowed: boolean;
  /** Requests left in the current window. */
  remaining: number;
  /** Milliseconds until a request is next allowed (refused) or the window frees up (allowed). */
  resetMs: number;
}

/** Counts requests per key. Must be atomic per key when shared by several servers. */
export interface RateLimitStore {
  take(key: string, limit: number, windowMs: number): MaybePromise<RateLimitResult>;
}

export interface RateLimitOptions<TCtx, TMeta> {
  /** Who the limit applies to. Required: there is no safe default. */
  key: KeyFunction<TCtx, TMeta>;
  /** Requests allowed per window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
  /**
   * Names the limit in the `RateLimit` headers and in store keys, so several
   * limits can share one store. Letters, digits, `-` and `_`. Default "default".
   */
  name?: string;
  /** Where counts are kept. Default an in-memory store, for one server. */
  store?: RateLimitStore;
  /** Let requests through when the store fails. Default `false`: they get a 503. */
  failOpen?: boolean;
}

/* ------------------------------------------------------------------------ */
/* Requests in flight                                                        */
/* ------------------------------------------------------------------------ */

/** Counts requests running per key. Must be atomic per key when shared by several servers. */
export interface InFlightStore {
  /**
   * Takes a slot if fewer than `max` are taken. `ttlMs` is how long a shared
   * store should keep a slot whose server died before releasing it.
   */
  acquire(key: string, max: number, ttlMs: number): MaybePromise<boolean>;
  release(key: string): MaybePromise<void>;
}

export interface InFlightOptions<TCtx, TMeta> {
  /** Who the limit applies to. */
  key: KeyFunction<TCtx, TMeta>;
  /** Requests per key allowed to run at once. */
  max: number;
  /** Names the limit in store keys. Default "in-flight". */
  name?: string;
  /** Where counts are kept. Default an in-memory store, for one server. */
  store?: InFlightStore;
  /** Passed to `store.acquire`. Default 60 seconds. */
  ttlMs?: number;
}

/* ------------------------------------------------------------------------ */
/* Idempotency                                                               */
/* ------------------------------------------------------------------------ */

/** A response saved for replay. Only the status, body and content type are kept. */
export interface StoredResponse {
  status: number;
  contentType: string | null;
  body: Uint8Array<ArrayBuffer>;
}

export type IdempotencyRecord =
  | { state: "running"; fingerprint: string }
  | { state: "done"; fingerprint: string; response: StoredResponse };

/** Remembers requests by Idempotency-Key. Must be atomic per key when shared by several servers. */
export interface IdempotencyStore {
  /**
   * Claims `key` as running and returns `undefined`, or, when the key is
   * already claimed and not expired, returns its record unchanged.
   */
  begin(key: string, fingerprint: string, ttlMs: number): MaybePromise<IdempotencyRecord | undefined>;
  /** Saves the response of a claimed key. */
  finish(key: string, record: IdempotencyRecord & { state: "done" }, ttlMs: number): MaybePromise<void>;
  /** Frees a claimed key so the request can be retried (the handler failed). */
  abandon(key: string): MaybePromise<void>;
}

export interface IdempotencyOptions<TCtx, TMeta> {
  /**
   * Whose keys these are, usually the user's id. Keys are only matched
   * within one scope, so a client can never replay someone else's response.
   */
  scope: KeyFunction<TCtx, TMeta>;
  /** Refuse unsafe requests without an Idempotency-Key. Default `true`. */
  required?: boolean;
  /** How long a key and its response are kept, in milliseconds. Default 24 hours. */
  ttlMs?: number;
  /** Largest body hashed into the request's fingerprint. Default the route default, 1 MiB. */
  maxBodySize?: number;
  /**
   * Largest response saved for replay. Default 1 MiB. A larger response, or an
   * event stream, isn't saved: its key stays claimed until `ttlMs`, so retries
   * get a 409 instead of running the request twice.
   */
  maxResponseSize?: number;
  /** Names these keys in the store. Default "idempotency". */
  name?: string;
  /** Where keys are kept. Default an in-memory store, for one server. */
  store?: IdempotencyStore;
}

/* ------------------------------------------------------------------------ */
/* Bearer tokens and request IDs                                             */
/* ------------------------------------------------------------------------ */

export interface BearerOptions {
  /** Longest token accepted, in characters. Default 4096. */
  maxLength?: number;
}

export interface RequestIdOptions {
  /** The header the ID is sent in. Default "x-request-id". */
  header?: string;
  /**
   * Reuse an ID the request arrived with, e.g. from your own load balancer.
   * Only IDs of 1 to 128 letters, digits, `-`, `_`, `.` and `:` are used.
   * Default `false`: clients can set this header too.
   */
  trustIncoming?: boolean;
}
