import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { hasRole, ROLE_HOME, type Role } from "./roles";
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
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();

  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, company_id, is_active, companies(name)")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || !profile.is_active) {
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
