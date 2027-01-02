export interface PageMetadataInput {
  /** The page's own title, shown through the site's title template. Omit for the home page. */
  title?: string;
  /** One or two sentences for search results and link previews. */
  description: string;
  /** The page's path, e.g. "/docs/hono". Becomes its canonical URL. */
  path: string;
  type: "website" | "article";
  /** The link preview. Omit to use the site's own (app/opengraph-image.tsx). */
  image?: { path: string; alt: string };
}
