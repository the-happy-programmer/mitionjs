import { ERROR_CODES } from "./constants.js";
import { MitionError } from "./errors.js";
import type { AnySchema, StandardIssue, StandardResult, ValidationIssue } from "./types.js";

function toIssue(issue: StandardIssue): ValidationIssue {
  return {
    message: issue.message,
    path: (issue.path ?? []).map((segment) => {
      const key = typeof segment === "object" ? segment.key : segment;
      return typeof key === "number" ? key : String(key);
    }),
  };
}

function run(schema: AnySchema, value: unknown): Promise<StandardResult<unknown>> | StandardResult<unknown> {
  return schema["~standard"].validate(value);
}

/** Validates request input. Failures become a 400 that lists every issue. */
export async function validateInput(schema: AnySchema, value: unknown, source: string): Promise<unknown> {
  const result = await run(schema, value);
  if (result.issues) {
    throw new MitionError(400, ERROR_CODES.validation, `Invalid ${source}`, {
      details: { source, issues: result.issues.map(toIssue) },
    });
  }
  return result.value;
}

/**
 * Validates a handler's result. Failures become a 500 that hides the issues
 * from the client (they are the server's fault) and passes them to `onError`.
 */
export async function validateOutput(schema: AnySchema, value: unknown): Promise<unknown> {
  const result = await run(schema, value);
  if (result.issues) {
    throw new MitionError(500, ERROR_CODES.invalidOutput, "Handler returned invalid output", {
      cause: result.issues.map(toIssue),
      expose: false,
    });
  }
  return result.value;
}
