// Server only: SCENARIOS holds a 2 MB request body.
import "server-only";
import type { Scenario, Stage, StageId } from "@/types/lab";

export const LAB_BASE_URL = "https://api.example.com";
export const LAB_USER_ID = "u_1";
export const LAB_OTHER_USER_ID = "u_2";
export const LAB_USERS_PATH = "/api/users";
export const LAB_METHOD = "PATCH";
/** Most times a scenario with `untilRefused` is sent, so a route that never refuses can't loop the build. */
export const LAB_MAX_SENDS = 100;

/** The example route's file, read and shown on the home page, and the import path readers should see. */
export const LAB_ROUTE_FILE = "lib/lab/route.ts";
export const LAB_DB_IMPORT = { actual: 'from "./db"', shown: 'from "@/lib/db"' };

export const DEMO_TOKEN = "demo-token";
export const DEMO_SESSIONS: ReadonlyMap<string, { id: string }> = new Map([
  [DEMO_TOKEN, { id: LAB_USER_ID }],
]);
export const DEMO_PASSWORD_HASH = "$argon2id$v=19$m=65536,t=3,p=4$c2FsdHNhbHQ$aGFzaGhhc2g";

export const STAGES: Stage[] = [
  { id: "origin", name: "Origin check", detail: "Refuses cross-site POST, PUT, PATCH and DELETE." },
  { id: "middleware", name: "Your middleware", detail: "Auth and rate limits run before the body is read." },
  { id: "limits", name: "Body limits", detail: "Caps size, depth and keys. Drops prototype keys." },
  { id: "input", name: "Input schema", detail: "Validates params and body." },
  { id: "handler", name: "Handler", detail: "Your code, with typed input." },
  { id: "output", name: "Output schema", detail: "Removes fields the schema doesn't list." },
];

/** Which check produced each mitionjs error code. Codes not listed come from the handler. */
export const ERROR_STAGES: Readonly<Record<string, StageId>> = {
  CSRF_REJECTED: "origin",
  UNAUTHORIZED: "middleware",
  TOO_MANY_REQUESTS: "middleware",
  PAYLOAD_TOO_LARGE: "limits",
  PAYLOAD_TOO_COMPLEX: "limits",
  INVALID_JSON: "limits",
  UNSUPPORTED_MEDIA_TYPE: "limits",
  VALIDATION_ERROR: "input",
  OUTPUT_VALIDATION_FAILED: "output",
};

/** Response headers worth showing; the rest are noise for a reader. */
export const SHOWN_RESPONSE_HEADERS = [
  "content-type",
  "x-api-version",
  "www-authenticate",
  "retry-after",
  "ratelimit-policy",
  "ratelimit",
  "x-content-type-options",
  "cache-control",
  "content-security-policy",
];

const JSON_TYPE = { "content-type": "application/json" };
const SAME_ORIGIN = { origin: LAB_BASE_URL };
const SIGNED_IN = { authorization: `Bearer ${DEMO_TOKEN}` };

export const SCENARIOS: Scenario[] = [
  {
    id: "csrf",
    label: "Cross-site form",
    summary: "Another site submits a hidden form while the user is signed in.",
    headers: {
      origin: "https://evil.example",
      ...SIGNED_IN,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "name=Hacked",
  },
  {
    id: "valid",
    label: "Valid update",
    summary: "A signed-in user renames themselves from the app.",
    headers: { ...SAME_ORIGIN, ...SIGNED_IN, ...JSON_TYPE },
    body: JSON.stringify({ name: "  Ada Lovelace  ", bio: "Wrote the first program." }),
    notes: { input: "Trimmed the spaces around the name." },
  },
  {
    id: "no-auth",
    label: "No token",
    summary: "A request without credentials.",
    headers: { ...SAME_ORIGIN, ...JSON_TYPE },
    body: JSON.stringify({ name: "Mallory" }),
  },
  {
    id: "too-large",
    label: "2 MB body",
    summary: "A body far past the 1 MiB default limit.",
    headers: { ...SAME_ORIGIN, ...SIGNED_IN, ...JSON_TYPE },
    body: JSON.stringify({ name: "x".repeat(2 * 1024 * 1024) }),
    bodyPreview: '{"name":"xxxxxxxx… (2 MB)"}',
  },
  {
    id: "pollution",
    label: "__proto__ payload",
    summary: "A body that tries to make every object an admin.",
    headers: { ...SAME_ORIGIN, ...SIGNED_IN, ...JSON_TYPE },
    body: '{"name":"Eve","__proto__":{"isAdmin":true}}',
    notes: { limits: "Dropped the __proto__ key." },
  },
  {
    id: "invalid",
    label: "Invalid input",
    summary: "An empty name, which the schema doesn't allow.",
    headers: { ...SAME_ORIGIN, ...SIGNED_IN, ...JSON_TYPE },
    body: JSON.stringify({ name: "   " }),
  },
  {
    id: "other-user",
    label: "Someone else",
    summary: "A signed-in user tries to rename another user.",
    userId: LAB_OTHER_USER_ID,
    headers: { ...SAME_ORIGIN, ...SIGNED_IN, ...JSON_TYPE },
    body: JSON.stringify({ name: "Mallory" }),
  },
  // Last: it uses up the user's rate limit, so any signed-in request after it would get a 429 too.
  {
    id: "rate-limit",
    label: "Too many requests",
    summary: "A script resends the same update until the rate limit refuses it.",
    headers: { ...SAME_ORIGIN, ...SIGNED_IN, ...JSON_TYPE },
    body: JSON.stringify({ name: "Ada" }),
    untilRefused: true,
  },
];
