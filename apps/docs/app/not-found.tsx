import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@repo/ui/components/button";
import { GridRow } from "@/components/grid-row";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main id="main">
      <GridRow className="grid content-start gap-6 px-5 py-24 sm:px-10">
        <p className="font-mono text-sm text-muted-foreground">404</p>
        <h1 className="text-4xl font-semibold tracking-tight">Page not found</h1>
        <p className="max-w-prose text-lg leading-relaxed text-muted-foreground">
          No page lives at this address. It may have moved, or the link may have a typo.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/docs" className={buttonVariants({ size: "lg" })}>
            Read the docs
          </Link>
          <Link href="/" className={buttonVariants({ size: "lg", variant: "outline" })}>
            Go to the home page
          </Link>
        </div>
      </GridRow>
    </main>
  );
}
