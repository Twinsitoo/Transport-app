import { ArrowRight, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/layout/shell-skeleton";
import { DriverAvatar } from "@/components/trips/trip-log";
import { requireRoute } from "@/lib/auth/session";
import { getLogContext, listTrips, type TripRow } from "@/lib/data/trips";
import { euro, liters, monthKey, monthLabel, placeShort, shiftMonth, sum, todayKey } from "@/lib/trips/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Tableau de bord" };

const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? "s" : ""}`;

/** Tableau de bord du patron : un bloc par conducteur, rien de mélangé. */
async function Dashboard() {
  await requireRoute("/dashboard");
  await connection();
  const now = new Date();
  const month = monthKey(now);
  const today = todayKey(now);
  const [ctx, trips, previous] = await Promise.all([getLogContext(), listTrips({ month }), listTrips({ month: shiftMonth(month, -1) })]);
  const dayOfMonth = Number(today.slice(8, 10));
  const isToday = (t: TripRow) => t.start_date === today || (!!t.end_date && t.start_date <= today && t.end_date >= today);
  const total = sum(trips.map((t) => t.total));
  const prevTotal = sum(previous.filter((t) => Number(t.start_date.slice(8, 10)) <= dayOfMonth).map((t) => t.total));
  const diff = prevTotal > 0 ? Math.round(((total - prevTotal) / prevTotal) * 100) : null;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="block-ares chamfer relative mb-6 overflow-hidden rounded-xl px-6 py-5">
        <span aria-hidden className="stripes-ares absolute inset-y-0 right-0 w-1/3" />
        <p className="relative font-brand text-[10px] tracking-[0.2em] text-white/85 uppercase">Carburant · {monthLabel(month)}</p>
        <div className="relative mt-1 flex flex-wrap items-baseline gap-x-3">
          <h1 className="text-5xl font-bold tracking-tight tabular-nums">{euro(total)}</h1>
          <p className="text-sm text-white/85">
            de carburant ce mois-ci
            {diff !== null && (
              <span className="ml-2">
                ({diff > 0 ? "+" : ""}
                {diff} % vs même période du mois dernier)
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {ctx.drivers.map((d) => {
          const list = trips.filter((t) => t.driver_id === d.id);
          const dayList = list.filter(isToday);
          const missing = list.filter((t) => t.completed_at && t.tickets.length === 0 && t.start_date <= today).length;
          const toComplete = list.filter((t) => t.completed_at === null).length;
          const toCheck = list.flatMap((t) => t.tickets).filter((x) => x.ocr_amount !== null && Math.abs(x.ocr_amount - x.amount_ttc) > 0.01).length;
          const dTotal = sum(list.map((t) => t.total));
          return (
            <section key={d.id} className="chamfer flex flex-col overflow-hidden rounded-xl border bg-card" style={{ borderTop: `3px solid ${d.color}` }}>
              <Link href={`/trajets?conducteur=${d.id}`} className="group flex items-center gap-3 p-4 hover:bg-accent/40">
                <DriverAvatar name={d.name} color={d.color} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{d.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {plural(list.length, "trajet")} · {plural(list.reduce((n, t) => n + t.tickets.length, 0), "ticket")} ·{" "}
                    {liters(sum(list.map((t) => t.liters_total)))}
                  </p>
                </div>
                <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </Link>
              <p className="px-4 pb-4 text-3xl font-semibold tracking-tight tabular-nums">{euro(dTotal)}</p>

              <div className="border-t px-4 py-3">
                <p className="mb-2 text-xs font-medium text-muted-foreground">Aujourd&apos;hui</p>
                {dayList.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucun trajet noté.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {dayList.map((t) => (
                      <li key={t.id}>
                        <Link href={`/trajets/${t.id}`} className="flex items-center justify-between gap-2 text-sm hover:underline">
                          <span className="truncate">
                            {placeShort(t.departure)} → {placeShort(t.destination)}
                          </span>
                          <span className={cn("shrink-0 tabular-nums", t.tickets.length ? "" : "text-vo")}>
                            {t.tickets.length ? euro(t.total) : "sans ticket"}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {(missing > 0 || toCheck > 0 || toComplete > 0) && (
                <Link
                  href={`/trajets?conducteur=${d.id}`}
                  className="mt-auto flex items-center gap-2 border-t px-4 py-2.5 text-xs text-vo hover:bg-accent/40"
                >
                  <TriangleAlert className="size-3.5 shrink-0" />
                  {[
                    toComplete ? plural(toComplete, "trajet") + " à compléter" : null,
                    missing ? plural(missing, "trajet") + " sans ticket" : null, toCheck ? plural(toCheck, "montant") + " à vérifier" : null]
                    .filter(Boolean)
                    .join(" · ")}
                </Link>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}
