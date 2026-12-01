"use client";

import { Car, Truck, UserRound, type LucideIcon } from "lucide-react";
import type { TransportType } from "@/lib/data/types";
import { TRANSPORT_TYPE_LABELS } from "@/lib/pricing";
import { cn } from "@/lib/utils";

const OPTIONS: { value: TransportType; icon: LucideIcon; hint: string }[] = [
  { value: "porte_voitures", icon: Truck, hint: "Jusqu'à 8 véhicules" },
  { value: "plateau", icon: Car, hint: "1 véhicule, non roulant possible" },
  { value: "chauffeur", icon: UserRound, hint: "Un chauffeur conduit le véhicule" },
];

/** Choix du type de transport en cartes. */
export function TransportTypePicker({
  value,
  onChange,
}: {
  value: TransportType;
  onChange: (v: TransportType) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Type de transport" className="grid gap-2 sm:grid-cols-3">
      {OPTIONS.map(({ value: v, icon: Icon, hint }) => {
        const active = v === value;
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(v)}
            className={cn(
              "flex items-start gap-3 rounded-xl border p-3 text-left transition-all",
              active
                ? "border-transport/60 bg-transport/10 shadow-[0_8px_24px_-12px_var(--transport)]"
                : "border-border bg-foreground/[0.03] hover:border-foreground/20",
            )}
          >
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-lg",
                active ? "bg-transport/20 text-transport" : "bg-foreground/[0.06] text-muted-foreground",
              )}
            >
              <Icon className="size-4.5" />
            </span>
            <span>
              <span className="block text-sm font-medium">{TRANSPORT_TYPE_LABELS[v]}</span>
              <span className="block text-xs text-muted-foreground">{hint}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
