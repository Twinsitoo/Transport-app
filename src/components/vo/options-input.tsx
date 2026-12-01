"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { inputClass } from "@/components/forms/field";

const SUGGESTIONS = [
  "Climatisation automatique",
  "GPS",
  "Caméra de recul",
  "Radar de recul",
  "Apple CarPlay / Android Auto",
  "Régulateur de vitesse",
  "Sièges chauffants",
  "Toit panoramique",
  "Jantes alliage",
  "Feux LED",
  "Accès sans clé",
  "Attelage",
];

/** Saisie des options/équipements sous forme d'étiquettes. */
export function OptionsInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = (o: string) => {
    const t = o.trim();
    if (t && !value.some((v) => v.toLowerCase() === t.toLowerCase())) onChange([...value, t]);
    setDraft("");
  };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {value.map((o) => (
          <span key={o} className="inline-flex items-center gap-1 rounded-full bg-vo/12 py-1 pr-1 pl-2.5 text-xs text-foreground ring-1 ring-vo/25">
            {o}
            <button type="button" aria-label={`Retirer ${o}`} onClick={() => onChange(value.filter((x) => x !== o))} className="grid size-4 place-items-center rounded-full hover:bg-foreground/10">
              <X className="size-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          className={inputClass}
          value={draft}
          placeholder="Ajouter un équipement puis Entrée"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(draft);
            }
          }}
        />
        <button type="button" onClick={() => add(draft)} className="grid size-10 shrink-0 place-items-center rounded-xl border border-border hover:bg-accent" aria-label="Ajouter">
          <Plus className="size-4" />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {SUGGESTIONS.filter((s) => !value.includes(s)).slice(0, 8).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => add(s)}
            className={cn("rounded-full px-2 py-0.5 text-[11px] text-muted-foreground ring-1 ring-border hover:bg-accent hover:text-foreground")}
          >
            + {s}
          </button>
        ))}
      </div>
    </div>
  );
}
