import type { Feature } from "@/types/home";

export const HERO_TITLE = "Every request checked before your code runs.";

export const INSTALL_COMMAND = "npm i mitionjs";

export const CLIENT_EXAMPLE = `import { call } from "mitionjs/client";
import type { PATCH } from "@/app/api/users/[id]/route";

const user = await call<typeof PATCH>("/api/users/u_1", {
  method: "PATCH",
  body: { name: "Ada" }, // typed by the body schema
});

user.name;         // string
user.passwordHash; // type error: not in the output`;

export const FEATURES: Feature[] = [
  {
    title: "Types from schema to client",
    body: "Handlers get typed query, params and body. The client gets each route's real JSON response type.",
  },
  {
    title: "Middleware you write once",
    body: "Build a base with auth, headers and error handling, then reuse it in every route. Throw errors with your own codes, or reshape them all in one place.",
  },
  {
    title: "Abuse protection",
    body: "Rate limits, concurrency limits, idempotency keys and timeouts from mitionjs/protect. If their store can't answer, they refuse the request.",
  },
  {
    title: "Forms and files",
    body: "JSON, URL-encoded forms and multipart uploads all go through the same schema.",
  },
  {
    title: "Under 4 KB, no dependencies",
    body: "Built on the Fetch API standard, so it runs on Node, Bun, Deno and Cloudflare Workers.",
  },
  {
    title: "Your validator",
    body: "Zod, Valibot, ArkType or any library that implements Standard Schema.",
  },
];
