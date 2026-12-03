import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { ShellSkeleton } from "@/components/layout/shell-skeleton";
import { requireUser } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/demo/store";

/** La session est lue derrière un <Suspense> : le squelette s'affiche instantanément. */
async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell
      user={{ id: user.id, fullName: user.fullName, email: user.email, role: user.role, companyName: user.companyName }}
      demo={isDemoMode}
    >
      {children}
    </AppShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
