import type { MitionError } from "./errors.js";

/* ------------------------------------------------------------------------ */
/* Standard Schema v1 (https://standardschema.dev), inlined so mitionjs has  */
/* no dependencies. Zod, Valibot, ArkType and others implement it.           */
/* ------------------------------------------------------------------------ */

export interface StandardSchemaV1<Input = unknown, Output = Input> {
  readonly "~standard": StandardProps<Input, Output>;
}

export interface StandardProps<Input = unknown, Output = Input> {
  readonly version: 1;
  readonly vendor: string;
  readonly validate: (value: unknown) => StandardResult<Output> | Promise<StandardResult<Output>>;
  readonly types?: { readonly input: Input; readonly output: Output } | undefined;
}

export type StandardResult<Output> =
  { readonly value: Output; readonly issues?: undefined } | { readonly issues: ReadonlyArray<StandardIssue> };

export interface StandardIssue {
  readonly message: string;
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }> | undefined;
}

export type InferSchemaInput<S extends StandardSchemaV1> = NonNullable<S["~standard"]["types"]>["input"];
export type InferSchemaOutput<S extends StandardSchemaV1> = NonNullable<S["~standard"]["types"]>["output"];

/* ------------------------------------------------------------------------ */
/* Type helpers                                                              */
/* ------------------------------------------------------------------------ */

export type MaybePromise<T> = T | Promise<T>;
export type Simplify<T> = { [K in keyof T]: T[K] } & {};
export type AnySchema = StandardSchemaV1;
export type EmptyObject = Record<never, never>;
export type OrUndefined<T> = [T] extends [never] ? undefined : T;
/**
 * What a handler without an output schema sends: the data it returns, plus
 * `undefined` (a 204) when it can return nothing. Responses aren't typed.
 */
export type HandlerOutput<R> = OrUndefined<
  Exclude<R, Response | void> | ([Extract<R, void | undefined>] extends [never] ? never : undefined)
>;
export type SchemaOut<S> = S extends AnySchema ? InferSchemaOutput<S> : undefined;
export type SchemaIn<S> = S extends AnySchema ? InferSchemaInput<S> : undefined;

/** What a middleware return value adds to `ctx`: objects only, not Responses or nothing. */
type ContextAddition<R> = Exclude<R, Response | void | undefined>;

/**
 * An addition that only happens on some requests: keys `ctx` already has may
 * keep their old value, and new keys may be missing.
 */
type MaybeAddition<TCtx, A> = {
  [K in keyof A & keyof TCtx]: A[K] | TCtx[K];
} & { [K in Exclude<keyof A, keyof TCtx>]?: A[K] };

/** Adds one object a middleware may return to `ctx`, distributing over unions of objects. */
type Merge<TCtx, A, Always extends boolean> = A extends unknown
  ? Simplify<Omit<TCtx, keyof A> & (Always extends true ? A : MaybeAddition<TCtx, A>)>
  : never;

/**
 * The `ctx` after a middleware returning `R`. When `R` can be nothing
 * (`void` or `undefined`), what it adds is optional, because the request goes
 * on without it.
 */
export type MergeCtx<TCtx, R> = [ContextAddition<R>] extends [never]
  ? TCtx
  : Merge<TCtx, ContextAddition<R>, [Extract<R, void | undefined>] extends [never] ? true : false>;

/* ------------------------------------------------------------------------ */
/* Errors                                                                    */
/* ------------------------------------------------------------------------ */

/** The parts of a request that schemas validate. */
export type InputSource = "query" | "params" | "body";

export interface ValidationIssue {
  /** Which input the issue is in. Absent on output issues. */
  source?: InputSource;
  path: (string | number)[];
  message: string;
}

export interface MitionErrorOptions {
  /** Extra data sent to the client in `error.details`. Only sent when the error is exposed. */
  details?: unknown;
  /** The underlying error. It is never sent to the client. */
  cause?: unknown;
  /** Headers to add to the error response, e.g. `WWW-Authenticate` or `Retry-After`. */
  headers?: HeadersInit;
  /**
   * Whether `message` and `details` reach the client.
   * Defaults to `true` for 4xx and `false` for 5xx, so server errors never leak.
   */
  expose?: boolean;
}

/** The JSON body of every error response. */
export interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

