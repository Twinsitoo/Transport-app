"use client";

import { Clock, LayoutGrid, List, Search, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DataTable, FilterChip, type Column } from "@/components/data/data-table";
import { inputClass } from "@/components/forms/field";
import { StatusBadge } from "@/components/glass";
import type { VehicleListRow } from "@/lib/data/vo";
import { formatEuro, formatKm, formatPercent } from "@/lib/format";
import { VEHICLE_STATUS, type VehicleStatus } from "@/lib/status";
import { cn } from "@/lib/utils";
import { ENERGY_LABELS } from "@/lib/vo/labels";
import { CarPlaceholder } from "./car-placeholder";

type Scope = "stock" | "repere" | "vendus" | "dormants" | "tous";
const STOCK: VehicleStatus[] = ["achete", "en_preparation", "en_vente", "reserve"];
const SOLD: VehicleStatus[] = ["vendu", "livre"];

function inScope(v: VehicleListRow, scope: Scope) {
  if (scope === "stock") return STOCK.includes(v.status);
  if (scope === "repere") return v.status === "repere";
  if (scope === "vendus") return SOLD.includes(v.status);
  if (scope === "dormants") return v.dormant;
  return true;
}

function MarginTag({ v }: { v: VehicleListRow }) {
  if (v.margin === null) return <span className="text-xs text-muted-foreground">Marge —</span>;
  const positive = v.margin >= 0;
  return (
    <span className={cn("text-xs font-semibold tabular-nums", positive ? "text-success" : "text-danger")}>
      {positive ? "+" : ""}
      {formatEuro(v.margin)} <span className="font-normal opacity-80">({formatPercent(v.margin_pct)})</span>
    </span>
  );
}

function VehicleCard({ v }: { v: VehicleListRow }) {
  const sold = SOLD.includes(v.status);
  return (
    <Link
      href={`/vehicules/${v.id}`}
      className="glass glass-highlight group block overflow-hidden rounded-2xl transition-all duration-300 hover:-translate-y-1 hover:border-vo/40 hover:shadow-[0_12px_40px_-12px_var(--vo)]"
    >
      <div className="relative aspect-[16/10]">
        {v.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- images utilisateur (stockage ou URL de données)
          <img src={v.cover_url} alt={`${v.make} ${v.model}`} className="size-full object-cover" loading="lazy" />
        ) : (
          <CarPlaceholder color={v.color} className="size-full" />
        )}
        <div className="absolute top-2 left-2 flex gap-1.5">
          <StatusBadge map={VEHICLE_STATUS} status={v.status} className="bg-background/70 backdrop-blur" />
        </div>
        {v.dormant && (
          <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-danger/85 px-2 py-0.5 text-[11px] font-semibold text-white">
            <TriangleAlert className="size-3" /> Dormant
          </span>
        )}
      </div>
      <div className="relative p-4">
        <p className="text-[11px] font-medium text-muted-foreground">{v.reference}</p>
        <h3 className="truncate font-semibold">
          {v.make} {v.model}
        </h3>
        <p className="truncate text-xs text-muted-foreground">
          {[v.year, formatKm(v.mileage), v.energy && ENERGY_LABELS[v.energy]].filter((x) => x && x !== "—").join(" · ")}
        </p>
        <div className="mt-3 flex items-end justify-between gap-2">
          <div>
            <p className="text-lg font-bold tabular-nums">{formatEuro(v.sale_price)}</p>
            <MarginTag v={v} />
          </div>
          {v.days_in_stock !== null && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] tabular-nums",
                v.dormant ? "bg-danger/12 text-danger" : "bg-foreground/[0.06] text-muted-foreground",
              )}
              title={sold ? "Durée de stock jusqu'à la vente" : "Jours en stock"}
            >
              <Clock className="size-3" />
              {v.days_in_stock} j
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

