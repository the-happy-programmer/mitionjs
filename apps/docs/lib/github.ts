import "server-only";
import {
  GITHUB_REPO_API_URL,
  GITHUB_REPO_SCHEMA,
  GITHUB_TIMEOUT_MS,
  GITHUB_USER_AGENT,
} from "@/constants/github";

/**
 * The repository's star count from GitHub, as of the build. Null when GitHub
 * can't be reached or answers with anything unexpected: the header then leaves
 * the number out rather than show a wrong one.
 */
export async function githubStars(): Promise<number | null> {
  try {
    // No cache option: pages are prerendered, so this runs once per build and the count is as fresh as the last deploy.
    const response = await fetch(GITHUB_REPO_API_URL, {
      headers: { accept: "application/vnd.github+json", "user-agent": GITHUB_USER_AGENT },
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const parsed = GITHUB_REPO_SCHEMA.safeParse(await response.json());
    return parsed.success ? parsed.data.stargazers_count : null;
  } catch {
    // Offline builds, timeouts and malformed JSON land here. The count is decoration, so the page renders without it.
    return null;
  }
}
