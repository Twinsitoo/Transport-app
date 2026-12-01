export const ROLES = ["admin", "exploitant", "chauffeur", "commercial_vo"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrateur",
  exploitant: "Exploitant",
  chauffeur: "Chauffeur",
  commercial_vo: "Commercial VO",
};

/** Page d'accueil selon le rôle. */
export const ROLE_HOME: Record<Role, string> = {
  admin: "/dashboard",
  exploitant: "/dashboard",
  commercial_vo: "/dashboard",
  chauffeur: "/chauffeur",
};

export function hasRole(role: Role | null | undefined, allowed: readonly Role[]): boolean {
  return !!role && (role === "admin" || allowed.includes(role));
}
