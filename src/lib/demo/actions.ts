"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ROLE_HOME, ROLES, type Role } from "@/lib/auth/roles";
import { DEMO_ROLE_COOKIE } from "./constants";
import { isDemoMode } from "./store";

/** Mode démo uniquement : change le rôle simulé pour visiter l'app sous un autre profil. */
export async function setDemoRole(role: Role) {
  if (!isDemoMode || !ROLES.includes(role)) return;
  (await cookies()).set(DEMO_ROLE_COOKIE, role, { path: "/", sameSite: "lax", httpOnly: true });
  redirect(ROLE_HOME[role]);
}
