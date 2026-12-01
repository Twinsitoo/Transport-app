"use client";

import { formatEuro } from "@/lib/format";

export type TooltipRow = { label: string; value: string; color?: string };

/** Infobulle en verre commune à tous les graphiques. */
export function GlassTooltip({ title, rows, footer }: { title: string; rows: TooltipRow[]; footer?: string }) {
  return (
    <div className="glass-strong min-w-44 rounded-xl px-3 py-2 text-xs shadow-xl">
      <p className="mb-1.5 font-semibold text-foreground">{title}</p>
      <ul className="space-y-1">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              {r.color && <span className="size-2 rounded-full" style={{ background: r.color }} />}
              {r.label}
            </span>
            <span className="font-medium text-foreground tabular-nums">{r.value}</span>
          </li>
        ))}
      </ul>
      {footer && <p className="mt-1.5 border-t border-border pt-1.5 text-muted-foreground">{footer}</p>}
    </div>
  );
}

/** Format court pour les axes : 45 k€ */
export function euroShort(v: number) {
  if (Math.abs(v) >= 1000) return `${Math.round(v / 1000).toLocaleString("fr-FR")} k€`;
  return formatEuro(v);
}

/** Légende HTML (identité jamais portée par la couleur seule). */
export function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: i.color }} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