/* ------------------------------------------------------------------------ */
/* Parsing and security                                                      */
/* ------------------------------------------------------------------------ */

/** Where a body that was already read can be fetched again: Hono's request, which caches it. */
export interface BodyCache {
  arrayBuffer?: () => Promise<ArrayBuffer>;
}

/** What `readBytes` reads: a Request, or a Response being saved for replay. */
export type BodySource = Pick<Request, "headers" | "bodyUsed" | "body">;

export type BodyKind = "json" | "form" | "multipart";

export interface Limits {
  /** Max request body size in bytes. Default 1 MiB. */
  bodySize: number;
  /** Max nesting depth of JSON bodies. Default 32. */
  depth: number;
  /** Max number of object keys / form fields / query params in one request. Default 1000. */
  keys: number;
}

export interface CsrfOptions {
  /** Origins allowed to send unsafe requests besides the API's own, e.g. "https://app.example.com". */
  origins?: string[];
}

/** `true` sends the defaults, `false` sends none, an object changes them (`false` removes one). */
export type SecurityHeaderOptions = boolean | Record<string, string | false>;

/* ------------------------------------------------------------------------ */
/* Builder and routes                                                        */
/* ------------------------------------------------------------------------ */

export interface MitionOptions {
  /** Headers added to every response, e.g. `{ "x-api-version": "1" }`. */
  headers?: HeadersInit;
  /** Security headers sent on every response. Default `true`. */
  securityHeaders?: SecurityHeaderOptions;
  /** Reject cross-site state-changing requests. Default `true`. */
  csrf?: boolean | CsrfOptions;
  /** Request size limits. */
  limits?: Partial<Limits>;
  /** Body content types accepted by `.body()`. Default all of json, form and multipart. */
  accept?: BodyKind[];
  /**
   * Called for every error. Log here, and return a Response to replace the
   * default error body. Unknown errors arrive as a 500 MitionError whose
   * `cause` holds the original.
   */
  onError?: (error: MitionError, request: Request) => MaybePromise<Response | void>;
}

/** The response being built. Set the status or headers (cookies, caching) from middleware or handlers. */
export interface ResponseState {
  status: number;
  headers: Headers;
}

export interface MiddlewareArgs<TCtx, TMeta> {
  request: Request;
  ctx: TCtx;
  meta: Partial<TMeta>;
  res: ResponseState;
}

export interface HandlerArgs<TCtx, TMeta, TQuery, TParams, TBody> extends MiddlewareArgs<TCtx, TMeta> {
  query: TQuery;
  params: TParams;
  body: TBody;
}

/** The part of a Hono `Context` that mitionjs uses, so Hono is not a dependency. */
export interface HonoLikeContext {
  req: { raw: Request; param: () => unknown; arrayBuffer?: () => Promise<ArrayBuffer> };
}

export interface RouteTypes {
  query: unknown;
  params: unknown;
  body: unknown;
  output: unknown;
}

/**
 * A finished route. Export it as a Next.js route handler or pass it to Hono:
 * it takes a `Request` (with Next's `{ params }`) or a Hono `Context`.
 */
export interface Route<T extends RouteTypes = RouteTypes> {
  /** Hono: `app.get("/users/:id", route)`. */
  (c: HonoLikeContext, next?: unknown): Promise<Response>;
  /**
   * Next.js route handler: `export const GET = ...`. Next.js type-checks the
   * last signature and requires a plain `Request` first argument.
   */
  (request: Request, context?: unknown): Promise<Response>;
  /** Type-only marker read by `mitionjs/client`. It does not exist at runtime. */
  readonly "~mition"?: T;
}

export interface WrapArgs<TCtx, TMeta, TAddition = void> extends MiddlewareArgs<TCtx, TMeta> {
  /**
   * Runs the rest of the route (later middleware, input validation, the
   * handler) and resolves to its final Response, error responses included.
   * Call it once. `addition` is added to `ctx` for everything downstream.
   */
  next: (addition: TAddition) => Promise<Response>;
}

/**
 * Middleware that runs around the rest of the route, for work that must
 * happen after the handler too: releasing a lock, timing, a context scope.
 */
export type Wrapper<TCtx = object, TMeta = object, TAddition = void> = (
  args: WrapArgs<TCtx, TMeta, TAddition>,
) => MaybePromise<Response>;

