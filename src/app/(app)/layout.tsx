import { AppShell } from "@/components/layout/app-shell";
import type { CurrentUser } from "@/components/layout/user-menu";

// Utilisateur de démonstration : remplacé par la session Supabase au module « Auth et rôles ».
const DEMO_USER: CurrentUser = {
  fullName: "Admin Démo",
  email: "admin@demo.fr",
  role: "admin",
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell user={DEMO_USER}>{children}</AppShell>;
}
