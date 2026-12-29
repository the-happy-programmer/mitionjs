import type { MDXComponents } from "mdx/types";
import type { ReactNode } from "react";
import { Callout } from "@repo/ui/components/callout";
import { CodeBlock } from "@repo/ui/components/code-block";
import { toCodeLang } from "@repo/ui/lib/code-lang";
import type { FencedCodeElement, HeadingProps } from "@/types/mdx";

/** Turns a heading's text into its anchor id: "Forms and files" -> "forms-and-files". */
function slugify(children: ReactNode): string {
  const text = typeof children === "string" ? children : Array.isArray(children) ? children.join("") : "";
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function linkedHeading(Tag: "h2" | "h3") {
  return function LinkedHeading({ children }: HeadingProps) {
    const id = slugify(children);
    return (
      <Tag id={id}>
        <a href={`#${id}`}>{children}</a>
      </Tag>
    );
  };
}

export function useMDXComponents(components: MDXComponents): MDXComponents {
  return {
    h2: linkedHeading("h2"),
    h3: linkedHeading("h3"),
    pre: ({ children }) => {
      // A fenced block always reaches `pre` as one <code> element; MDX's types can't say so.
      const code = children as FencedCodeElement;
      // MDX labels fenced blocks "language-<lang>". Unsupported languages render as plain text.
      const lang = toCodeLang(code.props.className?.replace("language-", ""));
      return <CodeBlock code={String(code.props.children ?? "")} lang={lang} />;
    },
    table: (props) => (
      <div className="table-wrap">
        <table {...props} />
      </div>
    ),
    Callout,
    ...components,
  };
}
