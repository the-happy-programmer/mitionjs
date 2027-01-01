import { DEFAULT_MEMORY_MAX_KEYS } from "./constants.js";
import type {
  IdempotencyRecord,
  IdempotencyStore,
  InFlightStore,
  MemoryStoreOptions,
  RateLimitStore,
} from "./types.js";

/** Sets `key` as the most recently used, dropping the least recently used past `maxKeys`. */
function touch<V>(entries: Map<string, V>, key: string, value: V, maxKeys: number): void {
  // Maps keep insertion order, so deleting first moves the key to the end.
  entries.delete(key);
  entries.set(key, value);
  if (entries.size <= maxKeys) return;
  const oldest = entries.keys().next();
  if (!oldest.done) entries.delete(oldest.value);
}

/**
 * Drops the least recently used entry if it has expired. Called on every use,
 * it clears stale keys without a timer, which serverless runtimes may freeze.
 */
function sweepOldest(entries: Map<string, { expiresAt: number }>, now: number): void {
  const oldest = entries.entries().next();
  if (!oldest.done && oldest.value[1].expiresAt <= now) entries.delete(oldest.value[0]);
}

/**
 * A rate-limit store in this server's memory, with an exact sliding window:
 * it keeps one timestamp per request in the window. Counts are per process
 * and are lost on restart. Share a store such as Redis across servers.
 */
export function memoryRateLimitStore(options: MemoryStoreOptions = {}): RateLimitStore {
  const { maxKeys = DEFAULT_MEMORY_MAX_KEYS, now = Date.now } = options;
  const entries = new Map<string, { times: number[]; expiresAt: number }>();

  return {
    take(key, limit, windowMs) {
      const time = now();
      sweepOldest(entries, time);
      const times = (entries.get(key)?.times ?? []).filter((at) => at > time - windowMs);
      const allowed = times.length < limit;
      if (allowed) times.push(time);
      const oldest = times[0] ?? time;
      touch(entries, key, { times, expiresAt: (times.at(-1) ?? time) + windowMs }, maxKeys);
      return { allowed, remaining: limit - times.length, resetMs: oldest + windowMs - time };
    },
  };
}

/**
 * A store for `inFlight()` in this server's memory. Keys exist only while
 * requests run, so it needs no size limit, and `ttlMs` is not used: a slot is
 * always released when its request ends in this process.
 */
export function memoryInFlightStore(): InFlightStore {
  const counts = new Map<string, number>();
  return {
    acquire(key, max) {
      const count = counts.get(key) ?? 0;
      if (count >= max) return false;
      counts.set(key, count + 1);
      return true;
    },
    release(key) {
      const count = (counts.get(key) ?? 1) - 1;
      if (count > 0) counts.set(key, count);
      else counts.delete(key);
    },
  };
}

/**
 * An idempotency store in this server's memory. It keeps whole response
 * bodies, so keep `maxKeys` in line with your response sizes. Past it, the
 * least recently used key is forgotten and could run again.
 */
export function memoryIdempotencyStore(options: MemoryStoreOptions = {}): IdempotencyStore {
  const { maxKeys = DEFAULT_MEMORY_MAX_KEYS, now = Date.now } = options;
  const entries = new Map<string, { record: IdempotencyRecord; expiresAt: number }>();

  return {
    begin(key, fingerprint, ttlMs) {
      const time = now();
      sweepOldest(entries, time);
      const existing = entries.get(key);
      if (existing && existing.expiresAt > time) return existing.record;
      touch(entries, key, { record: { state: "running", fingerprint }, expiresAt: time + ttlMs }, maxKeys);
      return undefined;
    },
    finish(key, record, ttlMs) {
      touch(entries, key, { record, expiresAt: now() + ttlMs }, maxKeys);
    },
    abandon(key) {
      entries.delete(key);
    },
  };
}
