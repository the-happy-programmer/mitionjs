import { CODE_LANGUAGES } from "../constants/code-languages";
import type { CodeLang } from "../types";

/** Narrows a fence label such as "ts" to a language the code block supports. */
function isCodeLang(value: string): value is CodeLang {
  return Object.hasOwn(CODE_LANGUAGES, value);
}

/** The language for a fence label, or plain text when it isn't supported. */
export function toCodeLang(value: string | undefined): CodeLang {
  return value !== undefined && isCodeLang(value) ? value : "text";
}
