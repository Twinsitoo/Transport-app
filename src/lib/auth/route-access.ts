import { NAV_GROUPS } from "@/components/layout/nav-config";
import type { Role } from "./roles";

/**
 * Rôles autorisés pour un chemin, déduits de la navigation
 * (source unique de vérité : nav-config.ts). L'admin a toujours accès.
 */
export function rolesForPath(pathname: string): readonly Role[] {
  let best: { href: string; roles: readonly Role[] } | null = null;
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      const match = pathname === item.href || pathname.startsWith(`${item.href}/`);
      if (match && (!best || item.href.length > best.href.length)) best = item;
    }
  }
  // Chemin inconnu de la navigation : réservé à l'admin par défaut.
  return best?.roles ?? [];
}
