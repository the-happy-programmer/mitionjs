import { DEFAULT_SECURITY_HEADERS, ERROR_CODES, SAFE_METHODS } from "./constants.js";
import { MitionError } from "./errors.js";
import type { CsrfOptions, SecurityHeaderOptions } from "./types.js";

const csrfRejected = () => new MitionError(403, ERROR_CODES.csrf, "Cross-origin request rejected");

function hostOf(origin: string): string | undefined {
  try {
    return new URL(origin).host;
  } catch {
    return undefined; // e.g. the opaque origin "null", which never matches
  }
}

/** The host the browser sent the request to, which can differ from request.url behind a proxy. */
function publicHost(request: Request, url: URL): string {
  return (
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ?? request.headers.get("host") ?? url.host
  );
}

/**
 * Rejects cross-site browser requests that change state (POST, PUT, PATCH,
 * DELETE), which stops CSRF attacks through HTML forms.
 *
 * Browsers send `Origin` and/or `Sec-Fetch-Site` on these requests and pages
 * cannot forge them. Requests with neither header come from servers, CLIs or
 * old browsers, which cannot carry a victim's cookies, so they are allowed.
 * A cross-site page also cannot set `Host` or `X-Forwarded-Host`, so comparing
 * against them is safe (Next.js server actions do the same).
 */
export function checkCsrf(request: Request, options: CsrfOptions): void {
  if (SAFE_METHODS.has(request.method)) return;

  const origin = request.headers.get("origin");
  if (origin === null) {
    if (request.headers.get("sec-fetch-site") === "cross-site") throw csrfRejected();
    return;
  }

  if (options.origins?.includes(origin)) return;
  const url = new URL(request.url);
  if (origin === url.origin || hostOf(origin) === publicHost(request, url)) return;
  throw csrfRejected();
}

/** Turns the `securityHeaders` option into the headers to send. */
export function resolveSecurityHeaders(option: SecurityHeaderOptions | undefined): Headers {
  const headers = new Headers();
  if (option === false) return headers;
  const overrides = typeof option === "object" ? option : {};
  for (const [key, value] of Object.entries({ ...DEFAULT_SECURITY_HEADERS, ...overrides })) {
    if (value !== false) headers.set(key, value);
  }
  return headers;
}
