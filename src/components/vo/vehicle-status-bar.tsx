"use client";

import { Check, ChevronRight, Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, inputClass } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { VEHICLE_STATUS, type VehicleStatus } from "@/lib/status";
import { cn } from "@/lib/utils";
import { changeVehicleStatus } from "@/lib/vo/actions";

const STEPS: VehicleStatus[] = ["repere", "achete", "en_preparation", "en_vente", "reserve", "vendu", "livre"];

/** Cycle du véhicule. Le passage à « Vendu » demande le prix réel et l'acheteur. */
export function VehicleStatusBar({
  vehicleId,
  status,
  targetPrice,
  clients,
}: {
  vehicleId: string;
  status: VehicleStatus;
  targetPrice: number | null;
  clients: { id: string; display_name: string }[];
}) {
  const [pending, start] = useTransition();
  const [saleOpen, setSaleOpen] = useState(false);
  const [soldPrice, setSoldPrice] = useState(targetPrice ? String(targetPrice) : "");
  const [buyer, setBuyer] = useState("");
  const [soldAt, setSoldAt] = useState("");
  const idx = STEPS.indexOf(status);
  const next = idx < STEPS.length - 1 ? STEPS[idx + 1] : null;

  const go = (to: VehicleStatus, sale?: Parameters<typeof changeVehicleStatus>[2]) =>
    start(async () => {
      const res = await changeVehicleStatus(vehicleId, to, sale);
      if (res.ok) {
        toast.success(`Véhicule : ${VEHICLE_STATUS[to].label}`);
        setSaleOpen(false);
      } else toast.error("Changement impossible", { description: res.error });
    });

  return (
    <div>
      <ol className="flex items-center gap-1 overflow-x-auto pb-1">
        {STEPS.map((s, i) => {
          const done = i < idx;
          const current = i === idx;
          return (
            <li key={s} className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={pending || current || s === "vendu"}
                onClick={() => {
                  if (window.confirm(`Passer directement à « ${VEHICLE_STATUS[s].label} » ?`)) go(s);
                }}
                title={s === "vendu" ? "Utilisez « Enregistrer la vente »" : `Passer à « ${VEHICLE_STATUS[s].label} »`}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1 transition-colors",
                  done && "bg-success/12 text-success ring-success/30 hover:bg-success/20",
                  current && "bg-vo/15 text-vo ring-vo/40",
                  !done && !current && "text-muted-foreground ring-border hover:bg-accent",
                )}
              >
                {done ? <Check className="size-3.5" /> : <span className="tabular-nums">{i + 1}</span>}
                {VEHICLE_STATUS[s].label}
              </button>
              {i < STEPS.length - 1 && <ChevronRight className="size-3.5 text-muted-foreground/50" />}
            </li>
          );
        })}
      </ol>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {next && next !== "vendu" && (
          <Button size="sm" className="rounded-lg" disabled={pending} onClick={() => go(next)}>
            {pending ? <Loader2 className="animate-spin" /> : <ChevronRight />}
            Passer à « {VEHICLE_STATUS[next].label} »
          </Button>
        )}
        {(status === "en_vente" || status === "reserve") && (
          <Button
            size="sm"
            className="rounded-lg bg-success text-white hover:bg-success/90"
            disabled={pending}
            onClick={() => {
              // Reprend le prix affiché actuel (il a pu changer depuis l'ouverture de la page)
              if (!saleOpen) setSoldPrice(targetPrice ? String(targetPrice) : "");
              setSaleOpen((o) => !o);
            }}
          >
            Enregistrer la vente
          </Button>
        )}
      </div>

      {saleOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const price = Number(soldPrice.replace(/\s/g, "").replace(",", "."));
            if (!price || price <= 0) return void toast.error("Prix de vente invalide.");
            go("vendu", { soldPrice: price, buyerClientId: buyer || null, soldAt: soldAt || new Date().toISOString().slice(0, 10) });
          }}
          className="mt-4 grid gap-3 rounded-xl bg-success/[0.07] p-4 ring-1 ring-success/25 sm:grid-cols-[1fr_1fr_170px_auto] sm:items-end"
        >
          <Field label="Prix de vente réel TTC (€)" required>
            <input inputMode="decimal" className={inputClass} value={soldPrice} onChange={(e) => setSoldPrice(e.target.value.replace(/[^\d.,\s]/g, ""))} required />
          </Field>
          <Field label="Acheteur">
            <select className={inputClass} value={buyer} onChange={(e) => setBuyer(e.target.value)}>
              <option value="">Particulier (hors CRM)</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.display_name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date de vente">
            <input type="date" className={inputClass} value={soldAt} onChange={(e) => setSoldAt(e.target.value)} />
          </Field>
          <Button type="submit" disabled={pending} className="h-10 rounded-xl">
            {pending && <Loader2 className="animate-spin" />}
            Valider la vente
          </Button>
        </form>
      )}
    </div>
  );
}
