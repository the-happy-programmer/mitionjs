import { cn } from "@repo/ui/lib/utils";
import type { HeroChecksProps } from "@/types/home";

/**
 * The home page headline's backdrop: one column per check, in the order they
 * run, with dashed guides rising behind the headline. On load a line traces
 * through the checks and stops where the handler (the reader's code) begins.
 */
export function HeroChecks({ stages, children }: HeroChecksProps) {
  return (
    <>
      <div className="relative">
        {/* Same columns and 1px gaps as the list below, so each guide lands on a cell border. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden grid-cols-6 gap-px lg:grid"
        >
          {stages.map((stage) => (
            <span
              key={stage.id}
              className="relative after:absolute after:inset-y-0 after:-right-px after:border-r after:border-dashed after:border-border last:after:hidden"
            />
          ))}
        </div>
        {children}
      </div>
      <ol
        aria-label="The checks every request goes through, in order"
        className="relative grid grid-cols-2 gap-px border-t bg-border sm:grid-cols-3 lg:grid-cols-6"
      >
        {stages.map((stage, index) => {
          const yourCode = stage.id === "handler";
          return (
            <li
              key={stage.id}
              className={cn(
                "relative grid content-start gap-1 bg-background px-5 py-5 sm:px-6",
                yourCode && "before:absolute before:inset-0 before:bg-primary/5 [&>*]:relative",
              )}
            >
              <span
                className={cn("text-sm tabular-nums", yourCode ? "font-medium" : "text-muted-foreground")}
              >
                {index + 1}
              </span>
              <span className="text-sm font-medium">{stage.name}</span>
              <span className="text-xs leading-5 text-muted-foreground">{stage.detail}</span>
            </li>
          );
        })}
        {/* Four checks run before the handler: the trace spans the first four of six columns. */}
        <span
          aria-hidden="true"
          className="absolute -top-px left-0 hidden h-0.5 w-2/3 origin-left bg-primary lg:block motion-safe:animate-[trace_1.1s_cubic-bezier(0.6,0,0.2,1)_0.3s_both]"
        />
      </ol>
    </>
  );
}