/** A middleware with its generics erased, as stored inside a builder. */
export type AnyMiddleware = (args: MiddlewareArgs<object, object>) => MaybePromise<unknown>;

/** A step of a route before input is read: middleware, or a wrapper marked as one. */
export type RouteStep = AnyMiddleware | { wrap: Wrapper<object, object, object | undefined> };

/** A handler with its generics erased, as run by a route. */
export type AnyHandler = (
  args: HandlerArgs<object, object, unknown, unknown, unknown>,
) => MaybePromise<unknown>;

/** Options shared by every route built from one `mition()` call, resolved once. */
export interface ResolvedOptions {
  headers: Headers;
  csrf: CsrfOptions | undefined;
  accept: readonly BodyKind[];
  onError: MitionOptions["onError"];
}

/** Everything a builder has collected so far. */
export interface RouteDefinition {
  options: ResolvedOptions;
  steps: readonly RouteStep[];
  meta: Record<string, unknown>;
  headers: Headers;
  limits: Limits;
  query?: AnySchema;
  params?: AnySchema;
  body?: AnySchema;
  output?: AnySchema;
}

/** The validated input a handler receives. */
export interface RouteInput {
  query: unknown;
  params: unknown;
  body: unknown;
}

/* ------------------------------------------------------------------------ */
/* Client                                                                    */
/* ------------------------------------------------------------------------ */

export type RouteTypesOf<R> = R extends { readonly "~mition"?: infer T } ? NonNullable<T> : never;

/** What JSON.stringify turns a value into: Dates become strings, functions vanish. */
export type Jsonify<T> = T extends { toJSON(): infer J }
  ? Jsonify<J>
  : T extends string | number | boolean | null
    ? T
    : T extends undefined | symbol | bigint | ((...args: never[]) => unknown)
      ? never
      : T extends readonly (infer U)[]
        ? Jsonify<U>[]
        : T extends object
          ? {
              [K in keyof T as T[K] extends symbol | ((...args: never[]) => unknown) ? never : K]: Jsonify<
                T[K]
              >;
            }
          : T;

/** The input a route accepts: `{ query, params, body }` as the client sends them. */
export type InferInput<R extends Route> =
  RouteTypesOf<R> extends RouteTypes ? Pick<RouteTypesOf<R>, "query" | "params" | "body"> : never;

/** A response body as the client receives it: JSON, or `undefined` for a 204. */
type ResponseData<T> = T extends undefined ? undefined : Jsonify<T>;

/** The JSON a route responds with, as the client receives it. */
export type InferOutput<R extends Route> = ResponseData<RouteTypesOf<R>["output"]>;

export type HttpMethod = "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE" | "OPTIONS";

/** An option that is required unless its type allows `undefined`. */
type Field<K extends string, V> = undefined extends V ? { [P in K]?: V } : { [P in K]: V };

/** A value a URL search param can carry. */
type QueryValue = string | number | boolean | bigint | Date;

/**
 * A route's query as the client may send it. Fields a coercing schema types
 * as `unknown` (such as `z.coerce.number()`) accept only values a URL can carry.
 */
type QueryOption<Q> = Q extends object
  ? { [K in keyof Q]: unknown extends Q[K] ? QueryValue | readonly QueryValue[] : Q[K] }
  : Q;

/** A route's body as the client may send it: typed data, or a form built by hand. */
type BodyOption<B> = [B] extends [undefined] ? B : B | FormData | URLSearchParams;

export type CallOptions<R extends Route> = Field<"query", QueryOption<RouteTypesOf<R>["query"]>> &
  Field<"body", BodyOption<RouteTypesOf<R>["body"]>> & {
    /**
     * The HTTP method. Required: a route doesn't know which method it is
     * exported as, so it can't be inferred or safely guessed.
     */
    method: HttpMethod;
    headers?: HeadersInit;
    signal?: AbortSignal;
    /**
     * Other fetch options, such as `credentials` or Next.js `next: { revalidate }`.
     * The method, headers, body and signal have their own options.
     */
    init?: Omit<RequestInit, "method" | "headers" | "body" | "signal">;
    /** A custom fetch, for tests or server-side calls. */
    fetch?: typeof fetch;
  };
