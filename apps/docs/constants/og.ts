/** Where app/opengraph-image.tsx is served. */
export const OG_IMAGE_PATH = "/opengraph-image";

/** The size social networks expect for a large link preview. */
export const OG_IMAGE_SIZE = { width: 1200, height: 630 };

/**
 * Generated images can't read CSS variables, so these are the light theme's
 * values from packages/ui/src/styles/globals.css converted to hex (as in app/icon.svg).
 * Update them together with the theme.
 */
export const OG_COLORS = {
  background: "#ffffff", // --background: oklch(1 0 0)
  foreground: "#0a0a0a", // --foreground: oklch(0.145 0 0)
  mutedForeground: "#737373", // --muted-foreground: oklch(0.556 0 0)
  border: "#e5e5e5", // --border: oklch(0.922 0 0)
  primary: "#1447e6", // --primary: oklch(0.488 0.243 264.376)
};
