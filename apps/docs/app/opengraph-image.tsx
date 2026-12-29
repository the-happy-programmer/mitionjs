import { ImageResponse } from "next/og";
import { HERO_TITLE, INSTALL_COMMAND } from "@/constants/home";
import { OG_COLORS, OG_IMAGE_SIZE } from "@/constants/og";
import { SITE_DESCRIPTION, SITE_TITLE } from "@/constants/site";

export const alt = SITE_TITLE;
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

/** The link preview for every page, rendered once at build time. */
export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: OG_IMAGE_SIZE.width,
        height: OG_IMAGE_SIZE.height,
        padding: 80,
        background: OG_COLORS.background,
        color: OG_COLORS.foreground,
        borderTop: `16px solid ${OG_COLORS.primary}`,
      }}
    >
      <div style={{ display: "flex", fontSize: 44 }}>
        <span>mition</span>
        <span style={{ color: OG_COLORS.mutedForeground }}>js</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
        <div style={{ fontSize: 76, fontWeight: 600, lineHeight: 1.05, letterSpacing: -2 }}>{HERO_TITLE}</div>
        <div style={{ fontSize: 30, lineHeight: 1.4, color: OG_COLORS.mutedForeground }}>
          {SITE_DESCRIPTION}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          alignSelf: "flex-start",
          padding: "12px 20px",
          border: `2px solid ${OG_COLORS.border}`,
          borderRadius: 10,
          fontSize: 28,
          fontFamily: "monospace",
        }}
      >
        $ {INSTALL_COMMAND}
      </div>
    </div>,
    size,
  );
}
