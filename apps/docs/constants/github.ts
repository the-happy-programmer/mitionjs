import "server-only";
import { z } from "zod";
import { GITHUB_REPO } from "@/constants/site";

export const GITHUB_REPO_API_URL = `https://api.github.com/repos/${GITHUB_REPO}`;

/** GitHub's API refuses requests without a User-Agent. A generic name, nothing that identifies a person. */
export const GITHUB_USER_AGENT = "mitionjs-docs";

/** A slow GitHub must not hold up the build. */
export const GITHUB_TIMEOUT_MS = 5_000;

/** The only field the site reads from GitHub's repository response. Everything else is dropped. */
export const GITHUB_REPO_SCHEMA = z.object({ stargazers_count: z.number().int().nonnegative() });

/** "0", "980", "1.2K": short enough for the header. */
export const STAR_COUNT_FORMAT = new Intl.NumberFormat("en", { notation: "compact" });
