import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@repo/ui/components/theme-provider";
import { Analytics } from "@vercel/analytics/next";
import { cn } from "@repo/ui/lib/utils";
import { SiteHeader } from "@/components/site-header";
import {
  INDEXABLE_ROBOTS,
  SITE_DESCRIPTION,
  SITE_LOCALE,
  SITE_NAME,
  SITE_TITLE,
  TITLE_TEMPLATE,
  UNINDEXED_ROBOTS,
} from "@/constants/site";
import { allowsIndexing, googleSiteVerification, siteUrl } from "@/lib/site";

const googleVerification = googleSiteVerification();

const fontSans = Inter({ subsets: ["latin"], variable: "--font-sans" });
const fontMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });

// Defaults for pages without their own metadata (the 404 page). Pages set theirs with pageMetadata().
export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: SITE_TITLE, template: TITLE_TEMPLATE },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: SITE_LOCALE,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: { card: "summary_large_image" },
  robots: allowsIndexing() ? INDEXABLE_ROBOTS : UNINDEXED_ROBOTS,
  ...(googleVerification && { verification: { google: googleVerification } }),
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // next-themes sets the theme class on <html> before React hydrates, so the attribute differs by design.
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("font-sans", fontSans.variable, fontMono.variable)}
    >
      <body>
        <ThemeProvider>
          <a
            href="#main"
            className="sr-only bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
          >
            Skip to content
          </a>
          <SiteHeader />
          {children}
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
