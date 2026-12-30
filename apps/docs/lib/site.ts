import "server-only";
import { z } from "zod";
import { SITE_ENV_SCHEMA } from "@/constants/env";
import { LOCAL_SITE_URL } from "@/constants/site";

function readSiteEnv() {
  const result = SITE_ENV_SCHEMA.safeParse(process.env);
  if (!result.success) throw new Error(`Invalid site environment:\n${z.prettifyError(result.error)}`);
  return result.data;
}

/** The site's public origin: SITE_URL, else the Vercel production domain, else localhost for local builds. */
export function siteUrl(): URL {
  const env = readSiteEnv();
  if (env.SITE_URL) return new URL(new URL(env.SITE_URL).origin);
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return new URL(`https://${env.VERCEL_PROJECT_PRODUCTION_URL}`);
  return new URL(LOCAL_SITE_URL);
}

/** The Google Search Console verification token, if one is set. */
export function googleSiteVerification(): string | undefined {
  return readSiteEnv().GOOGLE_SITE_VERIFICATION;
}

/** Whether search engines may index this build. Vercel previews and dev builds stay out of results. */
export function allowsIndexing(): boolean {
  const { VERCEL_ENV } = readSiteEnv();
  return VERCEL_ENV === undefined || VERCEL_ENV === "production";
}