/** Stock VO : grille de cartes ou liste, filtres par périmètre. */
export function StockView({ vehicles }: { vehicles: VehicleListRow[] }) {
  const router = useRouter();
  const [scope, setScope] = useState<Scope>("stock");
  const [view, setView] = useState<"grille" | "liste">("grille");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"recent" | "days" | "price" | "margin">("days");

  const counts = useMemo(() => {
    const c: Record<Scope, number> = { stock: 0, repere: 0, vendus: 0, dormants: 0, tous: vehicles.length };
    for (const v of vehicles) for (const s of ["stock", "repere", "vendus", "dormants"] as Scope[]) if (inScope(v, s)) c[s] += 1;
    return c;
  }, [vehicles]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const rows = vehicles.filter(
      (v) =>
        inScope(v, scope) &&
        (!term ||
          [v.reference, v.make, v.model, v.version, v.plate].filter(Boolean).some((x) => x!.toLowerCase().includes(term))),
    );
    const by: Record<typeof sort, (a: VehicleListRow, b: VehicleListRow) => number> = {
      recent: (a, b) => b.reference.localeCompare(a.reference),
      days: (a, b) => (b.days_in_stock ?? -1) - (a.days_in_stock ?? -1),
      price: (a, b) => (b.sale_price ?? 0) - (a.sale_price ?? 0),
      margin: (a, b) => (b.margin_pct ?? -999) - (a.margin_pct ?? -999),
    };
    return [...rows].sort(by[sort]);
  }, [vehicles, scope, q, sort]);

  const columns: Column<VehicleListRow>[] = [
    { key: "ref", header: "Réf.", sortValue: (v) => v.reference, cell: (v) => <span className="text-xs text-muted-foreground">{v.reference}</span> },
    {
      key: "vehicle",
      header: "Véhicule",
      sortValue: (v) => `${v.make} ${v.model}`,
      cell: (v) => (
        <div>
          <p className="font-medium">
            {v.make} {v.model}
          </p>
          <p className="text-xs text-muted-foreground">{[v.year, formatKm(v.mileage), v.plate].filter(Boolean).join(" · ")}</p>
        </div>
      ),
    },
    { key: "status", header: "Statut", sortValue: (v) => v.status, cell: (v) => <StatusBadge map={VEHICLE_STATUS} status={v.status} /> },
    { key: "cost", header: "Prix de revient", className: "text-right", hideBelow: "md", sortValue: (v) => v.cost_price, cell: (v) => <span className="tabular-nums">{formatEuro(v.cost_price)}</span> },
    { key: "price", header: "Prix de vente", className: "text-right", sortValue: (v) => v.sale_price, cell: (v) => <span className="font-semibold tabular-nums">{formatEuro(v.sale_price)}</span> },
    { key: "margin", header: "Marge", className: "text-right", sortValue: (v) => v.margin, cell: (v) => <MarginTag v={v} /> },
    {
      key: "days",
      header: "Stock",
      className: "text-right",
      sortValue: (v) => v.days_in_stock,
      cell: (v) => (
        <span className={cn("tabular-nums", v.dormant && "font-semibold text-danger")}>
          {v.days_in_stock !== null ? `${v.days_in_stock} j` : "—"}
        </span>
      ),
    },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["stock", "En stock"],
              ["repere", "Repérés"],
              ["dormants", "Dormants"],
              ["vendus", "Vendus"],
              ["tous", "Tous"],
            ] as [Scope, string][]
          ).map(([s, label]) => (
            <FilterChip key={s} active={scope === s} onClick={() => setScope(s)} count={counts[s]}>
              {label}
            </FilterChip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Trier" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className={cn(inputClass, "h-9 w-auto")}>
            <option value="days">Plus anciens en stock</option>
            <option value="recent">Plus récents</option>
            <option value="price">Prix décroissant</option>
            <option value="margin">Meilleure marge</option>
          </select>
          <label className="relative">
            <span className="sr-only">Rechercher un véhicule</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Marque, modèle, immat…" className={cn(inputClass, "h-9 w-56 pl-9")} />
          </label>
          <div className="inline-flex rounded-xl bg-foreground/[0.05] p-1 ring-1 ring-border">
            {(
              [
                ["grille", LayoutGrid, "Grille"],
                ["liste", List, "Liste"],
              ] as const
            ).map(([id, Icon, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                aria-label={label}
                onClick={() => setView(id)}
                className={cn(
                  "grid size-7 place-items-center rounded-lg transition-colors",
                  view === id ? "bg-background/80 text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {view === "grille" ? (
        filtered.length ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {filtered.map((v) => (
              <VehicleCard key={v.id} v={v} />
            ))}
          </div>
        ) : (
          <p className="py-14 text-center text-sm text-muted-foreground">Aucun véhicule dans cette vue.</p>
        )
      ) : (
        <div className="glass rounded-2xl px-5 py-2">
          <DataTable rows={filtered} columns={columns} rowKey={(v) => v.id} onRowClick={(v) => router.push(`/vehicules/${v.id}`)} empty="Aucun véhicule dans cette vue." />
        </div>
      )}
    </div>
  );
}
