import { Star } from "lucide-react";
import Link from "next/link";
import { GitHubIcon } from "@repo/ui/components/github-icon";
import { ThemeToggle } from "@repo/ui/components/theme-toggle";
import { cn } from "@repo/ui/lib/utils";
import { GridRow } from "@/components/grid-row";
import { STAR_COUNT_FORMAT } from "@/constants/github";
import { GITHUB_URL, NPM_URL } from "@/constants/site";
import { githubStars } from "@/lib/github";

const navLink = "text-sm text-muted-foreground transition-colors hover:text-foreground";

export async function SiteHeader() {
  const stars = await githubStars();
  return (
    <header className="sticky top-0 z-40 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <GridRow className="flex h-14 items-stretch">
        {/* As wide as the docs sidebar, so the header's line continues down the side of the docs. */}
        <Link
          href="/"
          className="flex items-center border-r px-3 font-semibold tracking-tight sm:px-5 md:w-60"
          aria-label="mitionjs home"
        >
          mition<span className="font-normal text-muted-foreground">js</span>
        </Link>
        <nav aria-label="Main" className="ml-auto flex items-center gap-3 px-3 sm:gap-5 sm:px-5">
          <Link href="/docs" className={navLink}>
            Docs
          </Link>
          {/* Below 360px the header has no room for it. The install command stays on the home page. */}
          <a href={NPM_URL} className={cn(navLink, "max-[360px]:hidden")}>
            npm
          </a>
        </nav>
        <a
          href={GITHUB_URL}
          aria-label={stars === null ? "GitHub" : `GitHub, ${stars} ${stars === 1 ? "star" : "stars"}`}
          className="flex items-center gap-2 border-l px-3 text-sm text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground sm:px-5"
        >
          <GitHubIcon className="size-4" />
          <span className="hidden sm:inline">GitHub</span>
          {stars === null ? null : (
            <span className="flex items-center gap-1 tabular-nums">
              <Star aria-hidden="true" className="size-3.5" />
              {STAR_COUNT_FORMAT.format(stars)}
            </span>
          )}
        </a>
        <div className="flex items-center border-l px-0.5 sm:px-2.5">
          <ThemeToggle />
        </div>
      </GridRow>
    </header>
  );
}
