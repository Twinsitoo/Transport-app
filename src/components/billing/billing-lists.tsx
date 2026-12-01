"use client";

import { FileDown, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DataTable, FilterChip, type Column } from "@/components/data/data-table";
import { inputClass } from "@/components/forms/field";
import { StatusBadge } from "@/components/glass";
import type { InvoiceRow, QuoteRow } from "@/lib/data/billing";
import { formatDate, formatEuro } from "@/lib/format";
import { INVOICE_STATUS, QUOTE_STATUS } from "@/lib/status";
import { cn } from "@/lib/utils";

const KIND_LABELS = { transport: "Transport", vente_vo: "Vente VO", autre: "Autre" } as const;

function PdfLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
      aria-label="Ouvrir le PDF"
      title="PDF"
    >
      <FileDown className="size-4" />
    </a>
  );
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="relative">
      <span className="sr-only">{placeholder}</span>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cn(inputClass, "h-9 w-60 pl-9")} />
    </label>
  );
}

type InvoiceScope = "a_encaisser" | "en_retard" | "brouillon" | "payee" | "toutes";

function inScope(r: InvoiceRow, s: InvoiceScope) {
  return (
    s === "toutes" ||
    (s === "a_encaisser" && (r.effective_status === "envoyee" || r.effective_status === "en_retard")) ||
    r.effective_status === s
  );
}

export function InvoicesTable({ rows }: { rows: InvoiceRow[] }) {
  const router = useRouter();
  const [scope, setScope] = useState<InvoiceScope>("a_encaisser");
  const [kind, setKind] = useState<"" | InvoiceRow["kind"]>("");
  const [q, setQ] = useState("");

  const counts = useMemo(() => {
    const c: Record<InvoiceScope, number> = { a_encaisser: 0, en_retard: 0, brouillon: 0, payee: 0, toutes: rows.length };
    for (const r of rows) for (const s of ["a_encaisser", "en_retard", "brouillon", "payee"] as InvoiceScope[]) if (inScope(r, s)) c[s] += 1;
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        inScope(r, scope) &&
        (!kind || r.kind === kind) &&
        (!term || [r.number, r.client_name, r.mission_number && `#${r.mission_number}`, r.vehicle_ref].filter(Boolean).some((x) => String(x).toLowerCase().includes(term))),
    );
  }, [rows, scope, kind, q]);

  const columns: Column<InvoiceRow>[] = [
    {
      key: "number",
      header: "N°",
      sortValue: (r) => r.number ?? "~",
      cell: (r) => (r.number ? <span className="font-medium tabular-nums">{r.number}</span> : <span className="text-muted-foreground italic">Brouillon</span>),
    },
    { key: "date", header: "Date", sortValue: (r) => r.issue_date, cell: (r) => <span className="tabular-nums">{formatDate(r.issue_date)}</span> },
    {
      key: "client",
      header: "Client",
      sortValue: (r) => r.client_name ?? "",
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{r.client_name ?? "Particulier"}</p>
          <p className="text-xs text-muted-foreground">
            {KIND_LABELS[r.kind]}
            {r.mission_number ? ` · mission #${r.mission_number}` : ""}
            {r.vehicle_ref ? ` · ${r.vehicle_ref}` : ""}
          </p>
        </div>
      ),
    },
    { key: "ttc", header: "Montant TTC", className: "text-right", sortValue: (r) => r.total_ttc, cell: (r) => <span className="font-semibold tabular-nums">{formatEuro(r.total_ttc, true)}</span> },
    {
      key: "due",
      header: "Échéance",
      hideBelow: "md",
      sortValue: (r) => r.due_date,
      cell: (r) => (
        <span className={cn("tabular-nums", r.effective_status === "en_retard" && "font-medium text-danger")}>
          {formatDate(r.due_date)}
          {r.days_overdue > 0 && <span className="block text-[11px]">+{r.days_overdue} j</span>}
        </span>
      ),
    },
    {
      key: "balance",
      header: "Reste dû",
      className: "text-right",
      hideBelow: "lg",
      sortValue: (r) => r.balance,
      cell: (r) => <span className={cn("tabular-nums", r.balance > 0 && r.status !== "brouillon" ? "font-medium" : "text-muted-foreground")}>{r.status === "brouillon" ? "—" : formatEuro(r.balance, true)}</span>,
    },
    { key: "status", header: "Statut", sortValue: (r) => r.effective_status, cell: (r) => <StatusBadge map={INVOICE_STATUS} status={r.effective_status} /> },
    { key: "pdf", header: "", className: "w-px", cell: (r) => <PdfLink href={`/api/pdf/facture/${r.id}`} /> },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["a_encaisser", "À encaisser"],
              ["en_retard", "En retard"],
              ["brouillon", "Brouillons"],
              ["payee", "Payées"],
              ["toutes", "Toutes"],
            ] as [InvoiceScope, string][]
          ).map(([s, label]) => (
            <FilterChip key={s} active={scope === s} onClick={() => setScope(s)} count={counts[s]}>
              {label}
            </FilterChip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Type de facture" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={cn(inputClass, "h-9 w-auto")}>
            <option value="">Tous les types</option>
            <option value="transport">Transport</option>
            <option value="vente_vo">Vente VO</option>
            <option value="autre">Autre</option>
          </select>
          <SearchBox value={q} onChange={setQ} placeholder="N°, client, mission…" />
        </div>
      </div>
      <DataTable
        rows={filtered}
        columns={columns}
        rowKey={(r) => r.id}
        onRowClick={(r) => router.push(`/facturation/factures/${r.id}`)}
        initialSort={{ key: "date", dir: "desc" }}
        empty="Aucune facture dans cette vue."
      />
    </div>
  );
}

