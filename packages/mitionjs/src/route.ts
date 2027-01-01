import { isFrameworkError, toMitionError, type MitionError } from "./errors.js";
import { mergeHeaders } from "./headers.js";
import { parseBody, parseQuery } from "./parse.js";
import { createResponder } from "./response.js";
import { checkCsrf } from "./security.js";
import { invalidInput, validateInput, validateOutput } from "./validate.js";
import { INPUT_SOURCES } from "./constants.js";
import type {
  AnyHandler,
  HonoLikeContext,
  InputSource,
  MitionOptions,
  ResponseState,
  RouteDefinition,
  RouteInput,
  ValidationIssue,
} from "./types.js";

function isHono(input: Request | HonoLikeContext): input is HonoLikeContext {
  return !(input instanceof Request) && typeof (input as HonoLikeContext).req?.param === "function";
}

/** Path params from Hono's context or from Next.js's `context.params` (a Promise since Next 15). */
async function rawParams(input: Request | HonoLikeContext, context: unknown): Promise<unknown> {
  if (isHono(input)) return input.req.param();
  return (context as { params?: unknown } | undefined)?.params;
}

/** Adds what a middleware returned to `ctx`. Anything but an object adds nothing. */
function addToCtx(ctx: object, result: unknown): object {
  if (result === null || typeof result !== "object") return ctx;
  // Merging copies own fields only, so a class instance would lose its methods.
  const prototype: unknown = Object.getPrototypeOf(result);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError("Middleware must return a plain object");
  }
  return { ...ctx, ...result };
}

/**
 * Parses and validates every input the route has a schema for, then reports
 * all invalid ones together. Inputs without a schema stay undefined.
 */
async function readInput(
  def: RouteDefinition,
  request: Request,
  input: Request | HonoLikeContext,
  context: unknown,
): Promise<RouteInput> {
  const read = {
    query: () => parseQuery(request, def.limits),
    params: async () => (await rawParams(input, context)) ?? {},
    // Hono keeps a body its own middleware already read; hand that cache over.
    body: () => parseBody(request, def.limits, def.options.accept, isHono(input) ? input.req : undefined),
  };
  const values: RouteInput = { query: undefined, params: undefined, body: undefined };
  const invalid: InputSource[] = [];
  const issues: ValidationIssue[] = [];
  for (const source of INPUT_SOURCES) {
    const schema = def[source];
    if (!schema) continue;
    const result = await validateInput(schema, await read[source](), source);
    if (result.issues) {
      invalid.push(source);
      issues.push(...result.issues);
    } else values[source] = result.value;
  }
  if (invalid.length > 0) throw invalidInput(invalid, issues);
  return values;
}

/** Lets `onError` log and optionally replace the response. A throwing handler falls back to the default. */
async function customErrorResponse(
  onError: MitionOptions["onError"],
  error: MitionError,
  request: Request,
): Promise<Response | undefined> {
  if (!onError) return undefined;
  try {
    const result = await onError(error, request);
    return result instanceof Response ? result : undefined;
  } catch {
    // A broken error handler must not crash the route or change what the client sees.
    return undefined;
  }
}

/**
 * Creates the request handler for a finished route. Checks run in a fixed
 * order: CSRF, middleware and wrappers, body limits and input validation, the
 * handler, then output validation. Nothing reads the body before every
 * middleware has run.
 */
export function createRoute(def: RouteDefinition, handler: AnyHandler) {
  const respond = createResponder(mergeHeaders(new Headers(def.options.headers), def.headers));

  return async (input: Request | HonoLikeContext, context?: unknown): Promise<Response> => {
    const request = isHono(input) ? input.req.raw : input;
    const res: ResponseState = { status: 200, headers: new Headers() };
    // A copy per request, so a middleware changing meta can't affect later requests.
    const meta = { ...def.meta };

    /** Turns anything thrown into the response the client gets. */
    const fail = async (thrown: unknown): Promise<Response> => {
      if (thrown instanceof Response) return respond.passThrough(thrown, res);
      if (isFrameworkError(thrown)) throw thrown;
      const error = toMitionError(thrown);
      const custom = await customErrorResponse(def.options.onError, error, request);
      return custom ? respond.passThrough(custom, res, error.headers) : respond.error(error, res);
    };

    /** Runs step `index` and everything after it, ending with the handler. */
    const run = async (index: number, ctx: object): Promise<Response> => {
      const step = def.steps[index];
      if (step === undefined) {
        const routeInput = await readInput(def, request, input, context);
        const result = await handler({ request, ctx, meta, res, ...routeInput });
        if (result instanceof Response) return respond.passThrough(result, res);
        return respond.json(def.output ? await validateOutput(def.output, result) : result, res);
      }
      if (typeof step === "function") {
        const result = await step({ request, ctx, meta, res });
        if (result instanceof Response) return respond.passThrough(result, res);
        return run(index + 1, addToCtx(ctx, result));
      }
      // Downstream errors become responses here, so a wrapper always gets one back.
      let called = false;
      const next = (addition: object | undefined) => {
        // A second call would run the handler, and its side effects, twice.
        if (called) throw new TypeError("A wrapper must call next() only once");
        called = true;
        return run(index + 1, addToCtx(ctx, addition)).catch(fail);
      };
      const response: unknown = await step.wrap({ request, ctx, meta, res, next });
      if (!(response instanceof Response)) throw new TypeError("A wrapper must return a Response");
      return respond.passThrough(response, res);
    };

    try {
      if (def.options.csrf) checkCsrf(request, def.options.csrf);
      return await run(0, {});
    } catch (thrown) {
      return fail(thrown);
    }
  };
}
