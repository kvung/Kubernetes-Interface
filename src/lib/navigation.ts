import { Box, Boxes } from "$icons";
import type { Component } from "svelte";

export type NavItem = {
  label: string;
  href: string;
  icon: Component;
  matches?: string[];
};

export type NavSection = {
  title: string;
  items: NavItem[];
};

export const NAV_SECTIONS: NavSection[] = [
  {
    title: "Cluster",
    items: [{ label: "Namespaces", href: "/", icon: Boxes, matches: ["/ns"] }],
  },
  {
    title: "Workloads",
    items: [{ label: "Pods", href: "/pods", icon: Box }],
  },
];

export function isActive(pathname: string, item: NavItem): boolean {
  if (pathname === item.href) return true;
  return (item.matches ?? []).some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
