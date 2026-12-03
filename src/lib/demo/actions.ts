"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ROLE_HOME } from "@/lib/auth/roles";
import { DEMO_PEOPLE, DEMO_ROLE_COOKIE } from "./constants";
import { isDemoMode } from "./store";

/** Mode démo uniquement : visiter l'app en tant que Kevin, Elodie ou Andy. */
export async function setDemoPerson(profileId: string) {
  const person = DEMO_PEOPLE.find((p) => p.profileId === profileId);
  if (!isDemoMode || !person) return;
  (await cookies()).set(DEMO_ROLE_COOKIE, profileId, { path: "/", sameSite: "lax", httpOnly: true });
  redirect(ROLE_HOME[person.role]);
}
