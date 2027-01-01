import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  ERROR_STAGES,
  LAB_BASE_URL,
  LAB_DB_IMPORT,
  LAB_MAX_SENDS,
  LAB_METHOD,
  LAB_ROUTE_FILE,
  LAB_USER_ID,
  LAB_USERS_PATH,
  SCENARIOS,
  SHOWN_RESPONSE_HEADERS,
} from "@/constants/lab";
import type { LabResult, Scenario, StageId, StageNotes } from "@/types/lab";
import { db, resetLab } from "./db";
import { PATCH } from "./route";

/**
 * Pretty-prints JSON bodies for display. A body with a __proto__ key is shown
 * as sent, because parsing and re-printing it would hide the attack.
 */
function displayBody(text: string): string {
  if (text.includes("__proto__")) return text;
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

function errorCodeOf(body: unknown): string | undefined {
  return (body as { error?: { code?: string } } | undefined)?.error?.code;
}

function stageFor(status: number, errorCode: string | undefined): StageId | null {
  if (status < 400) return null;
  return (errorCode && ERROR_STAGES[errorCode]) || "handler";
}

/** Names the stored fields the output schema kept out of the response. */
async function outputNote(body: unknown): Promise<string | undefined> {
  const stored = await db.users.find(LAB_USER_ID);
  if (!stored || body === null || typeof body !== "object") return undefined;
  const removed = Object.keys(stored).filter((key) => !(key in body));
  return removed.length ? `Removed ${removed.join(", ")}.` : undefined;
}

function pickHeaders(headers: Headers): [string, string][] {
  return SHOWN_RESPONSE_HEADERS.flatMap((name) => {
    const value = headers.get(name);
    return value === null ? [] : [[name, value] as [string, string]];
  });
}

function send(scenario: Scenario, userId: string, path: string): Promise<Response> {
  const request = new Request(LAB_BASE_URL + path, {
    method: LAB_METHOD,
    headers: scenario.headers,
    body: scenario.body,
  });
  return PATCH(request, { params: Promise.resolve({ id: userId }) });
}

/** Sends a scenario once, or again and again until it is refused when it asks for that. */
async function sendScenario(scenario: Scenario, userId: string, path: string): Promise<Response> {
  let response = await send(scenario, userId, path);
  for (let sent = 1; scenario.untilRefused && response.ok && sent < LAB_MAX_SENDS; sent++) {
    response = await send(scenario, userId, path);
  }
  return response;
}

async function run(scenario: Scenario): Promise<LabResult> {
  const userId = scenario.userId ?? LAB_USER_ID;
  const path = `${LAB_USERS_PATH}/${userId}`;
  const response = await sendScenario(scenario, userId, path);
  const text = await response.text();
  const body: unknown = text ? JSON.parse(text) : undefined;
  const errorCode = errorCodeOf(body);
  const stoppedAt = stageFor(response.status, errorCode);

  const notes: StageNotes = { ...scenario.notes };
  if (stoppedAt === null) notes.output = await outputNote(body);

  return {
    id: scenario.id,
    label: scenario.label,
    summary: scenario.summary,
    request: {
      method: LAB_METHOD,
      path,
      headers: Object.entries(scenario.headers),
      body: scenario.bodyPreview ?? displayBody(scenario.body),
    },
    response: {
      status: response.status,
      headers: pickHeaders(response.headers),
      body: body === undefined ? "" : JSON.stringify(body, null, 2),
      errorCode,
    },
    stoppedAt,
    notes,
  };
}

/**
 * Sends every scenario to the example route, one at a time and in order, so
 * each reads its own stored record and the rate limit counts them in turn.
 */
export async function runLab(): Promise<LabResult[]> {
  resetLab();
  const results: LabResult[] = [];
  for (const scenario of SCENARIOS) results.push(await run(scenario));
  return results;
}

/** The example route's source, as a reader would write it in their own app. */
export async function labRouteSource(): Promise<string> {
  // Only the static prerender reads this file, so the server bundle doesn't need the project traced into it.
  const source = await readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), LAB_ROUTE_FILE), "utf8");
  return source.replace(LAB_DB_IMPORT.actual, LAB_DB_IMPORT.shown);
}
