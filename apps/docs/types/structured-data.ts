/** A schema.org JSON-LD document: one or more linked entities. */
export interface StructuredData {
  "@context": "https://schema.org";
  "@graph": Record<string, unknown>[];
}

export interface JsonLdProps {
  data: StructuredData;
}
