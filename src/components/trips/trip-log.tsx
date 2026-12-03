import { ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { LogDriver, TripRow } from "@/lib/data/trips";
import { dayLabel, euro, liters, monthLabel, placeShort, shiftMonth, shortDate, sum, ticketMismatch } from "@/lib/trips/format";
import { cn } from "@/lib/utils";

/** Initiale du conducteur sur sa couleur : repère visuel constant d'une personne. */
export function DriverAvatar({ name, color, size = "md" }: { name: string; color: string; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-semibold text-white",
        size === "sm" && "size-6 text-[11px]",
        size === "md" && "size-8 text-sm",
        size === "lg" && "size-11 text-lg",
      )}
      style={{ background: color }}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

/** Pastille de couleur + nom du conducteur. */
export function DriverChip({ name, color, className }: { name: string; color: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", className)}>
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />
      {name}
    </span>
  );
}

/** Navigation mois précédent / suivant. */
export function MonthNav({ month, href, current }: { month: string; href: (m: string) => string; current: string }) {
  const next = shiftMonth(month, 1);
  const btn = "grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground";
  return (
    <div className="inline-flex h-11 items-center gap-1 rounded-xl border bg-card px-1">
      <Link href={href(shiftMonth(month, -1))} className={btn} aria-label="Mois précédent">
        <ChevronLeft className="size-4" />
      </Link>
      <span className="min-w-32 text-center text-sm font-medium">{monthLabel(month)}</span>
      {next <= current ? (
        <Link href={href(next)} className={btn} aria-label="Mois suivant">
          <ChevronRight className="size-4" />
        </Link>
      ) : (
        <span className={cn(btn, "pointer-events-none opacity-30")} aria-hidden>
          <ChevronRight className="size-4" />
        </span>
      )}
    </div>
  );
}

function TripLine({ t, base }: { t: TripRow; base: string }) {
  const n = t.tickets.length;
  const toCheck = t.tickets.filter(ticketMismatch).length;
  return (
    <Link href={`${base}/${t.id}`} className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-accent/60">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {placeShort(t.departure)} → {placeShort(t.destination)}
          {t.end_date && <span className="ml-2 text-xs font-normal text-muted-foreground">jusqu&apos;au {shortDate(t.end_date)}</span>}
          {t.completed_at === null && (
            <span className="ml-2 rounded-full bg-vo/15 px-2 py-0.5 text-[11px] font-medium text-vo">À compléter</span>
          )}
          {toCheck > 0 && (
            <span
              title="Le montant saisi ne correspond pas à celui lu sur le ticket"
              className="ml-2 inline-flex items-center gap-1 rounded-full bg-vo/15 px-2 py-0.5 text-[11px] font-medium text-vo"
            >
              <TriangleAlert className="size-3" /> À vérifier
            </span>
          )}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {t.vehicle_plate ? (
            <>
              <span className="font-mono">{t.vehicle_plate}</span> · {t.vehicle_model}
            </>
          ) : (
            "Véhicule à renseigner"
          )}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-semibold tabular-nums">{euro(t.total)}</p>
        <p className={cn("text-xs", n === 0 ? "text-vo" : "text-muted-foreground")}>
          {n === 0 ? "sans ticket" : `${n} ticket${n > 1 ? "s" : ""}`}
        </p>
      </div>
    </Link>
  );
}

/** Trajets regroupés par jour (le plus récent en haut), avec le total de chaque jour. */
function Days({ trips, base }: { trips: TripRow[]; base: string }) {
  const days = new Map<string, TripRow[]>();
  for (const t of trips) days.set(t.start_date, [...(days.get(t.start_date) ?? []), t]);
  return (
    <div className="space-y-3">
      {[...days].map(([day, list]) => (
        <section key={day} className="overflow-hidden rounded-xl border bg-card">
          <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
            <h3 className="text-xs font-medium text-muted-foreground">{dayLabel(day)}</h3>
            <p className="text-xs text-muted-foreground">
              Total du jour <span className="ml-1 font-semibold text-foreground tabular-nums">{euro(sum(list.map((t) => t.total)))}</span>
            </p>
          </div>
          <div className="divide-y">
            {list.map((t) => (
              <TripLine key={t.id} t={t} base={base} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function MonthTotal({ trips, month, label }: { trips: TripRow[]; month: string; label?: string }) {
  const tickets = trips.reduce((n, t) => n + t.tickets.length, 0);
  return (
    <div className="block-ares chamfer relative overflow-hidden rounded-xl p-4 pl-5">
      <span aria-hidden className="stripes-ares absolute inset-y-0 right-0 w-2/5" />
      <div className="relative flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">
            Total du mois{label ? ` · ${label}` : ""} · {monthLabel(month)}
          </p>
          <p className="mt-0.5 text-xs text-white/85">
            {trips.length} trajet{trips.length > 1 ? "s" : ""} · {tickets} ticket{tickets > 1 ? "s" : ""} ·{" "}
            {liters(sum(trips.map((t) => t.liters_total)))}
          </p>
        </div>
        <p className="text-3xl font-bold tracking-tight tabular-nums">{euro(sum(trips.map((t) => t.total)))}</p>
      </div>
    </div>
  );
}

/** Journal du mois d'UN conducteur : jours, totaux du jour, total du mois en bas. */
export function TripLog({
  trips,
  month,
  base,
  driver,
  empty,
}: {
  trips: TripRow[];
  month: string;
  base: string;
  driver: LogDriver;
  empty?: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      {trips.length === 0 ? (
        <div className="rounded-xl border border-dashed py-12 text-center text-sm text-muted-foreground">
          {empty ?? "Aucun trajet ce mois-ci."}
        </div>
      ) : (
        <Days trips={trips} base={base} />
      )}
      <MonthTotal trips={trips} month={month} label={driver.name} />
    </div>
  );
}
