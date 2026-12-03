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
import { ROLE_LABELS } from "@/lib/auth/roles";
import { setDemoPerson } from "@/lib/demo/actions";
import { DEMO_PEOPLE } from "@/lib/demo/constants";
import { cn } from "@/lib/utils";

/** Badge « Mode démo » : visiter l'app en tant que Kevin, Elodie ou Andy. */
export function DemoBadge({ userId }: { userId?: string }) {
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
            Données d&apos;exemple, rien n&apos;est conservé. Voir l&apos;app en tant que :
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={userId ?? ""} onValueChange={(value) => startTransition(() => setDemoPerson(value))}>
          {DEMO_PEOPLE.map((p) => (
            <DropdownMenuRadioItem key={p.profileId} value={p.profileId}>
              {p.name}
              <span className="ml-auto text-xs text-muted-foreground">{ROLE_LABELS[p.role]}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
