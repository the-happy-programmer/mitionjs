import { cn } from "@repo/ui/lib/utils";
import type { GridMarkProps } from "@/types/grid";

// A 9px plus whose bars sit 4px in, so placing its box 4px before a 1px line centres it on that line.
const MARK =
  "pointer-events-none absolute size-[9px] before:absolute before:inset-x-0 before:top-1 before:h-px before:bg-muted-foreground after:absolute after:inset-y-0 after:left-1 after:w-px after:bg-muted-foreground";

/** The plus the exposed grid draws where two of its lines cross. Decorative. */
export function GridMark({ className }: GridMarkProps) {
  return <span aria-hidden="true" className={cn(MARK, className)} />;
}
