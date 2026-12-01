import {
  CalendarDays,
  CarFront,
  Factory,
  IdCard,
  Inbox,
  LayoutDashboard,
  Receipt,
  Route,
  Settings,
  Truck,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";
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

const ALL: readonly Role[] = ["admin", "exploitant", "commercial_vo"];

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Pilotage",
    items: [{ label: "Tableau de bord", href: "/dashboard", icon: LayoutDashboard, roles: ALL }],
  },
  {
    label: "Transport",
    items: [
      { label: "Demandes", href: "/transport/demandes", icon: Inbox, roles: ["exploitant"], accent: "transport" },
      { label: "Missions", href: "/transport/missions", icon: Route, roles: ["exploitant"], accent: "transport" },
      { label: "Planning", href: "/planning", icon: CalendarDays, roles: ["exploitant"], accent: "transport" },
    ],
  },
  {
    label: "Véhicules d'occasion",
    items: [{ label: "Stock VO", href: "/vehicules", icon: CarFront, roles: ["commercial_vo"], accent: "vo" }],
  },
  {
    label: "Relations",
    items: [
      { label: "Clients", href: "/clients", icon: Users, roles: ALL },
      { label: "Fournisseurs", href: "/fournisseurs", icon: Factory, roles: ["commercial_vo", "exploitant"] },
    ],
  },
  {
    label: "Ressources",
    items: [
      { label: "Flotte", href: "/flotte", icon: Truck, roles: ["exploitant"] },
      { label: "Chauffeurs", href: "/chauffeurs", icon: IdCard, roles: ["exploitant"] },
    ],
  },
  {
    label: "Gestion",
    items: [
      { label: "Facturation", href: "/facturation", icon: Receipt, roles: ["exploitant", "commercial_vo"] },
      { label: "Automatisations", href: "/automatisations", icon: Workflow, roles: [] },
      { label: "Paramètres", href: "/parametres", icon: Settings, roles: [] },
    ],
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
