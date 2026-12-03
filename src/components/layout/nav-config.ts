import { LayoutDashboard, Route, Settings, type LucideIcon } from "lucide-react";
import type { Role } from "@/lib/auth/roles";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Rôles autorisés (l'admin voit tout). */
  roles: readonly Role[];
  accent?: "transport" | "vo";
};

export type NavGroup = { label: string; items: NavItem[] };

/**
 * Menu recentré sur le journal des trajets et les tickets carburant.
 * Les modules transport, VO et facturation restent dans le code (accessibles
 * au patron par leur adresse) mais ne sont plus proposés dans le menu.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Pilotage",
    items: [{ label: "Tableau de bord", href: "/dashboard", icon: LayoutDashboard, roles: ["exploitant"] }],
  },
  {
    label: "Activité",
    items: [{ label: "Trajets & carburant", href: "/trajets", icon: Route, roles: ["exploitant"], accent: "transport" }],
  },
  {
    label: "Gestion",
    items: [{ label: "Paramètres", href: "/parametres", icon: Settings, roles: [] }],
  },
];

/** Filtre la navigation selon le rôle (l'admin voit tout). */
export function navForRole(role: Role): NavGroup[] {
  return NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => role === "admin" || i.roles.includes(role)),
  })).filter((g) => g.items.length > 0);
}

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
