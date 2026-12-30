"use client";

import { Check, Copy } from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import { useCopy } from "../lib/use-copy";
import type { CopyCommandProps } from "../types";

/** A shell command shown as one button: clicking anywhere on it copies the command. */
export function CopyCommand({ command, className }: CopyCommandProps) {
  const { copied, copy } = useCopy(command);
  return (
    <button
      type="button"
      onClick={copy}
      // Starts with the visible command, so voice control users can say what they see.
      aria-label={copied ? `${command}, copied` : `${command}, copy to clipboard`}
      className={cn(
        "group/copy flex h-11 items-center gap-3 border bg-background pr-3.5 pl-4 font-mono text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      <span aria-hidden="true" className="text-muted-foreground select-none">
        $
      </span>
      <span className="-ml-1.5">{command}</span>
      <span
        aria-hidden="true"
        className={cn(
          "ml-auto text-muted-foreground transition-colors group-hover/copy:text-foreground [&_svg]:size-4",
          copied && "text-success group-hover/copy:text-success",
        )}
      >
        {copied ? <Check /> : <Copy />}
      </span>
    </button>
  );
}