export function QuotesTable({ rows }: { rows: QuoteRow[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"" | QuoteRow["status"]>("");
  const filtered = rows.filter(
    (r) =>
      (!status || r.status === status) &&
      (!q.trim() || [r.number, r.client_name, r.notes].filter(Boolean).some((x) => x!.toLowerCase().includes(q.trim().toLowerCase()))),
  );
  const columns: Column<QuoteRow>[] = [
    {
      key: "number",
      header: "N°",
      sortValue: (r) => r.number ?? "~",
      cell: (r) => (r.number ? <span className="font-medium tabular-nums">{r.number}</span> : <span className="text-muted-foreground italic">Brouillon</span>),
    },
    { key: "date", header: "Date", sortValue: (r) => r.issue_date, cell: (r) => <span className="tabular-nums">{formatDate(r.issue_date)}</span> },
    {
      key: "client",
      header: "Client",
      sortValue: (r) => r.client_name ?? r.notes ?? "",
      cell: (r) => <span className="font-medium">{r.client_name ?? r.notes?.split(" · ")[0] ?? "Prospect"}</span>,
    },
    { key: "ht", header: "Montant HT", className: "text-right", sortValue: (r) => r.total_ht, cell: (r) => <span className="font-semibold tabular-nums">{formatEuro(r.total_ht, true)}</span> },
    {
      key: "valid",
      header: "Validité",
      hideBelow: "md",
      sortValue: (r) => r.valid_until,
      cell: (r) => <span className={cn("tabular-nums", r.expired && "text-danger")}>{formatDate(r.valid_until)}</span>,
    },
    {
      key: "status",
      header: "Statut",
      sortValue: (r) => r.status,
      cell: (r) => <StatusBadge map={QUOTE_STATUS} status={r.expired ? "expire" : r.status} />,
    },
    { key: "pdf", header: "", className: "w-px", cell: (r) => <PdfLink href={`/api/pdf/devis/${r.id}`} /> },
  ];
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
        <select aria-label="Statut du devis" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={cn(inputClass, "h-9 w-auto")}>
          <option value="">Tous les statuts</option>
          {(Object.keys(QUOTE_STATUS) as QuoteRow["status"][]).map((s) => (
            <option key={s} value={s}>
              {QUOTE_STATUS[s].label}
            </option>
          ))}
        </select>
        <SearchBox value={q} onChange={setQ} placeholder="N°, client…" />
      </div>
      <DataTable
        rows={filtered}
        columns={columns}
        rowKey={(r) => r.id}
        onRowClick={(r) => router.push(`/facturation/devis/${r.id}`)}
        initialSort={{ key: "date", dir: "desc" }}
        empty="Aucun devis."
      />
    </div>
  );
}
