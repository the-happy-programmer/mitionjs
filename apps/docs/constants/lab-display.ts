import type { StageState } from "@/types/lab";

/** Read out by screen readers next to each check. */
export const STAGE_STATE_LABEL: Readonly<Record<StageState, string>> = {
  waiting: "",
  passed: "Passed",
  stopped: "Refused",
  skipped: "Not run",
};

/** Status lines for the statuses the lab can produce. */
export const STATUS_TEXT: Readonly<Record<number, string>> = {
  200: "OK",
  204: "No Content",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  413: "Content Too Large",
  415: "Unsupported Media Type",
  429: "Too Many Requests",
  500: "Internal Server Error",
};

/** Delay between checks lighting up when a request is sent. */
export const STEP_MS = 160;
