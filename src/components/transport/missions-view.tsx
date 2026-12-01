"use client";

import { CalendarDays, Columns3, List, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DataTable, FilterChip, type Column } from "@/components/data/data-table";
import { inputClass } from "@/components/forms/field";
import { StatusBadge } from "@/components/glass";
import type { MissionRow } from "@/lib/data/transport";
import { formatDate, formatEuro, formatTime } from "@/lib/format";
import { TRANSPORT_TYPE_LABELS } from "@/lib/pricing";
import { MISSION_STATUS, type MissionStatus } from "@/lib/status";
import { cn } from "@/lib/utils";
import { BOARD_COLUMNS, MissionBoard } from "./mission-board";
import { MissionCalendar } from "./mission-calendar";
import { isLate } from "./mission-card";

type View = "kanban" | "calendrier" | "liste";
const VIEWS: { id: View; label: string; icon: typeof List }[] = [
  { id: "kanban", label: "Kanban", icon: Columns3 },
  { id: "calendrier", label: "Calendrier", icon: CalendarDays },
  { id: "liste", label: "Liste", icon: List },
];

/** Missions : trois vues sur les mêmes données, filtres communs. */
export function MissionsView({ missions, drivers }: { missions: MissionRow[]; drivers: { id: string; full_name: string }[] }) {
  const router = useRouter();
  const [view, setView] = useState<View>("kanban");
  const [q, setQ] = useState("");
  const [driver, setDriver] = useState("");
  const [onlyLate, setOnlyLate] = useState(false);
  const [onlyUrgent, setOnlyUrgent] = useState(false);
  const [status, setStatus] = useState<MissionStatus | "">("");

  // Vue mémorisée par navigateur
  useEffect(() => {
    try {
      const saved = localStorage.getItem("missions-view") as View | null;
      if (saved && VIEWS.some((v) => v.id === saved)) setTimeout(() => setView(saved), 0);
    } catch {
      /* stockage indisponible */
    }
  }, []);
  const changeView = (v: View) => {
    setView(v);
    try {
      localStorage.setItem("missions-view", v);
    } catch {
      /* stockage indisponible */
    }
  };

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return missions.filter((m) => {
      if (driver === "none" ? m.driver_id : driver && m.driver_id !== driver) return false;
      if (onlyLate && !isLate(m)) return false;
      if (onlyUrgent && !m.is_urgent) return false;
      if (view === "liste" && status && m.status !== status) return false;
      if (!term) return true;
      return [`#${m.number}`, String(m.number), m.client_name, m.pickup_city, m.delivery_city, m.vehicles_label, m.driver_name]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(term));
    });
  }, [missions, q, driver, onlyLate, onlyUrgent, status, view]);

  const lateCount = missions.filter((m) => isLate(m)).length;

  const columns: Column<MissionRow>[] = [
    { key: "number", header: "N°", sortValue: (m) => m.number, cell: (m) => <span className="font-semibold tabular-nums">#{m.number}</span> },
    {
      key: "status",
      header: "Statut",
      sortValue: (m) => BOARD_COLUMNS.indexOf(m.status),
      cell: (m) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge map={MISSION_STATUS} status={m.status} pulse={m.status === "en_transit"} />
          {isLate(m) && <span className="text-[11px] font-medium text-danger">En retard</span>}
        </div>
      ),
    },
    {
      key: "route",
      header: "Trajet",
      sortValue: (m) => m.pickup_city ?? "",
      cell: (m) => (
        <div>
          <p className="font-medium">
            {m.pickup_city} <span className="text-muted-foreground">→</span> {m.delivery_city}
          </p>
          <p className="text-xs text-muted-foreground">
            {TRANSPORT_TYPE_LABELS[m.transport_type]} · {m.distance_km ? `${Math.round(m.distance_km)} km` : "—"}
          </p>
        </div>
      ),
    },
    { key: "client", header: "Client", sortValue: (m) => m.client_name ?? "", hideBelow: "md", cell: (m) => m.client_name ?? "—" },
    {
      key: "pickup",
      header: "Enlèvement",
      sortValue: (m) => m.planned_pickup_at,
      cell: (m) =>
        m.planned_pickup_at ? (
          <span className="tabular-nums">
            {formatDate(m.planned_pickup_at)} <span className="text-muted-foreground">{formatTime(m.planned_pickup_at)}</span>
          </span>
        ) : (
          <span className="text-muted-foreground">À fixer</span>
        ),
    },
    {
      key: "driver",
      header: "Chauffeur",
      sortValue: (m) => m.driver_name ?? "",
      hideBelow: "lg",
      cell: (m) =>
        m.driver_name ? (
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: m.driver_color ?? undefined }} />
            {m.driver_name}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    { key: "vehicles", header: "Véhicules", hideBelow: "xl", cell: (m) => <span className="text-muted-foreground">{m.vehicles_label}</span> },
    {
      key: "price",
      header: "Prix HT",
      className: "text-right",
      sortValue: (m) => m.price_ht,
      cell: (m) => <span className="font-semibold tabular-nums">{formatEuro(m.price_ht)}</span>,
    },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div role="tablist" aria-label="Vue" className="inline-flex w-fit rounded-xl bg-foreground/[0.05] p-1 ring-1 ring-border">
          {VIEWS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={view === id}
              onClick={() => changeView(id)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors",
                view === id ? "bg-background/80 text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterChip active={onlyLate} onClick={() => setOnlyLate((v) => !v)} count={lateCount}>
            En retard
          </FilterChip>
          <FilterChip active={onlyUrgent} onClick={() => setOnlyUrgent((v) => !v)}>
            Urgentes
          </FilterChip>
          {view === "liste" && (
            <select
              aria-label="Statut"
              value={status}
              onChange={(e) => setStatus(e.target.value as MissionStatus | "")}
              className={cn(inputClass, "h-9 w-auto")}
            >
              <option value="">Tous les statuts</option>
              {(Object.keys(MISSION_STATUS) as MissionStatus[]).map((s) => (
                <option key={s} value={s}>
                  {MISSION_STATUS[s].label}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Chauffeur"
            value={driver}
            onChange={(e) => setDriver(e.target.value)}
            className={cn(inputClass, "h-9 w-auto")}
          >
            <option value="">Tous les chauffeurs</option>
            <option value="none">Non affectées</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.full_name}
              </option>
            ))}
          </select>
          <label className="relative">
            <span className="sr-only">Rechercher une mission</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="N°, ville, client…"
              className={cn(inputClass, "h-9 w-56 pl-9")}
            />
          </label>
        </div>
      </div>

      {view === "kanban" && <MissionBoard missions={filtered.filter((m) => m.status !== "annulee")} />}
      {view === "calendrier" && <MissionCalendar missions={filtered} />}
      {view === "liste" && (
        <DataTable
          rows={filtered}
          columns={columns}
          rowKey={(m) => m.id}
          onRowClick={(m) => router.push(`/transport/missions/${m.id}`)}
          initialSort={{ key: "number", dir: "desc" }}
          empty="Aucune mission ne correspond aux filtres."
        />
      )}
    </div>
  );
}
