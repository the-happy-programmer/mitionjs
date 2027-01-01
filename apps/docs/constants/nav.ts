import type { NavGroup } from "@/types/nav";

/** The docs sidebar, in reading order. Previous/next links follow it too. */
export const NAV: NavGroup[] = [
  {
    title: "Getting started",
    pages: [
      { title: "Introduction", href: "/docs" },
      { title: "Quick start", href: "/docs/quick-start" },
    ],
  },
  {
    title: "Frameworks",
    pages: [
      { title: "Next.js", href: "/docs/nextjs" },
      { title: "Hono", href: "/docs/hono" },
    ],
  },
  {
    title: "Guides",
    pages: [
      { title: "Middleware", href: "/docs/middleware" },
      { title: "Validation", href: "/docs/validation" },
      { title: "Forms and files", href: "/docs/forms" },
      { title: "Errors", href: "/docs/errors" },
      { title: "Headers", href: "/docs/headers" },
      { title: "Typed client", href: "/docs/client" },
    ],
  },
  {
    title: "Security",
    pages: [
      { title: "Security model", href: "/docs/security" },
      { title: "Abuse protection", href: "/docs/protection" },
    ],
  },
  {
    title: "Reference",
    pages: [{ title: "API reference", href: "/docs/reference" }],
  },
];

export const NAV_PAGES = NAV.flatMap((group) => group.pages);
