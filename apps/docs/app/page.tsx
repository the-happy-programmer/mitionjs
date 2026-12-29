import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@repo/ui/components/button";
import { CodeBlock, highlight } from "@repo/ui/components/code-block";
import { CopyButton } from "@repo/ui/components/copy-button";
import { RequestLab } from "@/components/request-lab";
import { CLIENT_EXAMPLE, FEATURES, HERO_TITLE, INSTALL_COMMAND } from "@/constants/home";
import { STAGES } from "@/constants/lab";
import { SITE_DESCRIPTION } from "@/constants/site";
import { labRouteSource, runLab } from "@/lib/lab/run";
import { pageMetadata } from "@/lib/metadata";
import type { LabItem, LabResult } from "@/types/lab";

export const metadata = pageMetadata({ description: SITE_DESCRIPTION, path: "/", type: "website" });

function isJson(result: LabResult): boolean {
  return result.request.headers.some(([name, value]) => name === "content-type" && value.includes("json"));
}

/** Highlights each lab request and response on the server, so the client receives finished HTML. */
async function toLabItem(result: LabResult): Promise<LabItem> {
  const [requestHtml, responseHtml] = await Promise.all([
    highlight(result.request.body, isJson(result) ? "json" : "text"),
    highlight(result.response.body || "(no body)", result.response.body ? "json" : "text"),
  ]);
  return { ...result, requestHtml, responseHtml };
}

export default async function Home() {
  const [results, source] = await Promise.all([runLab(), labRouteSource()]);
  const items = await Promise.all(results.map(toLabItem));

  return (
    <main id="main" className="mx-auto max-w-6xl px-4 sm:px-6">
      <section className="grid gap-8 py-16 md:grid-cols-[1.15fr_1fr] md:items-end md:gap-14 md:py-24">
        <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
          {HERO_TITLE}
        </h1>
        <div className="grid gap-6">
          <p className="text-lg leading-relaxed text-muted-foreground">
            mitionjs puts typed input, typed output and secure defaults in front of your Next.js and Hono
            routes. You write the checks once instead of in every route.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-9 items-center gap-1 rounded-md border bg-muted/50 pr-1 pl-3 font-mono text-sm">
              <span aria-hidden="true" className="text-muted-foreground select-none">
                $
              </span>
              <code className="pl-1.5">{INSTALL_COMMAND}</code>
              <CopyButton text={INSTALL_COMMAND} label="Copy install command" />
            </div>
            <Link href="/docs/quick-start" className={buttonVariants({ size: "lg" })}>
              Read the quick start <ArrowRight data-icon="inline-end" />
            </Link>
          </div>
        </div>
      </section>

      <section className="border-t py-16" aria-labelledby="lab-title">
        <div className="mb-8 grid gap-3 md:grid-cols-[1.15fr_1fr] md:items-end md:gap-14">
          <h2 id="lab-title" className="text-3xl font-semibold tracking-tight">
            Send a request
          </h2>
          <p className="text-muted-foreground">
            Pick a request to send to the route below. These are real responses: mitionjs produced them when
            this site was built.
          </p>
        </div>
        <RequestLab items={items} stages={STAGES} />
        <CodeBlock code={source} title="app/api/users/[id]/route.ts" />
      </section>

      <section
        className="grid gap-12 border-t py-16 lg:grid-cols-[1fr_1.1fr]"
        aria-labelledby="features-title"
      >
        <div>
          <h2 id="features-title" className="mb-8 text-3xl font-semibold tracking-tight">
            What you get
          </h2>
          <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="border-l-2 border-primary/30 pl-4">
                <dt className="font-medium">{feature.title}</dt>
                <dd className="mt-1 text-sm leading-relaxed text-muted-foreground">{feature.body}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <h3 className="text-lg font-medium">The client knows what each route returns</h3>
          <CodeBlock code={CLIENT_EXAMPLE} title="app/profile/save.ts" />
        </div>
      </section>

      <footer className="flex justify-between border-t py-8 text-sm text-muted-foreground">
        <p>MIT licensed.</p>
        <Link href="/docs" className="hover:text-foreground">
          Documentation
        </Link>
      </footer>
    </main>
  );
}
