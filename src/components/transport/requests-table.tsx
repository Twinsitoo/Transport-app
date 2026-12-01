"use client";

import { ArrowRight, Globe, Loader2, MoreHorizontal, PenLine, Search } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { DataTable, FilterChip, type Column } from "@/components/data/data-table";
import { inputClass } from "@/components/forms/field";
import { StatusBadge } from "@/components/glass";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { RequestRow } from "@/lib/data/transport";
import type { RequestStatus } from "@/lib/data/types";
import { formatDate, formatEuro } from "@/lib/format";
import { TRANSPORT_TYPE_LABELS } from "@/lib/pricing";
import { REQUEST_STATUS } from "@/lib/status";
import { convertRequestToMission, updateRequestStatus } from "@/lib/transport/actions";
import { cn } from "@/lib/utils";

const city = (address: string) => address.match(/\d{5}\s+(.+)$/)?.[1] ?? address;

function RowActions({ row }: { row: RequestRow }) {
  const [pending, start] = useTransition();
  const closed = row.status === "convertie" || row.status === "refusee";
  const run = (fn: () => Promise<unknown>, ok: string) =>
    start(async () => {
      try {
        await fn();
        toast.success(ok);
      } catch (e) {
        // redirect() lève une exception de navigation : la laisser passer
        if (e instanceof Error && e.message === "NEXT_REDIRECT") throw e;
        toast.error("Action impossible", { description: e instanceof Error ? e.message : undefined });
      }
    });

  return (
    <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
      {!closed && (
        <button
          type="button"
          disabled={pending}
          onClick={() => start(() => convertRequestToMission(row.id))}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-transport/15 px-2.5 text-xs font-medium whitespace-nowrap text-transport ring-1 ring-transport/30 transition-colors hover:bg-transport/25 disabled:opacity-50"
        >
          {pending ? <Loader2 className="size-3.5 animate-spin" /> : <ArrowRight className="size-3.5" />}
          <span className="hidden xl:inline">Créer la mission</span>
        </button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label="Plus d'actions"
        >
          <MoreHorizontal className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {(["devis_envoye", "acceptee", "refusee"] as RequestStatus[]).map((s) => (
            <DropdownMenuItem
              key={s}
              disabled={row.status === s || row.status === "convertie"}
              onClick={() => run(() => updateRequestStatus(row.id, s), `Demande : ${REQUEST_STATUS[s].label.toLowerCase()}`)}
            >
              Marquer « {REQUEST_STATUS[s].label} »
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={row.status !== "refusee"}
            onClick={() => run(() => updateRequestStatus(row.id, "nouvelle"), "Demande rouverte")}
          >
            Rouvrir la demande
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function RequestsTable({ rows }: { rows: RequestRow[] }) {
  const [status, setStatus] = useState<RequestStatus | "open" | "all">("open");
  const [q, setQ] = useState("");

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length, open: 0 };
    for (const r of rows) {
      c[r.status] = (c[r.status] ?? 0) + 1;
      if (["nouvelle", "devis_envoye", "acceptee"].includes(r.status)) c.open += 1;
    }
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (status === "open" && !["nouvelle", "devis_envoye", "acceptee"].includes(r.status)) return false;
      if (status !== "open" && status !== "all" && r.status !== status) return false;
      if (!term) return true;
      return [r.client_name, r.contact_name, r.contact_company, r.pickup_address, r.delivery_address, r.vehicles_description]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(term));
    });
  }, [rows, status, q]);

  const columns: Column<RequestRow>[] = [
    {
      key: "date",
      header: "Reçue le",
      sortValue: (r) => r.created_at,
      cell: (r) => (
        <div>
          <p className="tabular-nums">{formatDate(r.created_at)}</p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
            {r.source === "public" ? <Globe className="size-3" /> : <PenLine className="size-3" />}
            {r.source === "public" ? "Formulaire public" : "Saisie interne"}
          </p>
        </div>
      ),
    },
    {
      key: "client",
      header: "Client",
      sortValue: (r) => r.client_name ?? r.contact_name ?? "",
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{r.client_name ?? r.contact_company ?? r.contact_name ?? "—"}</p>
          {!r.client_name && r.contact_company && r.contact_name && (
            <p className="truncate text-xs text-muted-foreground">{r.contact_name}</p>
          )}
        </div>
      ),
    },
    {
      key: "route",
      header: "Trajet",
      cell: (r) => (
        <div>
          <p>
            {city(r.pickup_address)} <span className="text-muted-foreground">→</span> {city(r.delivery_address)}
          </p>
          <p className="text-xs text-muted-foreground">
            {r.distance_km ? `${Math.round(r.distance_km)} km` : ""}
            {r.desired_date ? ` · souhaité le ${formatDate(r.desired_date)}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "type",
      header: "Transport",
      hideBelow: "lg",
      cell: (r) => (
        <div>
          <p>{TRANSPORT_TYPE_LABELS[r.transport_type]}</p>
          <p className="text-xs text-muted-foreground">
            {r.vehicles_count} véhicule{r.vehicles_count > 1 ? "s" : ""}
            {r.is_urgent && <span className="ml-1 font-medium text-danger">· urgent</span>}
          </p>
        </div>
      ),
    },
    {
      key: "price",
      header: "Prix HT",
      sortValue: (r) => r.computed_price_ht,
      className: "text-right",
      cell: (r) => <span className="font-semibold tabular-nums">{formatEuro(r.computed_price_ht)}</span>,
    },
    {
      key: "status",
      header: "Statut",
      sortValue: (r) => r.status,
      cell: (r) => <StatusBadge map={REQUEST_STATUS} status={r.status} pulse={r.status === "nouvelle"} />,
    },
    { key: "actions", header: "", className: "w-px", cell: (r) => <RowActions row={r} /> },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          <FilterChip active={status === "open"} onClick={() => setStatus("open")} count={counts.open}>
            À traiter
          </FilterChip>
          {(Object.keys(REQUEST_STATUS) as RequestStatus[]).map((s) => (
            <FilterChip key={s} active={status === s} onClick={() => setStatus(s)} count={counts[s] ?? 0}>
              {REQUEST_STATUS[s].label}
            </FilterChip>
          ))}
          <FilterChip active={status === "all"} onClick={() => setStatus("all")} count={counts.all}>
            Toutes
          </FilterChip>
        </div>
        <label className="relative lg:w-72">
          <span className="sr-only">Rechercher une demande</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Client, ville, véhicule…"
            className={cn(inputClass, "h-9 pl-9")}
          />
        </label>
      </div>
      <DataTable
        rows={filtered}
        columns={columns}
        rowKey={(r) => r.id}
        initialSort={{ key: "date", dir: "desc" }}
        empty="Aucune demande dans cette vue."
      />
    </div>
  );
}
