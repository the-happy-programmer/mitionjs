import type { ReactElement, ReactNode } from "react";

export interface HeadingProps {
  children?: ReactNode;
}

/** The `<code>` element MDX puts inside `<pre>` for a fenced code block. */
export type FencedCodeElement = ReactElement<{ className?: string; children?: string }>;
