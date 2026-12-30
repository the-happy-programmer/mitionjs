import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { SimpleIcon } from "simple-icons";
import type { CODE_LANGS } from "./constants/code-block";

export type CodeLang = (typeof CODE_LANGS)[number] | "text";

export interface CodeLanguage {
  label: string;
  /** The language's logo from Simple Icons, shown in its brand colour. */
  icon?: SimpleIcon;
  /** A generic icon for languages without a logo. */
  fallback?: LucideIcon;
}

export interface CodeBlockProps {
  code: string;
  lang?: CodeLang;
  /** Shown in the header, usually a file path. Defaults to the language name. */
  title?: string;
  /** Show a copy button. Default true. */
  copy?: boolean;
  /** Number the lines. Default: on for code longer than a few lines, off for terminal and text. */
  lineNumbers?: boolean;
  className?: string;
}

export interface BrandIconProps {
  icon: SimpleIcon;
  /** Defaults to the text colour. */
  color?: string;
  className?: string;
}

export interface GitHubIconProps {
  className?: string;
}

export interface LanguageIconProps {
  lang: CodeLang;
  className?: string;
}

export interface CopyButtonProps {
  text: string;
  /** Read by screen readers. Default "Copy code". */
  label?: string;
  className?: string;
}

export interface CopyCommandProps {
  command: string;
  className?: string;
}

export interface CopyState {
  copied: boolean;
  copy: () => Promise<void>;
}

export interface CalloutProps {
  /** `note` for context, `security` for something that protects you, `warning` for something that can bite. */
  kind?: "note" | "security" | "warning";
  title?: string;
  children: ReactNode;
}

export interface ThemeToggleProps {
  className?: string;
}
