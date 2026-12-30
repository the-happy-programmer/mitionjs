import { cn } from "@repo/ui/lib/utils";
import type { BrandIconProps } from "../types";

/** A Simple Icons logo. Decorative: pair it with the brand's name or an accessible label. */
export function BrandIcon({ icon, color = "currentColor", className }: BrandIconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill={color} className={cn("size-3.5 shrink-0", className)}>
      <path d={icon.path} />
    </svg>
  );
}
