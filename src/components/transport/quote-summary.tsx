"use client";

import { Clock, Loader2, Route as RouteIcon } from "lucide-react";
import type { EstimateResult } from "@/lib/transport/actions";
import { formatEuro } from "@/lib/format";

/** Récapitulatif du prix calculé (estimation en direct). */
export function QuoteSummary({ estimate, loading }: { estimate: EstimateResult | null; loading: boolean }) {
  if (!estimate) {
    return (
      <div className="py-8 text-center text-sm text-muted-foreground">
        {loading ? (
          <Loader2 className="mx-auto size-5 animate-spin" />
        ) : (
          "Renseignez les deux adresses pour obtenir le prix."
        )}
      </div>
    );
  }
  if (!estimate.ok) {
    return <p className="rounded-xl bg-vo/10 p-3 text-sm text-vo ring-1 ring-vo/25">{estimate.error}</p>;
  }
  const { route, quote } = estimate;
  const hours = Math.floor(route.durationMin / 60);
  const min = route.durationMin % 60;
  return (
    <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-foreground/[0.04] p-3">
          <RouteIcon className="mb-1 size-4 text-transport" />
          <p className="font-semibold tabular-nums">{route.distanceKm.toLocaleString("fr-FR")} km</p>
          <p className="text-xs text-muted-foreground">
            {route.source === "openrouteservice" ? "itinéraire routier" : "distance estimée"}
          </p>
        </div>
        <div className="rounded-xl bg-foreground/[0.04] p-3">
          <Clock className="mb-1 size-4 text-transport" />
          <p className="font-semibold tabular-nums">
            {hours > 0 ? `${hours} h ${String(min).padStart(2, "0")}` : `${min} min`}
          </p>
          <p className="text-xs text-muted-foreground">temps de trajet</p>
        </div>
      </div>
      <ul className="mt-4 space-y-1.5 text-sm">
        {quote.lines.map((l) => (
          <li key={l.label} className="flex justify-between gap-3">
            <span className="text-muted-foreground">{l.label}</span>
            <span className="shrink-0 tabular-nums">{formatEuro(l.amount, true)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 space-y-1 border-t border-border pt-3">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-muted-foreground">Total HT</span>
          <span className="text-2xl font-bold tabular-nums">{formatEuro(quote.priceHt)}</span>
        </div>
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>TVA {quote.vatRate} %</span>
          <span className="tabular-nums">{formatEuro(quote.priceTtc, true)} TTC</span>
        </div>
      </div>
    </div>
  );
}
