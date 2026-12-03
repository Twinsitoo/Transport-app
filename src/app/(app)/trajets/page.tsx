import { FileDown, Plus, Search } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CardSkeleton, GlassCard, PageHeader } from "@/components/glass";
import { MonthNav, TripLog } from "@/components/trips/trip-log";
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

async function Journal({ searchParams }: { searchParams: Promise<SP> }) {
  await requireRoute("/trajets");
  await connection();
  const sp = await searchParams;
  const current = monthKey(new Date());
  const month = isMonthKey(sp.mois) && sp.mois <= current ? sp.mois : current;
  const ctx = await getLogContext();
  const selected = ctx.drivers.find((d) => d.id === sp.conducteur) ?? null;
  const q = sp.q?.trim().slice(0, 60) ?? "";
  const all = await listTrips({ month, q });
  const trips = selected ? all.filter((t) => t.driver_id === selected.id) : all;
  const params = {
    mois: month === current ? undefined : month,
    conducteur: selected?.id,
    q: q || undefined,
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <MonthNav month={month} current={current} href={(m) => href({ ...params, mois: m === current ? undefined : m })} />
        <form action="/trajets" className="glass flex h-11 min-w-0 flex-1 items-center gap-2 rounded-2xl px-3 sm:max-w-xs">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          {params.mois && <input type="hidden" name="mois" value={params.mois} />}
          {selected && <input type="hidden" name="conducteur" value={selected.id} />}
          <input
            name="q"
            defaultValue={q}
            placeholder="Ville, immatriculation, modèle…"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
          />
        </form>
        {selected && (
          <a
            href={`/api/pdf/releve?conducteur=${selected.id}&mois=${month}`}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-2xl")}
          >
            <FileDown /> Relevé PDF de {selected.name}
          </a>
        )}
      </div>

      {/* Un onglet par conducteur, avec son total du mois : rien ne se mélange. */}
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[{ id: undefined, name: "Tous", color: "" }, ...ctx.drivers].map((d) => {
          const list = d.id ? all.filter((t) => t.driver_id === d.id) : all;
          const active = (selected?.id ?? undefined) === d.id;
          return (
            <Link key={d.id ?? "all"} href={href({ ...params, conducteur: d.id })} aria-current={active ? "page" : undefined}>
              <GlassCard
                interactive
                accent="transport"
                className={cn("p-3.5", active && "border-transport/60 bg-transport/10 ring-1 ring-transport/40")}
              >
                <p className="flex items-center gap-2 text-sm font-semibold">
                  {d.color && <span className="size-2.5 rounded-full" style={{ background: d.color }} />}
                  {d.name}
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums">{euro(sum(list.map((t) => t.total)))}</p>
                <p className="text-xs text-muted-foreground">
                  {list.length} trajet{list.length > 1 ? "s" : ""} · {list.reduce((n, t) => n + t.tickets.length, 0)} tickets
                </p>
              </GlassCard>
            </Link>
          );
        })}
      </div>

      {!selected && ctx.drivers.length > 1 && (
        <p className="mb-3 text-xs text-muted-foreground">
          Choisissez un conducteur pour télécharger son relevé PDF du mois (un relevé par personne).
        </p>
      )}

      <TripLog
        trips={trips}
        month={month}
        base="/trajets"
        drivers={selected ? [selected] : ctx.drivers}
        separateDrivers={!selected}
        empty={q ? `Aucun trajet ne correspond à « ${q} ».` : "Aucun trajet ce mois-ci."}
      />
    </>
  );
}

export default function TripsPage({ searchParams }: { searchParams: Promise<SP> }) {
  return (
    <>
      <PageHeader
        title="Trajets & carburant"
        description="Missions de chaque conducteur au quotidien, tickets carburant scannés et totaux du mois."
        actions={
          <Link href="/trajets/nouveau" className={cn(buttonVariants(), "h-9 rounded-xl")}>
            <Plus /> Nouveau trajet
          </Link>
        }
      />
      <Suspense
        fallback={
          <>
            <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <CardSkeleton key={i} className="h-24" />
              ))}
            </div>
            <CardSkeleton className="min-h-[420px]" />
          </>
        }
      >
        <Journal searchParams={searchParams} />
      </Suspense>
    </>
  );
}
