import { NAV } from "@/constants/nav";
import type { NavEntry } from "@/types/nav";

/** The docs page at `href` and its sidebar group, or undefined when `href` isn't in `NAV`. */
export function findNavEntry(href: string): NavEntry | undefined {
  for (const group of NAV) {
    const page = group.pages.find((candidate) => candidate.href === href);
    if (page) return { group, page };
  }
  return undefined;
}
