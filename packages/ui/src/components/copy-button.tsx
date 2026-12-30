"use client";

import { Check, Copy } from "lucide-react";
import { Button } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import { useCopy } from "../lib/use-copy";
import type { CopyButtonProps } from "../types";

export function CopyButton({ text, label = "Copy code", className }: CopyButtonProps) {
  const { copied, copy } = useCopy(text);
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={copied ? "Copied" : label}
      className={cn("text-muted-foreground", copied && "text-success hover:text-success", className)}
      onClick={copy}
    >
      {copied ? <Check /> : <Copy />}
    </Button>
  );
}
