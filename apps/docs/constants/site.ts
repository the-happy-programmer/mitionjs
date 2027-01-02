import type { Metadata } from "next";

export const SITE_NAME = "mitionjs";
export const SITE_TITLE = "mitionjs: type-safe, secure API routes for Next.js and Hono";
export const SITE_DESCRIPTION =
  "Typed input, typed output and secure defaults for Next.js and Hono API routes and forms. Zero dependencies, under 4 KB.";
/** How page titles are shown: "Hono | mitionjs". */
export const TITLE_TEMPLATE = `%s | ${SITE_NAME}`;
export const SITE_LOCALE = "en_US";

/** Used when a build has neither SITE_URL nor a Vercel production domain, i.e. a local build. */
export const LOCAL_SITE_URL = "http://localhost:3000";

/** The repository as owner/name: the source of every GitHub URL the site uses. */
export const GITHUB_REPO = "the-happy-programmer/mitionjs";
export const GITHUB_URL = `https://github.com/${GITHUB_REPO}`;
export const NPM_URL = "https://www.npmjs.com/package/mitionjs";

/**
 * Robots rules for an indexable build. Lets search engines show large image previews
 * and full snippets, which they otherwise limit.
 */
export const INDEXABLE_ROBOTS: Metadata["robots"] = {
  index: true,
  follow: true,
  googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
};

/** Robots rules for Vercel previews and dev builds, which stay out of search results. */
export const UNINDEXED_ROBOTS: Metadata["robots"] = { index: false, follow: false };
