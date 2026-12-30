"use client";

import { useEffect, useState } from "react";
import { COPIED_RESET_MS } from "../constants/copy-button";
import type { CopyState } from "../types";

/** Copies `text` to the clipboard on demand, and reports "copied" for a moment afterwards. */
export function useCopy(text: string): CopyState {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_RESET_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Clipboard access can be denied; the text stays on screen to select by hand.
    }
  }

  return { copied, copy };
}
