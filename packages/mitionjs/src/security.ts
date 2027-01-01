import { DEFAULT_SECURITY_HEADERS, ERROR_CODES, SAFE_METHODS } from "./constants.js";
import { MitionError } from "./errors.js";
import type { CsrfOptions, SecurityHeaderOptions } from "./types.js";

const csrfRejected = () => new MitionError(403, ERROR_CODES.csrf, "Cross-origin request rejected");

/** Whether `host` (a Host header value) names the same host as `origin`, ignoring a default port. */
function sameHost(origin: string, host: string): boolean {
  try {
    const { protocol, host: originHost } = new URL(origin);
    return originHost === new URL(`${protocol}//${host}`).host;
  } catch {
    return false; // e.g. the opaque origin "null", which never matches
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

  const fetchSite = request.headers.get("sec-fetch-site");
  // The browser's own verdict. It also covers `Origin: null`, which browsers
  // send for same-origin form posts from pages with a no-referrer policy.
  if (fetchSite === "same-origin") return;

  const origin = request.headers.get("origin");
  if (origin === null) {
    if (fetchSite === "cross-site") throw csrfRejected();
    return;
  }

  if (options.origins?.includes(origin)) return;
  const url = new URL(request.url);
  if (origin === url.origin || sameHost(origin, publicHost(request, url))) return;
  throw csrfRejected();
}

/**
 * Resolves the `csrf` option. Listed origins are normalised the way browsers
 * send `Origin` (no trailing slash, lowercase host); one that isn't a URL
 * throws here, at startup, instead of silently never matching. So does one
 * without an http(s) scheme, such as "localhost:3000": it resolves to the
 * opaque origin "null", which sandboxed iframes on any site send.
 */
export function resolveCsrf(option: boolean | CsrfOptions | undefined): CsrfOptions | undefined {
  if (option === false) return undefined;
  const origins = typeof option === "object" ? option.origins : undefined;
  return {
    origins: origins?.map((origin) => {
      const resolved = new URL(origin).origin;
      if (resolved === "null") throw new TypeError(`Invalid CSRF origin "${origin}"`);
      return resolved;
    }),
  };
}

/** Turns the `securityHeaders` option into the headers to send. */
export function resolveSecurityHeaders(option: SecurityHeaderOptions | undefined): Headers {
  if (option === false) return new Headers();
  const headers = new Headers(DEFAULT_SECURITY_HEADERS);
  // Headers ignores case, so "X-Frame-Options": false removes the default.
  for (const [key, value] of Object.entries(typeof option === "object" ? option : {})) {
    if (value === false) headers.delete(key);
    else headers.set(key, value);
  }
  return headers;
}
