import "server-only";
import { ImageResponse } from "next/og";
import { OG_COLORS, OG_IMAGE_SIZE } from "@/constants/og";
import type { OgImageContent } from "@/types/og";

/** A link preview in the site's style: the wordmark, a headline and a boxed footer, on a 1200×630 card. */
export function renderOgImage({ label, title, detail, footer }: OgImageContent): ImageResponse {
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
      <div style={{ display: "flex", gap: 20, fontSize: 44 }}>
        <div style={{ display: "flex" }}>
          <span>mition</span>
          <span style={{ color: OG_COLORS.mutedForeground }}>js</span>
        </div>
        {label ? <span style={{ color: OG_COLORS.mutedForeground }}>/ {label}</span> : null}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
        {/* A headline with nothing under it gets the room the detail would take. */}
        <div style={{ fontSize: detail ? 76 : 104, fontWeight: 600, lineHeight: 1.05, letterSpacing: -2 }}>
          {title}
        </div>
        {detail ? (
          <div style={{ fontSize: 30, lineHeight: 1.4, color: OG_COLORS.mutedForeground }}>{detail}</div>
        ) : null}
      </div>
      <div
        style={{
          display: "flex",
          alignSelf: "flex-start",
          padding: "12px 20px",
          border: `2px solid ${OG_COLORS.border}`,
          fontSize: 28,
          fontFamily: "monospace",
        }}
      >
        {footer}
      </div>
    </div>,
    OG_IMAGE_SIZE,
  );
}
