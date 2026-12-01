"use client";

import { FlaskConical } from "lucide-react";
import { useTransition } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/auth/roles";
import { setDemoRole } from "@/lib/demo/actions";
import { cn } from "@/lib/utils";

/** Badge « Mode démo » : permet de visiter l'app avec chaque rôle. */
export function DemoBadge({ role }: { role: Role }) {
  const [pending, startTransition] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-full bg-vo/12 px-3 text-xs font-semibold text-vo ring-1 ring-vo/30 transition-colors outline-none hover:bg-vo/20 focus-visible:ring-2",
          pending && "opacity-60",
        )}
      >
        <FlaskConical className="size-3.5" />
        <span className="hidden sm:inline">Mode démo</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 backdrop-blur-xl">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            Données d&apos;exemple, rien n&apos;est enregistré. Voir l&apos;app en tant que :
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={role}
          onValueChange={(value) => startTransition(() => setDemoRole(value as Role))}
        >
          {ROLES.map((r) => (
            <DropdownMenuRadioItem key={r} value={r}>
              {ROLE_LABELS[r]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
