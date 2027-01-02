export interface NavPage {
  title: string;
  href: string;
}

export interface NavGroup {
  title: string;
  pages: NavPage[];
}

/** A docs page together with the sidebar group it belongs to. */
export interface NavEntry {
  group: NavGroup;
  page: NavPage;
}
