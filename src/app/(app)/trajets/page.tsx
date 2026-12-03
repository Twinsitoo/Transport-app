import { FileDown, Plus, Search } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CardSkeleton, GlassCard } from "@/components/glass";
import { DriverAvatar, MonthNav, TripLog } from "@/components/trips/trip-log";
import { buttonVariants } from "@/components/ui/button";
import { requireRoute } from "@/lib/auth/session";
import { getLogContext, listTrips } from "@/lib/data/trips";
import { euro, isMonthKey, monthKey, sum } from "@/lib/trips/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Trajets & carburant" };

type SP = { mois?: string; conducteur?: string; q?: string };

function href(p: SP) {
  const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
  return `/trajets${q ? `?${q}` : ""}`;
}

/**
 * Un espace par conducteur : on choisit la personne, puis on ne voit que ses
 * trajets, ses tickets et ses totaux. Jamais de liste mélangée.
 */
async function Journal({ searchParams }: { searchParams: Promise<SP> }) {
  await requireRoute("/trajets");
  await connection();
  const sp = await searchParams;
  const current = monthKey(new Date());
  const month = isMonthKey(sp.mois) && sp.mois <= current ? sp.mois : current;
  const ctx = await getLogContext();
  if (ctx.drivers.length === 0)
    return (
      <GlassCard className="py-12 text-center text-sm text-muted-foreground">
        Aucun conducteur. Invitez Elodie et Andy dans Paramètres → Utilisateurs.
      </GlassCard>
    );

  const driver = ctx.drivers.find((d) => d.id === sp.conducteur) ?? ctx.drivers[0];
  const q = sp.q?.trim().slice(0, 60) ?? "";
  const monthParam = month === current ? undefined : month;
  // Totaux du mois de chaque conducteur (onglets), puis le journal du conducteur choisi.
  const all = await listTrips({ month });
  const trips = q ? await listTrips({ month, driverId: driver.id, q }) : all.filter((t) => t.driver_id === driver.id);

  return (
    <>
      <nav aria-label="Conducteurs" className="mb-6 flex gap-2 overflow-x-auto pb-1">
        {ctx.drivers.map((d) => {
          const active = d.id === driver.id;
          const total = sum(all.filter((t) => t.driver_id === d.id).map((t) => t.total));
          return (
            <Link
              key={d.id}
              href={href({ mois: monthParam, conducteur: d.id })}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-w-44 items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors",
                active ? "border-foreground/20 bg-card" : "border-transparent text-muted-foreground hover:bg-card hover:text-foreground",
              )}
              style={active ? { boxShadow: `inset 0 -2px 0 ${d.color}` } : undefined}
            >
              <DriverAvatar name={d.name} color={d.color} />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">{d.name}</span>
                <span className="block text-xs tabular-nums">{euro(total)}</span>
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <DriverAvatar name={driver.name} color={driver.color} size="lg" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{driver.name}</h1>
            <p className="text-sm text-muted-foreground">Trajets et tickets carburant</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/pdf/releve?conducteur=${driver.id}&mois=${month}`}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: "outline" }), "h-9 rounded-xl")}
          >
            <FileDown /> Relevé PDF
          </a>
          <Link href={`/trajets/nouveau?conducteur=${driver.id}`} className={cn(buttonVariants(), "h-9 rounded-xl")}>
            <Plus /> Nouveau trajet
          </Link>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <MonthNav
          month={month}
          current={current}
          href={(m) => href({ mois: m === current ? undefined : m, conducteur: driver.id, q: q || undefined })}
        />
        <form action="/trajets" className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border bg-card px-3 sm:max-w-xs">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          {monthParam && <input type="hidden" name="mois" value={monthParam} />}
          <input type="hidden" name="conducteur" value={driver.id} />
          <input
            name="q"
            defaultValue={q}
            placeholder="Ville, immatriculation, modèle…"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
          />
        </form>
      </div>

      <TripLog
        trips={trips}
        month={month}
        base="/trajets"
        driver={driver}
        empty={q ? `Aucun trajet de ${driver.name} ne correspond à « ${q} ».` : `Aucun trajet pour ${driver.name} ce mois-ci.`}
      />
    </>
  );
}

export default function TripsPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <Suspense
      fallback={
        <>
          <div className="mb-6 flex gap-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <CardSkeleton key={i} className="h-14 w-44" />
            ))}
          </div>
          <CardSkeleton className="min-h-[420px]" />
        </>
      }
    >
      <Journal searchParams={searchParams} />
    </Suspense>
  );
}
