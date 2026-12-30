"use client";

import { Check, Minus, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@repo/ui/lib/utils";
import { STAGE_STATE_LABEL, STATUS_TEXT, STEP_MS } from "@/constants/lab-display";
import type {
  HeaderListProps,
  LabItem,
  RequestLabProps,
  Stage,
  StageMarkerProps,
  StageState,
} from "@/types/lab";

const panel = "grid content-start gap-4 p-5 sm:p-6";
const panelTitle = "text-sm font-medium";
const codeBox =
  "overflow-x-auto border bg-muted/40 px-3.5 py-3 font-mono text-[0.8125rem] leading-6 [&_pre]:whitespace-pre-wrap [&_pre]:break-all";

function HeaderList({ headers }: HeaderListProps) {
  return (
    <dl className="grid gap-0.5 font-mono text-xs leading-5">
      {headers.map(([name, value]) => (
        <div key={name} className="grid grid-cols-[auto_1fr] gap-2">
          <dt className="text-muted-foreground">{name}:</dt>
          <dd className="break-all">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function StageMarker({ state }: StageMarkerProps) {
  const base = "relative z-10 grid size-5 place-items-center border bg-background [&_svg]:size-3";
  if (state === "passed")
    return (
      <span className={cn(base, "border-success bg-success text-background")}>
        <Check />
      </span>
    );
  if (state === "stopped")
    return (
      <span className={cn(base, "border-destructive bg-destructive text-background")}>
        <X />
      </span>
    );
  if (state === "skipped")
    return (
      <span className={cn(base, "text-muted-foreground")}>
        <Minus />
      </span>
    );
  return <span className={base} />;
}

function stopIndexOf(item: LabItem, stages: Stage[]): number {
  return item.stoppedAt ? stages.findIndex((stage) => stage.id === item.stoppedAt) : stages.length - 1;
}

function stageState(index: number, checked: number, stopIndex: number, accepted: boolean): StageState {
  const reached = index < checked && index <= stopIndex;
  if (!reached) return checked > stopIndex ? "skipped" : "waiting";
  return index === stopIndex && !accepted ? "stopped" : "passed";
}

function stageDetail(state: StageState, stage: Stage, item: LabItem): ReactNode {
  if (state === "stopped") {
    return (
      <>
        Refused with <code className="font-mono text-destructive">{item.response.status}</code>
      </>
    );
  }
  if (state === "skipped") return "Never reached";
  return (state === "passed" && item.notes[stage.id]) || stage.detail;
}

export function RequestLab({ items, stages }: RequestLabProps) {
  const [selectedId, setSelectedId] = useState(items[0]?.id);
  const item = items.find((candidate) => candidate.id === selectedId);
  const stopIndex = item ? stopIndexOf(item, stages) : 0;

  // How many checks have run. The first render shows the finished state, so
  // the page reads correctly before (and without) JavaScript.
  const [checked, setChecked] = useState(stopIndex + 1);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);

  useEffect(() => () => clearInterval(timer.current), []);

  /** Sends the chosen request: the checks light up one by one, unless the reader prefers less motion. */
  function send(option: LabItem) {
    clearInterval(timer.current);
    setSelectedId(option.id);
    const lastIndex = stopIndexOf(option, stages);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setChecked(lastIndex + 1);
      return;
    }
    setChecked(0);
    let count = 0;
    timer.current = setInterval(() => {
      count += 1;
      setChecked(count);
      if (count > lastIndex) clearInterval(timer.current);
    }, STEP_MS);
  }

  if (!item) return null;
  const done = checked > stopIndex;
  const accepted = item.stoppedAt === null;

  return (
    <div>
      {/* One cell per request, sharing lines. Wide screens fit them all on one row. */}
      <div
        className="grid grid-cols-2 gap-px border-b bg-border sm:grid-cols-3 lg:grid-flow-col lg:grid-cols-none lg:auto-cols-fr"
        role="radiogroup"
        aria-label="Request to send"
      >
        {items.map((option) => {
          const selected = option.id === selectedId;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              className={cn(
                "flex items-center gap-2.5 bg-background px-4 py-3.5 text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5",
                selected
                  ? "bg-muted font-medium text-foreground"
                  : "text-muted-foreground hover:bg-muted/40 hover:text-foreground",
              )}
              onClick={() => {
                if (!selected) send(option);
              }}
            >
              {/* A square radio: filled when chosen. */}
              <span
                aria-hidden="true"
                className={cn("size-2 shrink-0 border border-current", selected && "bg-current")}
              />
              {option.label}
            </button>
          );
        })}
      </div>

      <div className="grid divide-y lg:grid-cols-[1fr_1fr_1.1fr] lg:divide-x lg:divide-y-0">
        <section className={panel} aria-label="Request">
          <h3 className={panelTitle}>Request</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">{item.summary}</p>
          <p className="font-mono text-sm">
            <span className="font-medium text-link">{item.request.method}</span> {item.request.path}
          </p>
          <HeaderList headers={item.request.headers} />
          {/* eslint-disable-next-line react/no-danger -- Shiki output highlighted on the server at build time */}
          <div className={codeBox} dangerouslySetInnerHTML={{ __html: item.requestHtml }} />
        </section>

        <section className={panel} aria-label="Checks">
          <h3 className={panelTitle}>Checks, in order</h3>
          <ol className="grid">
            {stages.map((stage, index) => {
              const state = stageState(index, checked, stopIndex, accepted);
              return (
                <li
                  key={stage.id}
                  className={cn(
                    "relative grid grid-cols-[1.25rem_1fr] gap-x-3 pb-4 last:pb-0",
                    // The line linking each check to the next.
                    "before:absolute before:top-5 before:bottom-0 before:left-[0.5625rem] before:w-px before:bg-border last:before:hidden",
                    (state === "waiting" || state === "skipped") && "text-muted-foreground",
                  )}
                >
                  <StageMarker state={state} />
                  <span className="text-sm leading-5 font-medium">{stage.name}</span>
                  <span className="col-start-2 mt-0.5 text-xs leading-5 text-muted-foreground">
                    {stageDetail(state, stage, item)}
                  </span>
                  <span className="sr-only">{STAGE_STATE_LABEL[state]}</span>
                </li>
              );
            })}
          </ol>
        </section>

        <section className={panel} aria-label="Response" aria-live="polite">
          <h3 className={panelTitle}>Response</h3>
          <div className="flex min-h-12 items-start justify-between gap-4">
            <p className="font-mono text-sm">
              HTTP {item.response.status} {STATUS_TEXT[item.response.status] ?? ""}
            </p>
            {done ? (
              <p
                key={item.id}
                className={cn(
                  "grid -rotate-[5deg] border-2 px-2.5 py-1 text-center motion-safe:animate-[stamp_260ms_cubic-bezier(0.2,0.9,0.3,1.2)_both]",
                  accepted ? "border-success text-success" : "border-destructive text-destructive",
                )}
              >
                <span className="text-lg leading-tight font-semibold">
                  {accepted ? "Accepted" : "Refused"}
                </span>
                {item.response.errorCode ? (
                  <span className="font-mono text-[0.65rem] tracking-wide">{item.response.errorCode}</span>
                ) : null}
              </p>
            ) : null}
          </div>
          <HeaderList headers={item.response.headers} />
          {/* eslint-disable-next-line react/no-danger -- Shiki output highlighted on the server at build time */}
          <div className={codeBox} dangerouslySetInnerHTML={{ __html: item.responseHtml }} />
        </section>
      </div>
    </div>
  );
}
