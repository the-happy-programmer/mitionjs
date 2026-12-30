import "server-only";
import { z } from "zod";

/**
 * The environment variables the site reads at build time. Every one is optional,
 * but a value that is set must be valid, or the build fails.
 */
export const SITE_ENV_SCHEMA = z.object({
  /** The public origin, e.g. https://mitionjs.dev. Wins over everything else. */
  SITE_URL: z.url({ protocol: /^https?$/ }).optional(),
  /** Set by Vercel. Only production builds may be indexed by search engines. */
  VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
  /** Set by Vercel: the production domain, without a protocol. */
  VERCEL_PROJECT_PRODUCTION_URL: z
    .string()
    .regex(/^[a-z0-9.-]+$/i)
    .optional(),
  /**
   * The token from Google Search Console's "HTML tag" method (the meta tag's `content`).
   * A site without its own domain can't verify through DNS, so it uses this instead.
   */
  GOOGLE_SITE_VERIFICATION: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,100}$/)
    .optional(),
});
