"use client";

import { CircleAlert, CircleCheck, Loader2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, FormMessage, inputClass } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { Availability } from "@/lib/data/transport";
import type { TransportType } from "@/lib/data/types";
import { fromParisInputValue, toParisInputValue } from "@/lib/format";
import { assignMission, checkAvailability } from "@/lib/transport/actions";
import { cn } from "@/lib/utils";

type Option = { id: string; label: string; sub?: string };

function AvailabilityHint({ a }: { a?: Availability }) {
  if (!a) return null;
  return a.available ? (
    <span className="inline-flex items-center gap-1 text-[11px] font-normal text-success">
      <CircleCheck className="size-3" /> Disponible
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-[11px] font-normal text-danger">
      <CircleAlert className="size-3" /> {a.reason}
    </span>
  );
}

/** Affectation chauffeur + porteur, avec contrôle des disponibilités sur le créneau. */
export function AssignPanel({
  missionId,
  transportType,
  vehiclesCount,
  initial,
  drivers,
  trucks,
}: {
  missionId: string;
  transportType: TransportType;
  vehiclesCount: number;
  initial: { driverId: string | null; truckId: string | null; pickupAt: string | null; deliveryAt: string | null };
  drivers: Option[];
  trucks: (Option & { capacity: number })[];
}) {
  const [pickupAt, setPickupAt] = useState(toParisInputValue(initial.pickupAt));
  const [deliveryAt, setDeliveryAt] = useState(toParisInputValue(initial.deliveryAt));
  const [driverId, setDriverId] = useState(initial.driverId ?? "");
  const [truckId, setTruckId] = useState(initial.truckId ?? "");
  const [avail, setAvail] = useState<{ drivers: Availability[]; trucks: Availability[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const needsTruck = transportType !== "chauffeur";

  // Recalcul des disponibilités quand le créneau change
  useEffect(() => {
    const s = fromParisInputValue(pickupAt);
    const e = fromParisInputValue(deliveryAt) ?? s;
    if (!s || !e) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const res = await checkAvailability(s, e, missionId);
      if (!cancelled) setAvail(res);
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [pickupAt, deliveryAt, missionId]);

  const dA = avail?.drivers.find((x) => x.id === driverId);
  const tA = avail?.trucks.find((x) => x.id === truckId);
  const truck = trucks.find((t) => t.id === truckId);
  const overCapacity = truck && vehiclesCount > truck.capacity;

  function save() {
    setError(null);
    start(async () => {
      const res = await assignMission(missionId, {
        driverId: driverId || null,
        truckId: needsTruck ? truckId || null : null,
        plannedPickupAt: fromParisInputValue(pickupAt),
        plannedDeliveryAt: fromParisInputValue(deliveryAt),
      });
      if (!res.ok) return setError(res.error);
      toast.success("Affectation enregistrée");
    });
  }

  const label = (o: Option, a?: Availability) => `${o.label}${o.sub ? ` · ${o.sub}` : ""}${a && !a.available ? ` — ${a.reason}` : ""}`;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        <Field label="Enlèvement">
          <input type="datetime-local" className={inputClass} value={pickupAt} onChange={(e) => setPickupAt(e.target.value)} />
        </Field>
        <Field label="Livraison">
          <input
            type="datetime-local"
            className={inputClass}
            value={deliveryAt}
            min={pickupAt || undefined}
            onChange={(e) => setDeliveryAt(e.target.value)}
          />
        </Field>
      </div>
      <Field label="Chauffeur" hint={<AvailabilityHint a={dA} />}>
        <select
          className={cn(inputClass, dA && !dA.available && "border-danger/60")}
          value={driverId}
          onChange={(e) => setDriverId(e.target.value)}
        >
          <option value="">— Non affecté —</option>
          {drivers.map((d) => {
            const a = avail?.drivers.find((x) => x.id === d.id);
            return (
              <option key={d.id} value={d.id}>
                {label(d, a)}
              </option>
            );
          })}
        </select>
      </Field>
      {needsTruck && (
        <Field label="Porteur" hint={<AvailabilityHint a={tA} />}>
          <select
            className={cn(inputClass, ((tA && !tA.available) || overCapacity) && "border-danger/60")}
            value={truckId}
            onChange={(e) => setTruckId(e.target.value)}
          >
            <option value="">— Non affecté —</option>
            {trucks.map((t) => {
              const a = avail?.trucks.find((x) => x.id === t.id);
              return (
                <option key={t.id} value={t.id}>
                  {label(t, a)}
                </option>
              );
            })}
          </select>
        </Field>
      )}
      {overCapacity && (
        <p className="text-xs text-danger">
          Capacité du porteur dépassée : {vehiclesCount} véhicules pour {truck.capacity} place(s).
        </p>
      )}
      {!pickupAt && <p className="text-xs text-muted-foreground">Indiquez le créneau pour vérifier les disponibilités.</p>}
      {error && <FormMessage type="error">{error}</FormMessage>}
      <Button onClick={save} disabled={saving || !!overCapacity} className="h-9 w-full rounded-xl">
        {saving && <Loader2 className="animate-spin" />}
        Enregistrer l&apos;affectation
      </Button>
    </div>
  );
}
