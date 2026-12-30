import { DocsPager, DocsSidebar } from "@/components/docs-nav";
import { GridRow } from "@/components/grid-row";

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <GridRow className="grid md:min-h-[calc(100svh-3.5rem-2px)] md:grid-cols-[15rem_minmax(0,1fr)]">
      {/* Below md the aside is the sticky page-menu bar; from md up it is the scrolling sidebar. */}
      <aside className="sticky top-[calc(3.5rem+1px)] z-30 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:z-auto md:max-h-[calc(100svh-3.5rem-1px)] md:self-start md:overflow-y-auto md:border-b-0 md:bg-transparent md:backdrop-blur-none">
        <DocsSidebar />
      </aside>
      {/* Clips the prose rules at the column's edges. */}
      <main id="main" className="flex min-w-0 flex-col overflow-x-clip md:border-l">
        <article className="prose px-5 pt-12 pb-10 sm:px-10">{children}</article>
        <DocsPager />
      </main>
    </GridRow>
  );
}
