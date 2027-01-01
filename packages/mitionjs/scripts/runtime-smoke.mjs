// Runs the built package through its main paths on whatever runtime executes
// this file: Node, Bun or Deno. It needs only the Fetch API, no test runner and
// no dependencies, so CI can run it on runtimes the full test suite doesn't
// support. Build first (`pnpm build`), then e.g. `deno run scripts/runtime-smoke.mjs`.
import { mition, MitionError } from "../dist/index.js";
import { call } from "../dist/client.js";
import { bearer, idempotency, rateLimit, requestId } from "../dist/protect/index.js";

const BASE = "https://api.test";
let failures = 0;

function check(name, ok) {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
}

/** A minimal Standard Schema, so the check doesn't depend on a validator library. */
const schema = (isValid) => ({
  "~standard": {
    version: 1,
    vendor: "smoke",
    validate: (value) => (isValid(value) ? { value } : { issues: [{ message: "Invalid", path: [] }] }),
  },
});
const isRecord = (value) => typeof value === "object" && value !== null;

const POST = mition()
  .body(schema((body) => isRecord(body) && typeof body.name === "string"))
  .handle(({ body }) => ({ hello: body.name }));
const UPLOAD = mition()
  .body(schema((body) => isRecord(body) && body.file instanceof File))
  .handle(({ body }) => ({ size: body.file.size }));
const FAILING = mition().handle(() => {
  throw new Error("secret");
});
const NOT_FOUND = mition().handle(() => {
  throw new MitionError(404);
});

const post = (route, init) => route(new Request(`${BASE}/`, { method: "POST", ...init }));
const json = { "content-type": "application/json" };

let res = await post(POST, { headers: json, body: JSON.stringify({ name: "Ada" }) });
check("validates a JSON body", res.status === 200 && (await res.json()).hello === "Ada");
check("sends security headers", res.headers.get("x-content-type-options") === "nosniff");

res = await post(POST, { headers: json, body: JSON.stringify({ name: 1 }) });
check("rejects invalid input with a 400", res.status === 400);

res = await post(POST, { headers: { ...json, origin: "https://evil.test" }, body: "{}" });
check("rejects cross-site posts", res.status === 403);

const stream = new ReadableStream({
  start(controller) {
    controller.enqueue(new TextEncoder().encode(`{"name":"${"x".repeat(2 * 1024 * 1024)}"}`));
    controller.close();
  },
});
res = await post(POST, { headers: json, body: stream, duplex: "half" });
check("stops a streamed body at the size limit", res.status === 413);

const form = new FormData();
form.set("file", new File(["hello"], "a.txt"));
res = await post(UPLOAD, { body: form });
check("parses multipart files", res.status === 200 && (await res.json()).size === 5);

res = await FAILING(new Request(`${BASE}/`));
const text = await res.text();
check("hides unknown errors", res.status === 500 && !text.includes("secret"));

res = await NOT_FOUND(new Request(`${BASE}/`));
check("sends MitionError statuses", res.status === 404);

const fetchPost = (input, init) => POST(new Request(new URL(String(input), BASE), init));
const data = await call("/", { method: "POST", body: { name: "Lin" }, fetch: fetchPost });
check("calls a route with the client", data.hello === "Lin");

const PROTECTED = mition()
  .use(requestId())
  .use(bearer((token) => (token === "t0k3n" ? { user: "ada" } : null)))
  .use(rateLimit({ key: ({ ctx }) => ctx.user, limit: 2, windowMs: 60_000 }))
  .wrap(idempotency({ scope: ({ ctx }) => ctx.user }))
  .handle(({ ctx }) => ({ user: ctx.user }));
const protectedPost = () =>
  PROTECTED(
    new Request(`${BASE}/`, {
      method: "POST",
      headers: { authorization: "Bearer t0k3n", "idempotency-key": "k1" },
    }),
  );
res = await protectedPost();
check("protect: authenticates and sends a request ID", res.status === 200 && res.headers.has("x-request-id"));
res = await protectedPost();
check("protect: replays an idempotent retry", res.headers.get("idempotent-replayed") === "true");
res = await protectedPost();
check("protect: rate limits", res.status === 429);

if (failures > 0) {
  console.log(`${failures} check(s) failed`);
  // `process` isn't a global in Deno, so fail through an uncaught error instead.
  throw new Error("Runtime smoke test failed");
}
