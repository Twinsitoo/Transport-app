import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { BrandMark } from "@/components/layout/brand";
import { DemoBadge } from "@/components/layout/demo-badge";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import type { SessionUser } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/demo/store";

/** En-tête collant de l'espace chauffeur (mobile). */
export function DriverHeader({ user, title, back }: { user: SessionUser; title: string; back?: string }) {
  return (
    <header className="glass sticky top-3 z-30 flex h-14 items-center gap-2 rounded-2xl border-b-2 border-b-primary px-2.5">
      {back ? (
        <Link
          href={back}
          aria-label="Retour"
          className="grid size-10 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <ChevronLeft className="size-5" />
        </Link>
      ) : (
        <BrandMark className="ml-1 h-8 w-11" />
      )}
      <p className="min-w-0 truncate text-sm font-semibold">{title}</p>
      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        {isDemoMode && <DemoBadge userId={user.id} />}
        <ThemeToggle />
        <UserMenu user={{ id: user.id, fullName: user.fullName, email: user.email, role: user.role, companyName: user.companyName }} />
      </div>
    </header>
  );
}
