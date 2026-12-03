import { ChevronRight, ClipboardList, FileDown, Plus, ScanLine, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { GlassCard } from "@/components/glass";
import { DriverHeader } from "@/components/driver/driver-header";
import { MonthNav, TripLog } from "@/components/trips/trip-log";
import { buttonVariants } from "@/components/ui/button";
import { getLogContext, listPlannedTrips, listTrips } from "@/lib/data/trips";
import { dayLabel, isMonthKey, monthKey, placeShort, todayKey } from "@/lib/trips/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Mes trajets" };

/** Vue mobile conducteur : ses trajets du mois, ses tickets et ses totaux. */
export default async function DriverHome({ searchParams }: { searchParams: Promise<{ mois?: string }> }) {
  await connection();
  const now = new Date();
  const current = monthKey(now);
  const today = todayKey(now);
  const { mois } = await searchParams;
  const month = isMonthKey(mois) && mois <= current ? mois : current;
  const ctx = await getLogContext();
  const me = ctx.drivers.find((d) => d.id === ctx.myDriverId) ?? null;
  const [trips, planned] = me ? await Promise.all([listTrips({ month, driverId: me.id }), listPlannedTrips(me.id)]) : [[], []];
  const firstName = (me?.name ?? ctx.user.fullName).split(" ")[0];
  const todayTrips =
    month === current
      ? trips.filter((t) => t.start_date === today || (t.end_date && t.start_date <= today && t.end_date >= today))
      : [];
  const noTicket = todayTrips.filter((t) => t.completed_at && t.tickets.length === 0);

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pt-3 pb-10">
      <DriverHeader user={ctx.user} title="Mes trajets" />

      <div className="block-ares chamfer relative mt-4 overflow-hidden rounded-2xl px-4 py-4">
        <span aria-hidden className="stripes-ares absolute inset-y-0 right-0 w-1/3" />
        <p className="relative text-sm text-white/85">{dayLabel(today, true)}</p>
        <h1 className="relative text-2xl font-bold tracking-tight">Bonjour {firstName}</h1>
        <p className="relative mt-1 text-sm text-white/85">
          {todayTrips.length === 0
            ? "Aucun trajet noté aujourd'hui."
            : `${todayTrips.length} trajet${todayTrips.length > 1 ? "s" : ""} noté${todayTrips.length > 1 ? "s" : ""} aujourd'hui.`}
        </p>
      </div>

      {!me ? (
        <GlassCard className="mt-4 flex gap-3 p-4 text-sm">
          <TriangleAlert className="size-5 shrink-0 text-vo" />
          <p>Votre compte n&apos;est pas encore relié à une fiche conducteur. Demandez à Kevin de vous ajouter.</p>
        </GlassCard>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link href="/chauffeur/trajets/nouveau" className={cn(buttonVariants(), "h-14 rounded-2xl px-2 text-sm")}>
              <Plus className="size-5" /> Nouveau trajet
            </Link>
            <Link
              href={
                noTicket[0]
                  ? `/chauffeur/trajets/${noTicket[0].id}/ticket`
                  : todayTrips[0]
                    ? `/chauffeur/trajets/${todayTrips[0].id}/ticket`
                    : "/chauffeur/trajets/nouveau"
              }
              className={cn(buttonVariants({ variant: "outline" }), "h-14 rounded-2xl px-2 text-sm")}
            >
              <ScanLine className="size-5" /> Scanner un ticket
            </Link>
          </div>

          {planned.length > 0 && (
            <section className="mt-4 overflow-hidden rounded-xl border border-vo/40 bg-card">
              <p className="flex items-center gap-2 border-b border-vo/30 bg-vo/[0.06] px-4 py-2.5 text-sm font-semibold">
                <ClipboardList className="size-4 text-vo" /> À compléter ({planned.length})
              </p>
              <ul className="divide-y">
                {planned.map((t) => (
                  <li key={t.id}>
                    <Link href={`/chauffeur/trajets/${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-accent/60">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {placeShort(t.departure)} → {placeShort(t.destination)}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {t.start_date === today ? "Aujourd'hui" : dayLabel(t.start_date)} · prévu par le patron
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {noTicket.length > 0 && (
            <GlassCard className="mt-3 border-vo/40 p-3 text-sm">
              <p className="flex items-center gap-2 font-medium text-vo">
                <TriangleAlert className="size-4" /> Ticket manquant
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {noTicket.map((t) => `${placeShort(t.departure)} → ${placeShort(t.destination)}`).join(", ")} : pensez à scanner vos tickets carburant.
              </p>
            </GlassCard>
          )}

          <div className="mt-6 mb-3 flex items-center justify-between gap-2">
            <MonthNav month={month} current={current} href={(m) => (m === current ? "/chauffeur" : `/chauffeur?mois=${m}`)} />
            <a
              href={`/api/pdf/releve?mois=${month}`}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-2xl")}
              aria-label="Mon relevé PDF du mois"
            >
              <FileDown /> PDF
            </a>
          </div>

          <TripLog trips={trips} month={month} base="/chauffeur/trajets" driver={me} />
        </>
      )}
    </div>
  );
}
