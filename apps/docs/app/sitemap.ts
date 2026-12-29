import type { MetadataRoute } from "next";
import { NAV_PAGES } from "@/constants/nav";
import { siteUrl } from "@/lib/site";

/** Every public page: the home page plus the docs, in sidebar order. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return ["/", ...NAV_PAGES.map((page) => page.href)].map((path) => ({ url: new URL(path, base).href }));
}
