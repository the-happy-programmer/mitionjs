import { ERROR_CODES } from "./constants.js";
import { MitionError } from "./errors.js";
import type { AnySchema, InputSource, StandardIssue, StandardResult, ValidationIssue } from "./types.js";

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

/**
 * Validates one request input. Issues are tagged with their source and
 * returned, not thrown, so every invalid input can be reported at once.
 */
export async function validateInput(
  schema: AnySchema,
  value: unknown,
  source: InputSource,
): Promise<{ value: unknown; issues?: undefined } | { issues: ValidationIssue[] }> {
  const result = await run(schema, value);
  return result.issues ? { issues: result.issues.map((issue) => ({ source, ...toIssue(issue) })) } : result;
}

/** The 400 for invalid input. `details.source` is the first invalid input; each issue names its own. */
export function invalidInput(sources: InputSource[], issues: ValidationIssue[]): MitionError {
  return new MitionError(400, ERROR_CODES.validation, `Invalid ${sources.join(" and ")}`, {
    details: { source: sources[0], issues },
  });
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
