"use client";

import { DAMAGE_ZONES } from "@/lib/driver/labels";
import { cn } from "@/lib/utils";

/** Schéma du véhicule vu de dessus : toucher une zone pour y déclarer un dommage. */
export function DamageDiagram({
  counts,
  selected,
  onSelect,
}: {
  counts: Record<string, number>;
  selected: string | null;
  onSelect: (zone: string) => void;
}) {
  const zones = DAMAGE_ZONES.filter((z) => z.w > 0);
  const extra = DAMAGE_ZONES.filter((z) => z.w === 0);
  return (
    <div className="flex items-start gap-4">
      <svg viewBox="-6 -8 132 256" className="h-72 w-auto shrink-0" role="group" aria-label="Schéma du véhicule">
        {/* Carrosserie */}
        <rect x="2" y="0" width="116" height="240" rx="30" className="fill-foreground/[0.04] stroke-foreground/25" strokeWidth="1.5" />
        {/* Rétroviseurs */}
        <rect x="-5" y="74" width="8" height="12" rx="3" className="fill-foreground/10" />
        <rect x="117" y="74" width="8" height="12" rx="3" className="fill-foreground/10" />
        <text x="60" y="-1" textAnchor="middle" className="fill-muted-foreground text-[7px]">
          AVANT
        </text>
        {zones.map((z) => {
          const n = counts[z.id] ?? 0;
          const isSel = selected === z.id;
          return (
            <g key={z.id} onClick={() => onSelect(z.id)} className="cursor-pointer">
              <title>{z.label}</title>
              <rect
                x={z.x}
                y={z.y}
                width={z.w}
                height={z.h}
                rx="5"
                className={cn(
                  "transition-colors",
                  n > 0 ? "fill-danger/35 stroke-danger" : "fill-transparent stroke-foreground/20 hover:fill-transport/15",
                  isSel && "fill-transport/30 stroke-transport",
                )}
                strokeWidth={isSel ? 2 : 1}
              />
              {n > 0 && (
                <>
                  <circle cx={z.x + z.w / 2} cy={z.y + z.h / 2} r="7" className="fill-danger" />
                  <text x={z.x + z.w / 2} y={z.y + z.h / 2 + 3} textAnchor="middle" className="fill-white text-[9px] font-bold">
                    {n}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
      <div className="flex flex-col gap-2 pt-2 text-sm">
        <p className="text-xs text-muted-foreground">Touchez la zone abîmée sur le schéma.</p>
        {extra.map((z) => (
          <button
            key={z.id}
            type="button"
            onClick={() => onSelect(z.id)}
            className={cn(
              "rounded-xl border px-3 py-2 text-left transition-colors",
              selected === z.id ? "border-transport bg-transport/15" : "border-border bg-foreground/[0.03]",
              (counts[z.id] ?? 0) > 0 && "border-danger/60",
            )}
          >
            {z.label}
            {(counts[z.id] ?? 0) > 0 && <span className="ml-1.5 font-semibold text-danger">({counts[z.id]})</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
