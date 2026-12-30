"use client";

import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { cn } from "@repo/ui/lib/utils";
import { NAV, NAV_PAGES } from "@/constants/nav";

const sidebarLink =
  "relative block px-5 py-1.5 text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground";
// The current page becomes a cell of the grid: filled, with a line above and below.
// Inset shadows draw the lines, so the row keeps its height.
const currentLink =
  "bg-muted font-medium text-foreground shadow-[inset_0_1px_0_var(--border),inset_0_-1px_0_var(--border)] hover:bg-muted";

/**
 * The docs page list. From `md` up it is the sidebar. Below that it folds
 * into a bar that names the current page and opens the list over the content.
 */
export function DocsSidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const group = NAV.find((candidate) => candidate.pages.some((page) => page.href === pathname));
  const current = group?.pages.find((page) => page.href === pathname);

  function close() {
    setOpen(false);
    toggle.current?.focus();
  }

  return (
    <div
      className="relative"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) close();
      }}
    >
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls="docs-pages"
        onClick={() => setOpen(!open)}
        className="flex h-12 w-full items-center gap-2 px-5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:hidden"
      >
        <span className="text-muted-foreground">{group?.title ?? "Documentation"}</span>
        {current ? (
          <>
            <span aria-hidden="true" className="text-muted-foreground">
              /
            </span>
            <span className="truncate font-medium">{current.title}</span>
          </>
        ) : null}
        <ChevronDown
          aria-hidden="true"
          className={cn("ml-auto size-4 shrink-0 transition-transform", open && "rotate-180")}
        />
        <span className="sr-only">{open ? "Hide pages" : "Show pages"}</span>
      </button>
      <nav
        id="docs-pages"
        aria-label="Documentation"
        className={cn(
          // Below md: a panel dropped over the content, scrolling on its own when it's taller than the screen.
          "absolute inset-x-0 top-full max-h-[calc(100svh-7.5rem)] divide-y overflow-y-auto border-y bg-background text-sm",
          "md:static md:max-h-none md:overflow-visible md:border-t-0",
          !open && "hidden md:block",
        )}
      >
        {NAV.map((navGroup) => (
          <div key={navGroup.title} className="py-4">
            <p className="px-5 pb-2 text-xs font-medium text-muted-foreground">{navGroup.title}</p>
            <ul>
              {navGroup.pages.map((page) => {
                const isCurrent = pathname === page.href;
                return (
                  <li key={page.href}>
                    <Link
                      href={page.href}
                      aria-current={isCurrent ? "page" : undefined}
                      onClick={() => setOpen(false)}
                      className={cn(sidebarLink, isCurrent && currentLink)}
                    >
                      {page.title}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}

const pagerLink = "group flex flex-col gap-1 px-5 py-6 text-sm transition-colors hover:bg-muted/40 sm:px-10";

export function DocsPager() {
  const pathname = usePathname();
  const index = NAV_PAGES.findIndex((page) => page.href === pathname);
  if (index === -1) return null;
  const prev = NAV_PAGES[index - 1];
  const next = NAV_PAGES[index + 1];
  return (
    <nav
      aria-label="Previous and next page"
      className="mt-auto grid divide-y border-t sm:grid-cols-2 sm:divide-x sm:divide-y-0"
    >
      {prev ? (
        <Link href={prev.href} className={pagerLink}>
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <ChevronLeft aria-hidden="true" className="size-3.5" /> Previous
          </span>
          <span className="font-medium group-hover:text-link">{prev.title}</span>
        </Link>
      ) : (
        // Keeps "Next" in the right-hand cell. Hidden when the cells stack.
        <span className="hidden sm:block" />
      )}
      {next ? (
        <Link href={next.href} className={cn(pagerLink, "sm:text-right")}>
          <span className="flex items-center gap-1 text-xs text-muted-foreground sm:justify-end">
            Next <ChevronRight aria-hidden="true" className="size-3.5" />
          </span>
          <span className="font-medium group-hover:text-link">{next.title}</span>
        </Link>
      ) : null}
    </nav>
  );
}
