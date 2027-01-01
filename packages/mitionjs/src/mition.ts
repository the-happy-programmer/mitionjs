import { DEFAULT_ACCEPT, DEFAULT_LIMITS } from "./constants.js";
import { resolveLimits } from "./limits.js";
import { mergeHeaders } from "./headers.js";
import { createRoute } from "./route.js";
import { resolveCsrf, resolveSecurityHeaders } from "./security.js";
import type {
  AnyHandler,
  AnyMiddleware,
  AnySchema,
  EmptyObject,
  HandlerArgs,
  HandlerOutput,
  InferSchemaInput,
  InferSchemaOutput,
  Limits,
  MaybePromise,
  MergeCtx,
  MiddlewareArgs,
  MitionOptions,
  Route,
  RouteDefinition,
  SchemaIn,
  SchemaOut,
  Wrapper,
} from "./types.js";

export class MitionBuilder<
  TCtx extends object = EmptyObject,
  TMeta extends object = Record<string, unknown>,
  TQuery = undefined,
  TParams = undefined,
  TBody = undefined,
  TOutput = undefined,
> {
  readonly #def: RouteDefinition;

  /** @internal Use {@link mition} instead. */
  constructor(def: RouteDefinition) {
    this.#def = def;
  }

  /**
   * Returns a new builder with `change` applied. The generic return type is
   * the caller's: only the type parameters change, the runtime class doesn't.
   */
  #with<B>(change: Partial<RouteDefinition>): B {
    return new MitionBuilder({ ...this.#def, ...change }) as B;
  }

  /**
   * Adds middleware that runs before input is parsed, in the order added.
   * Return an object to add it to `ctx`, return a Response to answer early,
   * or throw a MitionError to reject the request.
   */
  use<R extends object | void>(
    middleware: (args: MiddlewareArgs<TCtx, TMeta>) => MaybePromise<R>,
  ): MitionBuilder<MergeCtx<TCtx, R>, TMeta, TQuery, TParams, TBody, TOutput> {
    // Generics are erased for storage; the route passes each middleware the ctx it was typed for.
    return this.#with({ steps: [...this.#def.steps, middleware as AnyMiddleware] });
  }

  /**
   * Adds middleware that runs around the rest of the route, in the same order
   * as `.use()`. Call `next()` once to run everything after it and get the
   * final Response (errors are already responses by then), then return it.
   * Pass `next` an object to add it to `ctx`. Set `res` headers before
   * calling `next()`: the Response it resolves to is already built.
   *
   * @example
   * api.wrap(async ({ next }) => {
   *   const lock = await acquire();
   *   try { return await next(); } finally { lock.release(); }
   * })
   */
  wrap<A extends object | void = void>(
    wrapper: Wrapper<TCtx, TMeta, A>,
  ): MitionBuilder<MergeCtx<TCtx, A>, TMeta, TQuery, TParams, TBody, TOutput> {
    // Erased like `.use()`, through unknown because `next`'s parameter type is
    // erased too. The marker object tells the route to pass `next`.
    const step = { wrap: wrapper as unknown as Wrapper<object, object, object | undefined> };
    return this.#with({ steps: [...this.#def.steps, step] });
  }

  /** Metadata for middleware to read, e.g. `{ auth: "admin" }` or a rate limit. */
  meta(meta: Partial<TMeta>): this {
    return this.#with({ meta: { ...this.#def.meta, ...meta } });
  }

  /** Headers added to this route's responses. */
  headers(headers: HeadersInit): this {
    return this.#with({ headers: mergeHeaders(new Headers(this.#def.headers), headers) });
  }

  /** Changes request limits for this route, e.g. a larger body for uploads. */
  limits(limits: Partial<Limits>): this {
    return this.#with({ limits: resolveLimits(this.#def.limits, limits) });
  }

  /** Validates the URL search params. A key sent more than once arrives as an array. */
  query<S extends AnySchema>(schema: S): MitionBuilder<TCtx, TMeta, S, TParams, TBody, TOutput> {
    return this.#with({ query: schema });
  }

  /** Validates path params from Next.js (`context.params`) or Hono (`c.req.param()`). */
  params<S extends AnySchema>(schema: S): MitionBuilder<TCtx, TMeta, TQuery, S, TBody, TOutput> {
    return this.#with({ params: schema });
  }

  /** Validates the body: JSON, url-encoded form or multipart form (files included). */
  body<S extends AnySchema>(schema: S): MitionBuilder<TCtx, TMeta, TQuery, TParams, S, TOutput> {
    return this.#with({ body: schema });
  }

  /**
   * Validates what the handler returns before it is sent. With a stripping
   * schema (such as a Zod object) fields you did not list, like password
   * hashes, never leave the server.
   */
  output<S extends AnySchema>(schema: S): MitionBuilder<TCtx, TMeta, TQuery, TParams, TBody, S> {
    return this.#with({ output: schema });
  }

  /**
   * Finishes the route. Return data to send it as JSON (status 200, or 204
   * when there is none), or return a Response to send it as it is.
   */
  handle<R extends (TOutput extends AnySchema ? InferSchemaInput<TOutput> | Response : unknown)>(
    handler: (
      args: HandlerArgs<TCtx, TMeta, SchemaOut<TQuery>, SchemaOut<TParams>, SchemaOut<TBody>>,
    ) => MaybePromise<R>,
  ): Route<{
    query: SchemaIn<TQuery>;
    params: SchemaIn<TParams>;
    body: SchemaIn<TBody>;
    output: TOutput extends AnySchema ? InferSchemaOutput<TOutput> : HandlerOutput<R>;
  }> {
    // The runtime checks guarantee what these types promise: middleware built
    // the ctx, schemas produced the input. TypeScript can't follow that, so the
    // erased handler and the overloaded Route type are asserted here, once.
    return createRoute(this.#def, handler as AnyHandler) as never;
  }
}

/**
 * Creates a base builder holding your shared config. Build from it once,
 * add middleware with `.use()`, and reuse it for every route.
 *
 * @example
 * export const api = mition({ headers: { "x-api-version": "1" } });
 * export const authed = api.use(async ({ request }) => ({ user: await auth(request) }));
 */
export function mition<TMeta extends object = Record<string, unknown>>(
  options: MitionOptions = {},
): MitionBuilder<EmptyObject, TMeta> {
  return new MitionBuilder({
    options: {
      headers: mergeHeaders(resolveSecurityHeaders(options.securityHeaders), options.headers),
      csrf: resolveCsrf(options.csrf),
      accept: options.accept ?? DEFAULT_ACCEPT,
      onError: options.onError,
    },
    steps: [],
    meta: {},
    headers: new Headers(),
    limits: resolveLimits(DEFAULT_LIMITS, options.limits),
  });
}
