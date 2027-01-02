import "server-only";
import { LICENSE_URL, RUNTIME_PLATFORMS, SCHEMA_CONTEXT } from "@/constants/structured-data";
import { GITHUB_URL, NPM_URL, SITE_DESCRIPTION, SITE_NAME } from "@/constants/site";
import { siteUrl } from "@/lib/site";
import type { StructuredData } from "@/types/structured-data";

/**
 * The home page's structured data: the website, which gives search results the site's
 * name instead of the domain's, and the package it documents.
 */
export function homeStructuredData(): StructuredData {
  const url = siteUrl().href;
  return {
    "@context": SCHEMA_CONTEXT,
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${url}#website`,
        name: SITE_NAME,
        url,
        description: SITE_DESCRIPTION,
        inLanguage: "en",
      },
      {
        "@type": "SoftwareSourceCode",
        "@id": `${url}#software`,
        name: SITE_NAME,
        description: SITE_DESCRIPTION,
        url,
        codeRepository: GITHUB_URL,
        programmingLanguage: "TypeScript",
        runtimePlatform: RUNTIME_PLATFORMS,
        license: LICENSE_URL,
        sameAs: [GITHUB_URL, NPM_URL],
      },
    ],
  };
}
