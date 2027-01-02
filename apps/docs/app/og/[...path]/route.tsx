import { NAV_PAGES } from "@/constants/nav";
import { findNavEntry } from "@/lib/nav";
import { renderOgImage } from "@/lib/og-image";
import { siteUrl } from "@/lib/site";

// Only the docs pages have an image. Every one is rendered at build time; other paths are 404s.
export const dynamicParams = false;

export function generateStaticParams() {
  return NAV_PAGES.map((page) => ({ path: page.href.split("/").filter(Boolean) }));
}

/** A docs page's link preview: its section and title, and the address it's shared from. */
export async function GET(_request: Request, { params }: RouteContext<"/og/[...path]">) {
  const href = `/${(await params).path.join("/")}`;
  const entry = findNavEntry(href);
  if (!entry) return new Response(null, { status: 404 });
  return renderOgImage({
    label: entry.group.title,
    title: entry.page.title,
    footer: `${siteUrl().host}${href}`,
  });
}
