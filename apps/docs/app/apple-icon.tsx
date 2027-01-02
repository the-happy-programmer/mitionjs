import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { APPLE_ICON_SIZE, ICON_FILE, OG_COLORS } from "@/constants/og";

export const size = APPLE_ICON_SIZE;
export const contentType = "image/png";

/**
 * The icon iOS shows on the home screen and in share sheets, drawn from the favicon so the two
 * can't drift. The background fills the corners, because iOS rounds them itself.
 */
export default async function AppleIcon() {
  const svg = await readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), ICON_FILE));
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: OG_COLORS.primary }}>
      <img
        src={`data:image/svg+xml;base64,${svg.toString("base64")}`}
        width={APPLE_ICON_SIZE.width}
        height={APPLE_ICON_SIZE.height}
        alt=""
      />
    </div>,
    APPLE_ICON_SIZE,
  );
}
