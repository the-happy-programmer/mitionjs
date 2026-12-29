import { toMitionError, type MitionError } from "./errors.js";
import { mergeHeaders } from "./headers.js";
import { parseBody, parseQuery } from "./parse.js";
import { createResponder } from "./response.js";
import { checkCsrf } from "./security.js";
import { validateInput, validateOutput } from "./validate.js";
import type {
  AnyHandler,
  HonoLikeContext,
  MitionOptions,
  ResponseState,
  RouteDefinition,
  RouteInput,
} from "./types.js";

function isHono(input: Request | HonoLikeContext): input is HonoLikeContext {
  return !(input instanceof Request) && typeof (input as HonoLikeContext).req?.param === "function";
}

/** Path params from Hono's context or from Next.js's `context.params` (a Promise since Next 15). */
async function rawParams(input: Request | HonoLikeContext, context: unknown): Promise<unknown> {
  if (isHono(input)) return input.req.param();
  return (context as { params?: unknown } | undefined)?.params;
}

/** Runs middleware in order. Returns the built ctx, or a Response if one answered early. */
async function runMiddleware(
  def: RouteDefinition,
  request: Request,
  res: ResponseState,
): Promise<object | Response> {
  let ctx: object = {};
  for (const middleware of def.middlewares) {
    const result = await middleware({ request, ctx, meta: def.meta, res });
    if (result instanceof Response) return result;
    if (result !== null && typeof result === "object") ctx = { ...ctx, ...result };
  }
  return ctx;
}

/** Parses and validates every input the route has a schema for. Inputs without one stay undefined. */
async function readInput(
  def: RouteDefinition,
  request: Request,
  input: Request | HonoLikeContext,
  context: unknown,
): Promise<RouteInput> {
  const query = def.query
    ? await validateInput(def.query, parseQuery(request, def.limits), "query")
    : undefined;
  const params = def.params
    ? await validateInput(def.params, (await rawParams(input, context)) ?? {}, "params")
    : undefined;
  const body = def.body
    ? await validateInput(def.body, await parseBody(request, def.limits, def.options.accept), "body")
    : undefined;
  return { query, params, body };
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
 * order: CSRF, middleware, body limits and input validation, the handler,
 * then output validation. Nothing reads the body before middleware has run.
 */
export function createRoute(def: RouteDefinition, handler: AnyHandler) {
  const respond = createResponder(mergeHeaders(new Headers(def.options.headers), def.headers));

  return async (input: Request | HonoLikeContext, context?: unknown): Promise<Response> => {
    const request = isHono(input) ? input.req.raw : input;
    const res: ResponseState = { status: 200, headers: new Headers() };

    try {
      if (def.options.csrf) checkCsrf(request, def.options.csrf);

      const ctx = await runMiddleware(def, request, res);
      if (ctx instanceof Response) return respond.passThrough(ctx, res);

      const routeInput = await readInput(def, request, input, context);
      const result = await handler({ request, ctx, meta: def.meta, res, ...routeInput });
      if (result instanceof Response) return respond.passThrough(result, res);

      return respond.json(def.output ? await validateOutput(def.output, result) : result, res);
    } catch (thrown) {
      const error = toMitionError(thrown);
      const custom = await customErrorResponse(def.options.onError, error, request);
      return custom ? respond.passThrough(custom, res) : respond.error(error, res);
    }
  };
}
