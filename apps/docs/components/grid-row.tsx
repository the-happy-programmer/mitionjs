import { cn } from "@repo/ui/lib/utils";
import { GridMark } from "@/components/grid-mark";
import type { GridRowProps } from "@/types/grid";

/**
 * One band of the page's exposed grid: a rule across the full width of the
 * window under it, rails either side of the content and a mark where they
 * cross. Stack rows with no gap between them so the rails stay continuous.
 */
export function GridRow({ className, children }: GridRowProps) {
  return (
    <div className="relative border-b px-4 sm:px-6">
      <div className={cn("mx-auto max-w-6xl border-x", className)}>{children}</div>
      {/* The marks sit outside the framed cell so `divide-*` utilities on it only see its content. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-4 sm:px-6">
        <div className="relative mx-auto h-0 max-w-6xl">
          <GridMark className="-top-1 -left-1" />
          <GridMark className="-top-1 -right-1" />
        </div>
      </div>
    </div>
  );
}
