import type { Metadata } from "next";
import { OG_DOCS_IMAGE_PREFIX, OG_IMAGE_PATH, OG_IMAGE_SIZE, OG_IMAGE_TYPE } from "@/constants/og";
import { SITE_LOCALE, SITE_NAME, SITE_TITLE, TITLE_TEMPLATE } from "@/constants/site";
import { findNavEntry } from "@/lib/nav";
import type { PageMetadataInput } from "@/types/metadata";

/**
 * A page's title, description, canonical URL and link preview. Next.js replaces
 * a layout's `openGraph` instead of merging it, image included, so every page sets all of it here.
 */
export function pageMetadata({ title, description, path, type, image }: PageMetadataInput): Metadata {
  const fullTitle = title ? TITLE_TEMPLATE.replace("%s", title) : SITE_TITLE;
  const preview = image ?? { path: OG_IMAGE_PATH, alt: SITE_TITLE };
  return {
    ...(title && { title }),
    description,
    alternates: { canonical: path },
    openGraph: {
      type,
      siteName: SITE_NAME,
      locale: SITE_LOCALE,
      url: path,
      title: fullTitle,
      description,
      images: [{ url: preview.path, ...OG_IMAGE_SIZE, type: OG_IMAGE_TYPE, alt: preview.alt }],
    },
  };
}

/**
 * Metadata for a docs page, with its own link preview. The title comes from `NAV`, so the
 * sidebar and the page can't disagree. Fails the build when the page isn't in `NAV`.
 */
export function docMetadata(href: string, description: string): Metadata {
  const entry = findNavEntry(href);
  if (!entry) throw new Error(`${href} is missing from NAV in constants/nav.ts.`);
  const { title } = entry.page;
  return pageMetadata({
    title,
    description,
    path: href,
    type: "article",
    image: { path: OG_DOCS_IMAGE_PREFIX + href, alt: TITLE_TEMPLATE.replace("%s", title) },
  });
}
