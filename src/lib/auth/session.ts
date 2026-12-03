import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { DEMO_ROLE_COOKIE } from "@/lib/demo/constants";
import { getDemoDataset } from "@/lib/demo/store";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { hasRole, ROLE_HOME, ROLES, type Role } from "./roles";
import { rolesForPath } from "./route-access";

export type SessionUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  companyId: string;
  companyName: string;
};

/**
 * Utilisateur connecté (lecture unique par requête grâce à React.cache).
 * Retourne null si personne n'est connecté.
 * Redirige vers la déconnexion si le compte est désactivé ou sans profil.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  if (!isSupabaseConfigured) return getDemoUser();
  const supabase = await createClient();

  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, company_id, is_active, companies(name)")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    console.error("Accès refusé", {
      user: userId,
      profile: profile ? "inactif" : "introuvable",
      error: error ? { code: error.code, message: error.message } : null,
    });
    redirect("/auth/signout?reason=inactive");
  }

  const company = profile.companies as unknown as { name: string } | null;
  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name || profile.email,
    role: profile.role as Role,
    companyId: profile.company_id,
    companyName: company?.name ?? "",
  };
});

/** Mode démo : personne simulée via le cookie demo_role (id de profil ou rôle ; le patron par défaut). */
async function getDemoUser(): Promise<SessionUser> {
  const store = await cookies();
  const raw = store.get(DEMO_ROLE_COOKIE)?.value;
  const { profiles, company } = await getDemoDataset();
  const profile =
    profiles.find((p) => p.id === raw) ??
    (raw && ROLES.includes(raw as Role) ? profiles.find((p) => p.role === raw) : undefined) ??
    profiles.find((p) => p.role === "admin") ??
    profiles[0];
  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role as Role,
    companyId: company.id,
    companyName: company.name,
  };
}

/** Exige une session ; sinon redirige vers /login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Exige l'un des rôles (l'admin passe toujours) ; sinon renvoie vers l'accueil du rôle. */
export async function requireRole(roles: readonly Role[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!hasRole(user.role, roles)) redirect(ROLE_HOME[user.role]);
  return user;
}

/** Contrôle d'accès d'une page à partir de la configuration de navigation. */
export async function requireRoute(pathname: string): Promise<SessionUser> {
  return requireRole(rolesForPath(pathname));
}
