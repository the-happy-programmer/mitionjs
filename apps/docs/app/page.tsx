import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@repo/ui/components/button";
import { CodeBlock, highlight } from "@repo/ui/components/code-block";
import { CopyCommand } from "@repo/ui/components/copy-command";
import { cn } from "@repo/ui/lib/utils";
import { GridMark } from "@/components/grid-mark";
import { GridRow } from "@/components/grid-row";
import { HeroChecks } from "@/components/hero-checks";
import { JsonLd } from "@/components/json-ld";
import { RequestLab } from "@/components/request-lab";
import { CLIENT_EXAMPLE, FEATURES, HERO_TITLE, INSTALL_COMMAND } from "@/constants/home";
import { STAGES } from "@/constants/lab";
import { SITE_DESCRIPTION } from "@/constants/site";
import { labRouteSource, runLab } from "@/lib/lab/run";
import { pageMetadata } from "@/lib/metadata";
import { homeStructuredData } from "@/lib/structured-data";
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

// Padding for a cell of the grid. Cells sit flush against the rails and rules.
const cell = "px-5 py-8 sm:px-10 sm:py-10";
const sectionTitle = "text-3xl font-semibold tracking-tight text-balance";
// Hovering a feature selects its cell the way a design tool selects a frame: a mark lands on each
// corner, where the grid's lines cross, and the other cells' text steps back. The lines never change.
const featureText =
  "transition-opacity duration-300 group-hover/features:opacity-40 group-hover/cell:opacity-100!";
// A size up from the grid's own marks (13px, bars 6px in), in the text colour, so the selection reads at a glance.
const selectionMark =
  "z-10 size-[13px] opacity-0 transition duration-200 group-hover/cell:opacity-100 before:top-1.5 before:bg-foreground after:left-1.5 after:bg-foreground motion-safe:scale-50 motion-safe:group-hover/cell:scale-100";
// Each cell's lines are the 1px gaps just outside it, so each 13px mark's box starts 7px out.
const cellCorners = [
  "-top-[7px] -left-[7px]",
  "-top-[7px] -right-[7px]",
  "-bottom-[7px] -left-[7px]",
  "-bottom-[7px] -right-[7px]",
];

// Two cells side by side on wide screens, stacked with a rule between them on narrow ones.
const splitRow = "grid divide-y md:divide-x md:divide-y-0";

export default async function Home() {
  const [results, source] = await Promise.all([runLab(), labRouteSource()]);
  const items = await Promise.all(results.map(toLabItem));

  return (
    <main id="main">
      <JsonLd data={homeStructuredData()} />
      <GridRow>
        <HeroChecks stages={STAGES}>
          <div className="relative grid justify-items-start gap-8 px-5 pt-20 pb-16 sm:px-10 sm:pt-28 sm:pb-20">
            <h1 className="max-w-4xl text-5xl leading-[1.02] font-semibold tracking-tight text-balance lg:text-7xl">
              {HERO_TITLE}
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">
              mitionjs puts typed input, typed output and secure defaults in front of your Next.js and Hono
              routes. You write the checks once instead of in every route.
            </p>
            {/* The install command and the next step, joined into one bar. */}
            <div className="flex w-full flex-col sm:w-auto sm:flex-row">
              <CopyCommand command={INSTALL_COMMAND} />
              <Link
                href="/docs/quick-start"
                className={buttonVariants({ size: "lg", className: "h-11 px-4" })}
              >
                Read the quick start <ArrowRight data-icon="inline-end" />
              </Link>
            </div>
          </div>
        </HeroChecks>
      </GridRow>

      <section aria-labelledby="lab-title">
        <GridRow className={cn(splitRow, "md:grid-cols-2")}>
          <h2 id="lab-title" className={cn(cell, sectionTitle)}>
            Send a request
          </h2>
          <p className={cn(cell, "self-end text-muted-foreground")}>
            Pick a request to send to the route below. These are real responses: mitionjs produced them when
            this site was built.
          </p>
        </GridRow>
        <GridRow>
          <RequestLab items={items} stages={STAGES} />
        </GridRow>
        <GridRow>
          <CodeBlock code={source} title="app/api/users/[id]/route.ts" className="my-0 border-0" />
        </GridRow>
      </section>

      <section aria-labelledby="features-title">
        <GridRow>
          <h2 id="features-title" className={cn(cell, sectionTitle)}>
            What you get
          </h2>
        </GridRow>
        <GridRow>
          {/* The gap shows the border colour behind the cells, so they share one 1px line. */}
          <dl className="group/features grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <div key={feature.title} className={cn(cell, "group/cell relative bg-background")}>
                <dt className={cn(featureText, "font-medium")}>{feature.title}</dt>
                <dd className={cn(featureText, "mt-2 text-sm leading-relaxed text-muted-foreground")}>
                  {feature.body}
                  {/* Inside the dd because a dl's groups may hold only dt and dd. Positioned on the cell. */}
                  {cellCorners.map((corner) => (
                    <GridMark key={corner} className={cn(corner, selectionMark)} />
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </GridRow>
      </section>

      <section aria-labelledby="client-title">
        <GridRow
          className={cn(splitRow, "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:divide-x lg:divide-y-0")}
        >
          <div className={cn(cell, "grid content-start gap-4")}>
            <h2 id="client-title" className={sectionTitle}>
              The client knows what each route returns
            </h2>
            <p className="leading-relaxed text-muted-foreground">
              Import a route&apos;s type and <code className="text-foreground">call()</code> checks the body
              you send and types the JSON you get back. Fields the output schema strips are gone from the type
              too.
            </p>
            <Link href="/docs/client" className="text-sm font-medium text-link hover:underline">
              Read about the typed client
            </Link>
          </div>
          <CodeBlock code={CLIENT_EXAMPLE} title="app/profile/save.ts" className="my-0 h-full border-0" />
        </GridRow>
      </section>

      <footer>
        <GridRow className="flex justify-between gap-4 text-sm text-muted-foreground">
          <p className="px-5 py-6 sm:px-10">MIT licensed.</p>
          <Link href="/docs" className="border-l px-5 py-6 hover:text-foreground sm:px-10">
            Documentation
          </Link>
        </GridRow>
      </footer>
    </main>
  );
}
