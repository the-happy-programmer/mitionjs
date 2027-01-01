export type StageId = "origin" | "middleware" | "limits" | "input" | "handler" | "output";

export interface Stage {
  id: StageId;
  name: string;
  detail: string;
}

/** How far a request got through one check, as shown in the lab. */
export type StageState = "waiting" | "passed" | "stopped" | "skipped";

/** What a check did to a request that passed it, keyed by check. */
export type StageNotes = Partial<Record<StageId, string>>;

/** A request the lab sends to the example route. */
export interface Scenario {
  id: string;
  label: string;
  summary: string;
  headers: Record<string, string>;
  body: string;
  /** Shown instead of `body` when the real body is too big to display. */
  bodyPreview?: string;
  /** The user whose profile the request changes. Default the signed-in user. */
  userId?: string;
  /** Send the request again until it is refused, and show that response. */
  untilRefused?: boolean;
  notes?: StageNotes;
}

/** One request and the response mitionjs produced for it, ready to render. */
export interface LabResult {
  id: string;
  label: string;
  summary: string;
  request: { method: string; path: string; headers: [string, string][]; body: string };
  response: { status: number; headers: [string, string][]; body: string; errorCode?: string };
  /** Where the request was refused, or null when it reached the client. */
  stoppedAt: StageId | null;
  notes: StageNotes;
}

/** A lab result with its request and response bodies already highlighted on the server. */
export interface LabItem extends LabResult {
  requestHtml: string;
  responseHtml: string;
}

export interface RequestLabProps {
  items: LabItem[];
  stages: Stage[];
}

export interface HeaderListProps {
  headers: [string, string][];
}

export interface StageMarkerProps {
  state: StageState;
}

export interface DemoUser {
  id: string;
  name: string;
  bio?: string;
  passwordHash: string;
}
