"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export type TabDef = { id: string; label: string; count?: number; content: React.ReactNode };

/** Onglets de la fiche véhicule (contenu rendu côté serveur, simplement affiché/masqué). */
export function VehicleTabs({ tabs, initial }: { tabs: TabDef[]; initial?: string }) {
  const [active, setActive] = useState(initial && tabs.some((t) => t.id === initial) ? initial : tabs[0]?.id);
  return (
    <div>
      <div role="tablist" aria-label="Sections de la fiche" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-foreground/[0.04] p-1 ring-1 ring-border">
        {tabs.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            role="tab"
            type="button"
            aria-selected={active === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setActive(t.id)}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors",
              active === t.id ? "bg-background/80 text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
            {t.count !== undefined && <span className="rounded-full bg-foreground/[0.08] px-1.5 text-xs tabular-nums">{t.count}</span>}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} id={`panel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`} hidden={active !== t.id}>
          {t.content}
        </div>
      ))}
    </div>
  );
}
