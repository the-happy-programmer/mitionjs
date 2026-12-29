import { FileText } from "lucide-react";
import { siGnubash, siJson, siReact, siTypescript } from "simple-icons";
import type { CodeLang, CodeLanguage } from "../types";

/** The name and logo shown on each code block. */
export const CODE_LANGUAGES: Readonly<Record<CodeLang, CodeLanguage>> = {
  ts: { label: "TypeScript", icon: siTypescript },
  tsx: { label: "TSX", icon: siReact },
  bash: { label: "Terminal", icon: siGnubash },
  json: { label: "JSON", icon: siJson },
  text: { label: "Text", fallback: FileText },
};

/** Brand colours that vanish on one of the two themes. Those logos use the text colour instead. */
export const UNREADABLE_BRAND_HEX: ReadonlySet<string> = new Set(["000000", "181717", "FFFFFF"]);
