import { createHighlighter, type Highlighter } from "shiki";
import { cn } from "@repo/ui/lib/utils";
import { CODE_LANGS, CODE_THEME, LINE_NUMBER_MIN_LINES } from "../constants/code-block";
import { CODE_LANGUAGES } from "../constants/code-languages";
import type { CodeBlockProps, CodeLang } from "../types";
import { CopyButton } from "./copy-button";
import { LanguageIcon } from "./language-icon";

let highlighter: Promise<Highlighter> | undefined;

function getHighlighter(): Promise<Highlighter> {
  highlighter ??= createHighlighter({ themes: [CODE_THEME], langs: [...CODE_LANGS] });
  return highlighter;
}

/** Highlights code to HTML on the server. Shiki escapes the code, so the HTML is safe to render. */
export async function highlight(code: string, lang: CodeLang): Promise<string> {
  const h = await getHighlighter();
  return h.codeToHtml(code, { lang: lang === "text" ? "plaintext" : lang, theme: CODE_THEME });
}

function wantsLineNumbers(text: string, lang: CodeLang): boolean {
  if (lang === "bash" || lang === "text") return false;
  return text.split("\n").length > LINE_NUMBER_MIN_LINES;
}

/** Syntax-highlighted code with its language, rendered on the server: no highlighting JavaScript reaches the browser. */
export async function CodeBlock({
  code,
  lang = "ts",
  title,
  copy = true,
  lineNumbers,
  className,
}: CodeBlockProps) {
  const text = code.replace(/\n$/, "");
  const html = await highlight(text, lang);
  const { label } = CODE_LANGUAGES[lang];
  const numbered = lineNumbers ?? wantsLineNumbers(text, lang);

  return (
    <figure
      data-slot="code-block"
      className={cn(
        "not-prose my-6 overflow-hidden rounded-lg border bg-card text-card-foreground",
        className,
      )}
    >
      <figcaption className="flex h-10 items-center gap-2 border-b bg-muted/50 pr-1.5 pl-3.5 text-xs">
        <LanguageIcon lang={lang} />
        <span className="truncate font-mono text-foreground">{title ?? label}</span>
        <span className="ml-auto text-muted-foreground">{title ? label : null}</span>
        {copy ? <CopyButton text={text} /> : null}
      </figcaption>
      <div
        data-line-numbers={numbered || undefined}
        className="overflow-x-auto py-3.5 text-[0.8125rem] leading-6 [&_pre]:w-max [&_pre]:min-w-full [&_pre]:px-4 [&_pre]:outline-none"
        // eslint-disable-next-line react/no-danger -- Shiki output from highlight(): escaped, server-generated
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </figure>
  );
}
