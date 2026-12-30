import type { ReactNode } from "react";

export interface GridRowProps {
  /** Classes for the framed cell between the rails, e.g. its grid columns. */
  className?: string;
  children: ReactNode;
}

export interface GridMarkProps {
  /** Where the mark sits, and any change to its colour or state. */
  className?: string;
}
