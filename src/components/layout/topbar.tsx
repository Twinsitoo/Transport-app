import { Bell, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Role } from "@/lib/auth/roles";
import { BrandMark } from "./brand";
import { DemoBadge } from "./demo-badge";
import { MobileNav } from "./mobile-nav";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu, type CurrentUser } from "./user-menu";

export function Topbar({ user, role, demo = false }: { user: CurrentUser; role: Role; demo?: boolean }) {
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 md:pl-0">
      <div className="glass flex h-14 items-center gap-2 rounded-2xl border-b-2 border-b-primary px-2 sm:px-3">
        <MobileNav role={role} />
        <BrandMark className="h-8 w-11 md:hidden" />

        <label className="relative ml-1 hidden max-w-md flex-1 sm:block">
          <span className="sr-only">Rechercher</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            placeholder="Rechercher un trajet, une immatriculation, un modèle…"
            className="h-9 w-full rounded-xl border border-border bg-foreground/[0.04] pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus:border-ring/60 focus:ring-2 focus:ring-ring/30"
          />
        </label>

        <div className="ml-auto flex items-center gap-1">
          {demo && (
            <div className="mr-1">
              <DemoBadge userId={user.id} />
            </div>
          )}
          <Button variant="ghost" size="icon" className="relative rounded-xl" aria-label="Notifications">
            <Bell className="size-4.5" />
            <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-danger ring-2 ring-background" />
          </Button>
          <ThemeToggle />
          <div className="mx-1 h-6 w-px bg-border" />
          <UserMenu user={user} />
        </div>
      </div>
    </header>
  );
}
