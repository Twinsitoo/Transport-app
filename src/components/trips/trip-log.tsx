import { ArrowRight, CalendarRange, ChevronLeft, ChevronRight, Fuel, Receipt } from "lucide-react";
import Link from "next/link";
import { GlassCard } from "@/components/glass";
import type { LogDriver, TripRow } from "@/lib/data/trips";
import { dayLabel, euro, liters, monthLabel, shiftMonth, shortDate, sum } from "@/lib/trips/format";
import { cn } from "@/lib/utils";

/** Pastille de couleur + nom du conducteur. */
export function DriverChip({ name, color, className }: { name: string; color: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", className)}>
      <span className="size-2.5 shrink-0 rounded-full ring-2 ring-background" style={{ background: color }} />
      {name}
    </span>
  );
}

/** Navigation mois précédent / suivant. */
export function MonthNav({ month, href, current }: { month: string; href: (m: string) => string; current: string }) {
  const next = shiftMonth(month, 1);
  const btn = "grid size-9 place-items-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground";
  return (
    <div className="glass inline-flex items-center gap-1 rounded-2xl p-1">
      <Link href={href(shiftMonth(month, -1))} className={btn} aria-label="Mois précédent">
        <ChevronLeft className="size-4" />
      </Link>
      <span className="min-w-36 text-center text-sm font-semibold">{monthLabel(month)}</span>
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

function TripLine({ t, base, showDriver }: { t: TripRow; base: string; showDriver: boolean }) {
  return (
    <Link
      href={`${base}/${t.id}`}
      className="group flex items-start gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-foreground/[0.04]"
    >
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm font-semibold">
          <span className="truncate">{t.departure}</span>
          <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate">{t.destination}</span>
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          <span className="font-mono font-medium text-foreground/80">{t.vehicle_plate}</span> · {t.vehicle_model}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          {showDriver && <DriverChip name={t.driver_name} color={t.driver_color} />}
          {t.end_date && (
            <span className="inline-flex items-center gap-1">
              <CalendarRange className="size-3" /> {shortDate(t.start_date)} → {shortDate(t.end_date)}
            </span>
          )}
          <span className={cn("inline-flex items-center gap-1", t.tickets.length === 0 && "text-vo")}>
            <Receipt className="size-3" />
            {t.tickets.length === 0 ? "Aucun ticket" : `${t.tickets.length} ticket${t.tickets.length > 1 ? "s" : ""}`}
          </span>
          {t.liters_total > 0 && (
            <span className="inline-flex items-center gap-1">
              <Fuel className="size-3" /> {liters(t.liters_total)}
            </span>
          )}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-semibold tabular-nums">{euro(t.total)}</p>
        <p className="text-[10px] tracking-wide text-muted-foreground uppercase">Total trajet</p>
      </div>
    </Link>
  );
}

/** Trajets regroupés par jour (le plus récent en haut), avec le total de chaque jour. */
function Days({ trips, base, showDriver }: { trips: TripRow[]; base: string; showDriver: boolean }) {
  const days = new Map<string, TripRow[]>();
  for (const t of trips) days.set(t.start_date, [...(days.get(t.start_date) ?? []), t]);
  return (
    <div className="space-y-3">
      {[...days].map(([day, list]) => (
        <GlassCard key={day} flush className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-foreground/[0.03] px-4 py-2.5">
            <h3 className="text-sm font-semibold">{dayLabel(day)}</h3>
            <p className="text-xs text-muted-foreground">
              Total du jour{" "}
              <span className="ml-1 font-semibold text-foreground tabular-nums">{euro(sum(list.map((t) => t.total)))}</span>
            </p>
          </div>
          <div className="divide-y divide-border/50 p-1">
            {list.map((t) => (
              <TripLine key={t.id} t={t} base={base} showDriver={showDriver} />
            ))}
          </div>
        </GlassCard>
      ))}
    </div>
  );
}

export function MonthTotal({ trips, month, label }: { trips: TripRow[]; month: string; label?: string }) {
  const tickets = trips.reduce((n, t) => n + t.tickets.length, 0);
  return (
    <GlassCard className="border-transport/40 bg-transport/[0.07] p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-transport uppercase">Total du mois</p>
          <p className="text-sm text-muted-foreground">
            {label ? `${label} · ` : ""}
            {monthLabel(month)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {trips.length} trajet{trips.length > 1 ? "s" : ""} · {tickets} ticket{tickets > 1 ? "s" : ""} ·{" "}
            {liters(sum(trips.map((t) => t.liters_total)))}
          </p>
        </div>
        <p className="text-3xl font-bold tracking-tight tabular-nums">{euro(sum(trips.map((t) => t.total)))}</p>
      </div>
    </GlassCard>
  );
}

/**
 * Journal du mois. Avec plusieurs conducteurs, chacun a sa propre section
 * (ses jours, ses totaux) pour que rien ne se mélange.
 */
export function TripLog({
  trips,
  month,
  base,
  drivers,
  separateDrivers,
  empty,
}: {
  trips: TripRow[];
  month: string;
  base: string;
  drivers: LogDriver[];
  separateDrivers: boolean;
  empty?: React.ReactNode;
}) {
  if (trips.length === 0)
    return (
      <>
        <GlassCard className="py-12 text-center text-sm text-muted-foreground">{empty ?? "Aucun trajet ce mois-ci."}</GlassCard>
        <div className="mt-4">
          <MonthTotal trips={trips} month={month} />
        </div>
      </>
    );

  if (!separateDrivers)
    return (
      <div className="space-y-4">
        <Days trips={trips} base={base} showDriver={false} />
        <MonthTotal trips={trips} month={month} label={drivers.length === 1 ? drivers[0].name : undefined} />
      </div>
    );

  const groups = drivers.map((d) => ({ d, list: trips.filter((t) => t.driver_id === d.id) })).filter((g) => g.list.length);
  return (
    <div className="space-y-8">
      {groups.map(({ d, list }) => (
        <section key={d.id} className="space-y-3">
          <div className="flex items-center justify-between gap-3 border-b-2 pb-2" style={{ borderColor: d.color }}>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <span className="size-3 rounded-full" style={{ background: d.color }} /> {d.name}
            </h2>
            <p className="text-sm text-muted-foreground">
              {list.length} trajet{list.length > 1 ? "s" : ""} ·{" "}
              <span className="font-semibold text-foreground tabular-nums">{euro(sum(list.map((t) => t.total)))}</span>
            </p>
          </div>
          <Days trips={list} base={base} showDriver={false} />
          <MonthTotal trips={list} month={month} label={d.name} />
        </section>
      ))}
      <MonthTotal trips={trips} month={month} label="Tous les conducteurs" />
    </div>
  );
}
