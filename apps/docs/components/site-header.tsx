import Link from "next/link";
import { ThemeToggle } from "@repo/ui/components/theme-toggle";
import { GITHUB_URL, NPM_URL } from "@/constants/site";

const navLink = "text-sm text-muted-foreground transition-colors hover:text-foreground";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="font-semibold tracking-tight" aria-label="mitionjs home">
          mition<span className="font-normal text-muted-foreground">js</span>
        </Link>
        <nav aria-label="Main" className="ml-auto flex items-center gap-5">
          <Link href="/docs" className={navLink}>
            Docs
          </Link>
          <a href={GITHUB_URL} className={navLink}>
            GitHub
          </a>
          <a href={NPM_URL} className={navLink}>
            npm
          </a>
        </nav>
        <ThemeToggle className="-mr-1.5" />
      </div>
    </header>
  );
}
