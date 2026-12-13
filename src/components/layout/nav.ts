import { POLICY_PAGES } from "@/config/policies";
import type { Category } from "@/lib/catalog/mappers";

export interface NavLink {
  label: string;
  href: string;
  emphasis?: "sale";
}

/** Primary navigation: audiences first, then live categories, then Sale. */
export function buildPrimaryNav(categories: Category[]): NavLink[] {
  return [
    { label: "New In", href: "/new-arrivals" },
    { label: "Men", href: "/collections/men" },
    { label: "Women", href: "/collections/women" },
    ...categories.map((c) => ({ label: c.name, href: `/collections/${c.slug}` })),
    { label: "Sale", href: "/sale", emphasis: "sale" as const },
  ];
}

export const HELP_LINKS: NavLink[] = [
  { label: "Track your order", href: "/track" },
  { label: "Size guide", href: "/size-guide" },
  { label: "Contact us", href: "/contact" },
];

/** Every policy page, in the footer's "Policies" column. */
export const POLICY_LINKS: NavLink[] = POLICY_PAGES.map((p) => ({ label: p.title, href: p.path }));

export const LEGAL_LINKS: NavLink[] = [
  { label: "Privacy policy", href: "/privacy" },
  { label: "Terms & conditions", href: "/terms" },
];
