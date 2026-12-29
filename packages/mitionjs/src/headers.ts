/**
 * Copies `source` into `target`, later values replacing earlier ones, except
 * `set-cookie`, where every value is kept. Returns `target`.
 */
export function mergeHeaders(target: Headers, source: HeadersInit | undefined): Headers {
  if (source === undefined) return target;
  for (const [key, value] of new Headers(source)) {
    if (key === "set-cookie") target.append(key, value);
    else target.set(key, value);
  }
  return target;
}
