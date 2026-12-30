import { siGithub } from "simple-icons";
import type { GitHubIconProps } from "../types";
import { BrandIcon } from "./brand-icon";

/** GitHub's mark, in the text colour: its brand colour is black, which disappears in dark mode. Decorative. */
export function GitHubIcon({ className }: GitHubIconProps) {
  return <BrandIcon icon={siGithub} className={className} />;
}
