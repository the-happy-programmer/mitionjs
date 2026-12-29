import type { Metadata } from "next";
import { NAV_PAGES } from "@/constants/nav";
import { OG_IMAGE_PATH, OG_IMAGE_SIZE } from "@/constants/og";
import { SITE_LOCALE, SITE_NAME, SITE_TITLE, TITLE_TEMPLATE } from "@/constants/site";
import type { PageMetadataInput } from "@/types/metadata";

/**
 * A page's title, description, canonical URL and link preview. Next.js replaces
 * a layout's `openGraph` instead of merging it, image included, so every page sets all of it here.
 */
export function pageMetadata({ title, description, path, type }: PageMetadataInput): Metadata {
  return {
    ...(title && { title }),
    description,
    alternates: { canonical: path },
    openGraph: {
      type,
      siteName: SITE_NAME,
      locale: SITE_LOCALE,
      url: path,
      title: title ? TITLE_TEMPLATE.replace("%s", title) : SITE_TITLE,
      description,
      images: [{ url: OG_IMAGE_PATH, ...OG_IMAGE_SIZE, alt: SITE_TITLE }],
    },
  };
}

/**
 * Metadata for a docs page. The title comes from `NAV`, so the sidebar and the
 * page can't disagree. Fails the build when the page isn't in `NAV`.
 */
export function docMetadata(href: string, description: string): Metadata {
  const page = NAV_PAGES.find((candidate) => candidate.href === href);
  if (!page) throw new Error(`${href} is missing from NAV in constants/nav.ts.`);
  return pageMetadata({ title: page.title, description, path: href, type: "article" });
}
