"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@repo/ui/lib/utils";
import { NAV, NAV_PAGES } from "@/constants/nav";

export function DocsSidebar() {
  const pathname = usePathname();
  return (
    <nav aria-label="Documentation" className="grid gap-6 text-sm">
      {NAV.map((group) => (
        <div key={group.title}>
          <p className="mb-2 font-medium">{group.title}</p>
          <ul className="grid gap-0.5 border-l">
            {group.pages.map((page) => {
              const current = pathname === page.href;
              return (
                <li key={page.href}>
                  <Link
                    href={page.href}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "-ml-px block border-l border-transparent py-1 pl-3.5 text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground",
                      current &&
                        "border-primary font-medium text-primary hover:border-primary hover:text-primary",
                    )}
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
  );
}

const pagerLink =
  "group flex flex-col gap-1 rounded-lg border px-4 py-3 text-sm transition-colors hover:border-primary/40 hover:bg-muted/40";

export function DocsPager() {
  const pathname = usePathname();
  const index = NAV_PAGES.findIndex((page) => page.href === pathname);
  if (index === -1) return null;
  const prev = NAV_PAGES[index - 1];
  const next = NAV_PAGES[index + 1];
  return (
    <nav
      aria-label="Previous and next page"
      className="mt-16 grid max-w-[46rem] gap-3 border-t pt-8 sm:grid-cols-2"
    >
      {prev ? (
        <Link href={prev.href} className={pagerLink}>
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <ChevronLeft aria-hidden="true" className="size-3.5" /> Previous
          </span>
          <span className="font-medium group-hover:text-primary">{prev.title}</span>
        </Link>
      ) : (
        <span />
      )}
      {next ? (
        <Link href={next.href} className={cn(pagerLink, "text-right")}>
          <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
            Next <ChevronRight aria-hidden="true" className="size-3.5" />
          </span>
          <span className="font-medium group-hover:text-primary">{next.title}</span>
        </Link>
      ) : null}
    </nav>
  );
}
