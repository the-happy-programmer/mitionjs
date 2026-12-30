import type { ReactNode } from "react";
import type { Stage } from "@/types/lab";

export interface Feature {
  title: string;
  body: string;
}

export interface HeroChecksProps {
  stages: Stage[];
  /** The headline, drawn over the guides and read before the list of checks. */
  children: ReactNode;
}
