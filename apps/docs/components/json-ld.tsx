import type { JsonLdProps } from "@/types/structured-data";

/**
 * Structured data for search engines. React writes a script's text as it is, and `<` is
 * escaped as `\u003c` (still valid JSON), so no value can close the tag.
 */
export function JsonLd({ data }: JsonLdProps) {
  return <script type="application/ld+json">{JSON.stringify(data).replace(/</g, "\\u003c")}</script>;
}
