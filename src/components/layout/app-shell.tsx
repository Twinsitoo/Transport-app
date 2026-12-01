import type { Role } from "@/lib/auth/roles";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import type { CurrentUser } from "./user-menu";

/** Structure de l'espace connecté : sidebar en verre + barre supérieure + contenu. */
export function AppShell({
  user,
  demo = false,
  children,
}: {
  user: CurrentUser;
  demo?: boolean;
  children: React.ReactNode;
}) {
  const role: Role = user.role;
  return (
    <div className="flex min-h-dvh">
      <Sidebar role={role} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar user={user} role={role} demo={demo} />
        <main className="flex-1 px-3 pt-6 pb-10 sm:px-5 md:pr-3 md:pl-2 lg:px-6">
          <div className="mx-auto w-full max-w-[1600px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
