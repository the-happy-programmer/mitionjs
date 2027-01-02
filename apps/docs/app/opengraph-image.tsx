import { HERO_TITLE, INSTALL_COMMAND } from "@/constants/home";
import { OG_IMAGE_SIZE, OG_IMAGE_TYPE } from "@/constants/og";
import { SITE_DESCRIPTION, SITE_TITLE } from "@/constants/site";
import { renderOgImage } from "@/lib/og-image";

export const alt = SITE_TITLE;
export const size = OG_IMAGE_SIZE;
export const contentType = OG_IMAGE_TYPE;

/** The home page's link preview, and the fallback for pages without their own. Rendered at build time. */
export default function OpenGraphImage() {
  return renderOgImage({ title: HERO_TITLE, detail: SITE_DESCRIPTION, footer: `$ ${INSTALL_COMMAND}` });
}
