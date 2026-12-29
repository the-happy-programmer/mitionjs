import { DocsPager, DocsSidebar } from "@/components/docs-nav";

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 md:grid-cols-[13rem_minmax(0,1fr)] lg:gap-16">
      <aside className="border-b py-6 md:sticky md:top-14 md:h-[calc(100svh-3.5rem)] md:overflow-y-auto md:border-b-0 md:py-10">
        <DocsSidebar />
      </aside>
      <main id="main" className="min-w-0 pb-20 md:py-10">
        <article className="prose">{children}</article>
        <DocsPager />
      </main>
    </div>
  );
}
