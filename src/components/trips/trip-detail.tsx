import {
  ArrowRight,
  ClipboardList,
  CalendarDays,
  CarFront,
  FileText,
  Gauge,
  Pencil,
  Plus,
  ScanLine,
  TriangleAlert,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { GlassCard } from "@/components/glass";
import { buttonVariants } from "@/components/ui/button";
import type { TripRow } from "@/lib/data/trips";
import { dayLabel, euro, liters, shortDate } from "@/lib/trips/format";
import { cn } from "@/lib/utils";
import { CompleteTripButton, DeleteTripButton } from "./trip-actions";
import { DriverChip } from "./trip-log";

/** Fiche d'un trajet : informations, tickets scannés et total du trajet. */
export function TripDetail({ trip: t, base, back }: { trip: TripRow; base: string; back: string }) {
  return (
    <div className="space-y-4">
      {t.completed_at === null && (
        <div className="rounded-xl border border-vo/40 bg-vo/[0.06] p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <ClipboardList className="size-4 text-vo" /> Trajet prévu, à compléter
          </p>
          <ol className="mt-2 space-y-1 text-sm text-muted-foreground">
            <li className={cn(t.vehicle_plate && t.vehicle_model && "line-through opacity-60")}>1. Ajouter le véhicule (immatriculation et modèle) et les km</li>
            <li className={cn(t.tickets.length > 0 && "line-through opacity-60")}>2. Scanner les tickets carburant</li>
            <li>3. Valider le trajet</li>
          </ol>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href={`${base}/${t.id}/modifier`} className={cn(buttonVariants({ variant: "outline" }), "h-10 rounded-xl")}>
              <Pencil /> Compléter
            </Link>
            <Link href={`${base}/${t.id}/ticket`} className={cn(buttonVariants({ variant: "outline" }), "h-10 rounded-xl")}>
              <ScanLine /> Ticket
            </Link>
            <CompleteTripButton id={t.id} />
          </div>
        </div>
      )}
      <GlassCard className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DriverChip name={t.driver_name} color={t.driver_color} className="text-sm" />
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarDays className="size-3.5" />
            {t.end_date ? `${shortDate(t.start_date)} → ${shortDate(t.end_date)}` : dayLabel(t.start_date, true)}
          </span>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-2 text-lg font-semibold">
          {t.departure} <ArrowRight className="size-4 text-muted-foreground" /> {t.destination}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="flex items-center gap-2.5 rounded-xl bg-foreground/[0.04] px-3 py-2">
            <CarFront className="size-4 shrink-0 text-transport" />
            <div className="min-w-0">
              {t.vehicle_plate ? (
                <>
                  <p className="font-mono text-sm font-semibold">{t.vehicle_plate}</p>
                  <p className="truncate text-xs text-muted-foreground">{t.vehicle_model}</p>
                </>
              ) : (
                <p className="text-sm text-vo">Véhicule à renseigner</p>
              )}
            </div>
          </div>
          {t.km !== null && (
            <div className="flex items-center gap-2.5 rounded-xl bg-foreground/[0.04] px-3 py-2">
              <Gauge className="size-4 shrink-0 text-transport" />
              <p className="text-sm font-semibold">{t.km.toLocaleString("fr-FR")} km</p>
            </div>
          )}
        </div>
        {t.notes && <p className="mt-3 text-sm text-muted-foreground">{t.notes}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`${base}/${t.id}/modifier`} className={cn(buttonVariants({ variant: "outline" }), "h-9 rounded-xl")}>
            <Pencil /> Modifier
          </Link>
          <DeleteTripButton id={t.id} back={back} tickets={t.tickets.length} />
        </div>
      </GlassCard>

      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="text-sm font-semibold">
          Tickets carburant <span className="text-muted-foreground">({t.tickets.length})</span>
        </h2>
        <Link href={`${base}/${t.id}/ticket`} className={cn(buttonVariants(), "h-9 rounded-xl")}>
          <ScanLine /> Scanner un ticket
        </Link>
      </div>

      {t.tickets.length === 0 ? (
        <Link href={`${base}/${t.id}/ticket`}>
          <GlassCard interactive accent="transport" className="flex flex-col items-center gap-2 py-10 text-center">
            <Plus className="size-6 text-transport" />
            <p className="text-sm font-medium">Aucun ticket pour ce trajet</p>
            <p className="text-xs text-muted-foreground">
              Scannez chaque ticket carburant : ils s&apos;additionnent dans le total du trajet.
            </p>
          </GlassCard>
        </Link>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {t.tickets.map((tk, i) => {
            const mismatch = tk.ocr_amount !== null && Math.abs(tk.ocr_amount - tk.amount_ttc) > 0.01;
            return (
              <GlassCard key={tk.id} flush className="overflow-hidden">
                <a href={`/api/pdf/ticket/${tk.id}`} target="_blank" rel="noreferrer" className="block bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element -- image protégée servie par l'API */}
                  <img
                    src={`/api/tickets/${tk.id}/image`}
                    alt={`Ticket ${i + 1}`}
                    loading="lazy"
                    className="h-44 w-full object-contain object-top p-2"
                  />
                </a>
                <div className="space-y-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">
                        Ticket {i + 1} · {shortDate(tk.ticket_date)}
                      </p>
                      <p className="truncate text-sm font-medium">{tk.station ?? "Station non précisée"}</p>
                      <p className="text-xs text-muted-foreground">
                        {[tk.fuel_type, tk.liters !== null ? liters(tk.liters) : null].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </div>
                    <p className="text-lg font-semibold tabular-nums">{euro(tk.amount_ttc)}</p>
                  </div>
                  {mismatch ? (
                    <p className="flex items-center gap-1.5 rounded-lg bg-vo/10 px-2 py-1 text-xs text-vo">
                      <TriangleAlert className="size-3.5 shrink-0" /> Lu sur le ticket : {euro(tk.ocr_amount!)} — à vérifier
                    </p>
                  ) : tk.ocr_status === "done" ? (
                    <p className="flex items-center gap-1.5 text-xs text-success">
                      <Sparkles className="size-3.5" /> Montant vérifié par la lecture automatique
                    </p>
                  ) : null}
                  <div className="flex gap-1.5">
                    <a
                      href={`/api/pdf/ticket/${tk.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "flex-1 rounded-lg")}
                    >
                      <FileText /> PDF A4
                    </a>
                    <Link
                      href={`${base}/${t.id}/tickets/${tk.id}`}
                      className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "rounded-lg")}
                    >
                      <Pencil /> Modifier
                    </Link>
                  </div>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      <GlassCard className="border-transport/40 bg-transport/[0.07] p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wide text-transport uppercase">Total du trajet</p>
            <p className="text-xs text-muted-foreground">
              {t.tickets.length} ticket{t.tickets.length > 1 ? "s" : ""}
              {t.liters_total > 0 ? ` · ${liters(t.liters_total)}` : ""}
            </p>
          </div>
          <p className="text-2xl font-bold tabular-nums">{euro(t.total)}</p>
        </div>
      </GlassCard>
    </div>
  );
}
