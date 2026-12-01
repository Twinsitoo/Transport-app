"use client";

import { Loader2, TrendingDown, Truck } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AddressInput } from "@/components/forms/address-input";
import { Field, inputClass } from "@/components/forms/field";
import { StatusBadge } from "@/components/glass";
import { Button } from "@/components/ui/button";
import { formatEuro } from "@/lib/format";
import { MISSION_STATUS, type MissionStatus } from "@/lib/status";
import { createRepatriationMission, updateVehicle } from "@/lib/vo/actions";

/** Suggestion de baisse de prix pour un véhicule dormant. */
export function DormantSuggestion({
  vehicleId,
  days,
  threshold,
  currentPrice,
  suggested,
  dropPct,
}: {
  vehicleId: string;
  days: number;
  threshold: number;
  currentPrice: number;
  suggested: number;
  dropPct: number;
}) {
  const [pending, start] = useTransition();
  return (
    <div className="rounded-2xl bg-danger/[0.08] p-4 ring-1 ring-danger/25">
      <p className="flex items-center gap-2 text-sm font-semibold text-danger">
        <TrendingDown className="size-4" /> Stock dormant : {days} jours
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        Au-delà de {threshold} jours. Baisse suggérée de {dropPct.toLocaleString("fr-FR")} % (sans passer sous le prix de revient + 5 %).
      </p>
      <p className="mt-3 text-sm">
        <span className="text-muted-foreground line-through">{formatEuro(currentPrice)}</span>
        <span className="ml-2 text-lg font-bold">{formatEuro(suggested)}</span>
      </p>
      <Button
        size="sm"
        variant="outline"
        className="mt-3 w-full rounded-lg"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await updateVehicle(vehicleId, { target_sale_price: suggested });
            if (res.ok) toast.success(`Prix affiché : ${formatEuro(suggested)}`);
            else toast.error(res.error);
          })
        }
      >
        {pending && <Loader2 className="animate-spin" />}
        Appliquer ce prix
      </Button>
    </div>
  );
}

/** Rapatriement du véhicule acheté : crée une mission de transport (plateau) vers l'entreprise. */
export function RepatriationCard({
  vehicleId,
  missions,
  canCreate,
  canOpenMissions,
}: {
  vehicleId: string;
  missions: { id: string; number: number; status: MissionStatus }[];
  canCreate: boolean;
  canOpenMissions: boolean;
}) {
  const [address, setAddress] = useState("");
  const [date, setDate] = useState("");
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  return (
    <div>
      {missions.length > 0 && (
        <ul className="mb-3 space-y-2">
          {missions.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-2 rounded-xl bg-foreground/[0.04] px-3 py-2 text-sm">
              {canOpenMissions ? (
                <Link href={`/transport/missions/${m.id}`} className="font-medium hover:underline">
                  Mission #{m.number}
                </Link>
              ) : (
                <span className="font-medium">Mission #{m.number}</span>
              )}
              <StatusBadge map={MISSION_STATUS} status={m.status} />
            </li>
          ))}
        </ul>
      )}
      {!missions.length && !open && (
        <p className="mb-3 text-sm text-muted-foreground">Aucun transport prévu pour ce véhicule.</p>
      )}
      {canCreate && !open && (
        <Button size="sm" variant="outline" className="w-full rounded-lg" onClick={() => setOpen(true)}>
          <Truck /> Organiser le rapatriement
        </Button>
      )}
      {open && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await createRepatriationMission(vehicleId, { pickupAddress: address, pickupDate: date || null });
              if (!res.ok) return void toast.error(res.error);
              toast.success(`Mission #${res.data?.number} créée`, { description: "L'exploitation va affecter un chauffeur." });
              setOpen(false);
            });
          }}
        >
          <Field label="Adresse d'enlèvement" required>
            <AddressInput value={address} onChange={setAddress} required />
          </Field>
          <Field label="Date souhaitée">
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" size="sm" className="rounded-lg" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" size="sm" className="flex-1 rounded-lg" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              Créer la mission
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
