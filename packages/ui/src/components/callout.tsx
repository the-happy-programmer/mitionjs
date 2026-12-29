import { cva } from "class-variance-authority";
import { cn } from "@repo/ui/lib/utils";
import { CALLOUT_ICONS } from "../constants/callout";
import type { CalloutProps } from "../types";

const calloutVariants = cva(
  "my-6 flex gap-3 rounded-lg border px-4 py-3 text-sm [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      kind: {
        note: "border-primary/25 bg-primary/5 [&_svg]:text-primary",
        security: "border-success/30 bg-success/5 [&_svg]:text-success",
        warning: "border-warning/30 bg-warning/5 [&_svg]:text-warning",
      },
    },
    defaultVariants: { kind: "note" },
  },
);

export function Callout({ kind = "note", title, children }: CalloutProps) {
  const Icon = CALLOUT_ICONS[kind];
  return (
    <aside data-slot="callout" className={cn(calloutVariants({ kind }))}>
      <Icon aria-hidden="true" />
      <div className="min-w-0 [&>p]:m-0 [&>p+p]:mt-2">
        {title ? <p className="font-medium text-foreground">{title}</p> : null}
        <div className="text-muted-foreground [&_code]:text-foreground">{children}</div>
      </div>
    </aside>
  );
}
