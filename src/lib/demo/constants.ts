import type { Role } from "@/lib/auth/roles";

/** Cookie mémorisant la personne simulée en mode démo (id de profil, ou rôle). */
export const DEMO_ROLE_COOKIE = "demo_role";

const demoProfileId = (n: number) => `00000000-0000-4000-8000-${(2_000_000 + n).toString(16).padStart(12, "0")}`;

/** Équipe de démonstration (mêmes identifiants que le jeu de données). */
export const DEMO_PEOPLE: { profileId: string; name: string; role: Role }[] = [
  { profileId: demoProfileId(1), name: "Kevin", role: "admin" },
  { profileId: demoProfileId(4), name: "Elodie", role: "chauffeur" },
  { profileId: demoProfileId(5), name: "Andy", role: "chauffeur" },
];
