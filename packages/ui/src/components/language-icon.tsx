import { cn } from "@repo/ui/lib/utils";
import { CODE_LANGUAGES, UNREADABLE_BRAND_HEX } from "../constants/code-languages";
import type { LanguageIconProps } from "../types";
import { BrandIcon } from "./brand-icon";

/** A language's logo in its brand colour, or a generic icon when it has none. Decorative: pair it with the name. */
export function LanguageIcon({ lang, className }: LanguageIconProps) {
  const { icon, fallback: Fallback } = CODE_LANGUAGES[lang];
  if (!icon) return Fallback ? <Fallback aria-hidden="true" className={cn("size-3.5", className)} /> : null;
  const color = UNREADABLE_BRAND_HEX.has(icon.hex) ? "currentColor" : `#${icon.hex}`;
  return <BrandIcon icon={icon} color={color} className={className} />;
}
