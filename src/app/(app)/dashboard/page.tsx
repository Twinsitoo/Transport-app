import { ArrowRight, Droplets, Fuel, Plus, Receipt, Route, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { GlassCard, GlassCardHeader, KpiCard, PageHeader } from "@/components/glass";
import { PageSkeleton } from "@/components/layout/shell-skeleton";
import { DriverChip } from "@/components/trips/trip-log";
import { buttonVariants } from "@/components/ui/button";
import { requireRoute } from "@/lib/auth/session";
import { getLogContext, listTrips } from "@/lib/data/trips";
import { euro, liters, monthKey, monthLabel, shiftMonth, sum, todayKey } from "@/lib/trips/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Tableau de bord" };

/** Tableau de bord du patron : carburant du mois, par conducteur, et trajets du jour. */
async function Dashboard() {
  const user = await requireRoute("/dashboard");
  await connection();
  const now = new Date();
  const month = monthKey(now);
  const today = todayKey(now);
  const [ctx, trips, previous] = await Promise.all([
    getLogContext(),
    listTrips({ month }),
    listTrips({ month: shiftMonth(month, -1) }),
  ]);
  // Comparaison à date égale avec le mois précédent.
  const dayOfMonth = Number(today.slice(8, 10));
  const prevSameDay = previous.filter((t) => Number(t.start_date.slice(8, 10)) <= dayOfMonth);
  const total = sum(trips.map((t) => t.total));
  const prevTotal = sum(prevSameDay.map((t) => t.total));
  const trend = prevTotal > 0 ? Math.round(((total - prevTotal) / prevTotal) * 1000) / 10 : undefined;
  const ticketCount = trips.reduce((n, t) => n + t.tickets.length, 0);
  const todayTrips = trips.filter((t) => t.start_date === today || (t.end_date && t.start_date <= today && t.end_date >= today));
  const missing = trips.filter((t) => t.tickets.length === 0 && t.start_date <= today);
  const toCheck = trips.flatMap((t) =>
    t.tickets.filter((x) => x.ocr_amount !== null && Math.abs(x.ocr_amount - x.amount_ttc) > 0.01).map((x) => ({ t, x })),
  );
  const firstName = user.fullName.split(" ")[0];

  return (
    <>
      <PageHeader
        title={
          <>
            Bonjour, <span className="text-gradient">{firstName}</span>
          </>
        }
        description={`Carburant et trajets · ${monthLabel(month)}`}
        actions={
          <>
            <Link href="/trajets" className={cn(buttonVariants({ variant: "outline" }), "h-9 rounded-xl")}>
              Journal des trajets
            </Link>
            <Link href="/trajets/nouveau" className={cn(buttonVariants(), "h-9 rounded-xl")}>
              <Plus /> Nouveau trajet
            </Link>
          </>
        }
      />

      <section aria-label="Indicateurs du mois" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Carburant du mois"
          value={total}
          format="currency"
          icon={Fuel}
          accent="transport"
          trend={trend}
          trendPositiveIsGood={false}
          hint="vs même période le mois dernier"
        />
        <KpiCard label="Trajets" value={trips.length} icon={Route} accent="violet" hint={`${todayTrips.length} aujourd'hui`} />
        <KpiCard
          label="Tickets scannés"
          value={ticketCount}
          icon={Receipt}
          accent={missing.length ? "vo" : "success"}
          hint={missing.length ? `${missing.length} trajet${missing.length > 1 ? "s" : ""} sans ticket` : "tous les trajets ont un ticket"}
        />
        <KpiCard
          label="Litres"
          value={Math.round(sum(trips.map((t) => t.liters_total)))}
          icon={Droplets}
          accent="success"
          hint={`${ctx.drivers.length} conducteurs`}
        />
      </section>

      {/* Un bloc par conducteur : chacun ses trajets et son total. */}
      <section className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        {ctx.drivers.map((d) => {
          const list = trips.filter((t) => t.driver_id === d.id);
          const dTotal = sum(list.map((t) => t.total));
          const share = total > 0 ? Math.round((dTotal / total) * 100) : 0;
          return (
            <Link key={d.id} href={`/trajets?conducteur=${d.id}`}>
              <GlassCard interactive accent="transport" className="h-full">
                <div className="flex items-center justify-between gap-2">
                  <DriverChip name={d.name} color={d.color} className="text-sm font-semibold" />
                  <ArrowRight className="size-4 text-muted-foreground" />
                </div>
                <p className="mt-3 text-3xl font-bold tracking-tight tabular-nums">{euro(dTotal)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {list.length} trajet{list.length > 1 ? "s" : ""} · {list.reduce((n, t) => n + t.tickets.length, 0)} tickets ·{" "}
                  {liters(sum(list.map((t) => t.liters_total)))}
                </p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/10" aria-label={`${share} % du total`}>
                  <div className="h-full rounded-full" style={{ width: `${share}%`, background: d.color }} />
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">{share} % du carburant du mois</p>
              </GlassCard>
            </Link>
          );
        })}
      </section>

      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <GlassCard className="lg:col-span-2">
          <GlassCardHeader
            title="Trajets du jour"
            description={`${todayTrips.length} trajet${todayTrips.length > 1 ? "s" : ""} noté${todayTrips.length > 1 ? "s" : ""}`}
          />
          {todayTrips.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Aucun trajet noté aujourd&apos;hui pour le moment.</p>
          ) : (
            <div className="divide-y divide-border/50">
              {todayTrips.map((t) => (
                <Link
                  key={t.id}
                  href={`/trajets/${t.id}`}
                  className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-foreground/[0.04]"
                >
                  <DriverChip name={t.driver_name} color={t.driver_color} className="w-20 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {t.departure} → {t.destination}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      <span className="font-mono">{t.vehicle_plate}</span> · {t.vehicle_model}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold tabular-nums">{euro(t.total)}</p>
                    <p className={cn("text-[11px]", t.tickets.length ? "text-muted-foreground" : "text-vo")}>
                      {t.tickets.length ? `${t.tickets.length} ticket${t.tickets.length > 1 ? "s" : ""}` : "sans ticket"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard>
          <GlassCardHeader title="À vérifier" description={`${missing.length + toCheck.length} point${missing.length + toCheck.length > 1 ? "s" : ""}`} />
          {missing.length + toCheck.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Tout est en ordre.</p>
          ) : (
            <ul className="space-y-2">
              {toCheck.slice(0, 5).map(({ t, x }) => (
                <li key={x.id}>
                  <Link href={`/trajets/${t.id}`} className="flex gap-2.5 rounded-xl p-2 hover:bg-foreground/[0.04]">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" />
                    <span className="text-sm">
                      Montant saisi {euro(x.amount_ttc)}, lu {euro(x.ocr_amount!)}
                      <span className="block text-xs text-muted-foreground">
                        {t.driver_name} · {t.departure} → {t.destination}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
              {missing.slice(0, 6).map((t) => (
                <li key={t.id}>
                  <Link href={`/trajets/${t.id}`} className="flex gap-2.5 rounded-xl p-2 hover:bg-foreground/[0.04]">
                    <Receipt className="mt-0.5 size-4 shrink-0 text-vo" />
                    <span className="text-sm">
                      Trajet sans ticket
                      <span className="block text-xs text-muted-foreground">
                        {t.driver_name} · {t.start_date.split("-").reverse().slice(0, 2).join("/")} · {t.departure} → {t.destination}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
      </section>
    </>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}
