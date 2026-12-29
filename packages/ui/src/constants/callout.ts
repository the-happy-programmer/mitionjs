import { Info, ShieldCheck, TriangleAlert } from "lucide-react";

/** The icon beside each kind of callout. */
export const CALLOUT_ICONS = { note: Info, security: ShieldCheck, warning: TriangleAlert } as const;
