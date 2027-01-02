/** Where app/opengraph-image.tsx is served: the home page's link preview. */
export const OG_IMAGE_PATH = "/opengraph-image";

/**
 * Where app/og/[...path]/route.tsx serves each docs page's link preview:
 * this prefix plus the page's path, so /docs/hono's image is /og/docs/hono.
 */
export const OG_DOCS_IMAGE_PREFIX = "/og";

/** The size social networks expect for a large link preview. */
export const OG_IMAGE_SIZE = { width: 1200, height: 630 };

export const OG_IMAGE_TYPE = "image/png";

/** The size iOS asks for. Smaller screens scale it down. */
export const APPLE_ICON_SIZE = { width: 180, height: 180 };

/** The favicon, relative to the app's root. app/apple-icon.tsx draws its mark from this file. */
export const ICON_FILE = "app/icon.svg";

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
