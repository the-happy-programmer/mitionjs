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
});
