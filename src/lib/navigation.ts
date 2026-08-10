import {
  Box,
  Boxes,
  Cpu,
  Database,
  Layers,
  LayoutDashboard,
  Server,
} from "$icons";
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
    title: "Overview",
    items: [{ label: "Dashboard", href: "/", icon: LayoutDashboard }],
  },
  {
    title: "Cluster",
    items: [
      {
        label: "Namespaces",
        href: "/namespaces",
        icon: Boxes,
        matches: ["/ns"],
      },
      { label: "Nodes", href: "/nodes", icon: Server },
    ],
  },
  {
    title: "Workloads",
    items: [
      { label: "Deployments", href: "/deployments", icon: Layers },
      { label: "Stateful Sets", href: "/statefulsets", icon: Database },
      { label: "Daemon Sets", href: "/daemonsets", icon: Cpu },
      { label: "Pods", href: "/pods", icon: Box },
    ],
  },
];

export function isActive(pathname: string, item: NavItem): boolean {
  if (pathname === item.href) return true;
  return (item.matches ?? []).some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
