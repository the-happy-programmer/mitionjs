export interface NavPage {
  title: string;
  href: string;
}

export interface NavGroup {
  title: string;
  pages: NavPage[];
}
