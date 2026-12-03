"use client";

import { Loader2, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, FormMessage, Toggle, inputClass, textareaClass } from "@/components/forms/field";
import { GlassCard } from "@/components/glass";
import { Button } from "@/components/ui/button";
import type { LogDriver } from "@/lib/data/trips";
import type { Trip } from "@/lib/data/types";
import { saveTrip } from "@/lib/trips/actions";
import { normalizePlate } from "@/lib/trips/format";
import { cn } from "@/lib/utils";

type Props = {
  drivers: LogDriver[];
  isBoss: boolean;
  defaultDriverId: string | null;
  vehicles: { plate: string; model: string }[];
  /** Date du jour (Paris), fournie par le serveur. */
  today: string;
  trip?: Trip;
  /** Racine des pages trajets (« /trajets » ou « /chauffeur/trajets »). */
  base: string;
};

/** Saisie d'un trajet : qui, où, quand, quel véhicule (immatriculation + modèle exact). */
export function TripForm({ drivers, isBoss, defaultDriverId, vehicles, today, trip, base }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [driverId, setDriverId] = useState(trip?.driver_id ?? defaultDriverId ?? "");
  const [startDate, setStartDate] = useState(trip?.start_date ?? today);
  const [multi, setMulti] = useState(!!trip?.end_date);
  const [endDate, setEndDate] = useState(trip?.end_date ?? "");
  const [departure, setDeparture] = useState(trip?.departure ?? "");
  const [destination, setDestination] = useState(trip?.destination ?? "");
  const [plate, setPlate] = useState(trip?.vehicle_plate ?? "");
  const [model, setModel] = useState(trip?.vehicle_model ?? "");
  const [km, setKm] = useState(trip?.km != null ? String(trip.km) : "");
  const [notes, setNotes] = useState(trip?.notes ?? "");
  // Patron : trajet prévu, complété ensuite par le conducteur (véhicule, km, tickets).
  const [planned, setPlanned] = useState(trip ? trip.completed_at === null : isBoss);
  const vehicleOptional = planned && isBoss;

  const onPlate = (v: string) => {
    setPlate(v);
    const known = vehicles.find((x) => x.plate === normalizePlate(v));
    if (known && !model) setModel(known.model);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await saveTrip(
        {
          driverId,
          startDate,
          endDate: multi && endDate ? endDate : null,
          departure,
          destination,
          plate,
          model,
          km: km.trim() ? Number(km.replace(",", ".")) : null,
          notes,
          planned,
        },
        trip?.id,
      );
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(
        trip
          ? "Trajet modifié."
          : planned
            ? `Trajet prévu pour ${drivers.find((d) => d.id === driverId)?.name ?? "le conducteur"}, à compléter de son côté.`
            : "Trajet enregistré. Ajoutez maintenant les tickets carburant.",
      );
      router.push(`${base}/${res.data!.id}`);
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <GlassCard className="space-y-4">
        {isBoss ? (
          <Field label="Conducteur" required>
            <div className="flex flex-wrap gap-2">
              {drivers.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDriverId(d.id)}
                  aria-pressed={driverId === d.id}
                  className={cn(
                    "inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors",
                    driverId === d.id ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-foreground/[0.06]",
                  )}
                >
                  <span className="size-2.5 rounded-full" style={{ background: d.color }} /> {d.name}
                </button>
              ))}
            </div>
          </Field>
        ) : null}
        {isBoss && !trip && (
          <Toggle
            checked={planned}
            onChange={setPlanned}
            label="À compléter par le conducteur"
            description="Vous notez qui, où et quand ; le conducteur ajoute le véhicule, les km et ses tickets, puis valide."
          />
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={multi ? "Date de départ" : "Date du trajet"} required>
            <input type="date" className={inputClass} value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </Field>
          {multi ? (
            <Field
              label="Date de fin"
              required
              hint={
                <button type="button" className="text-transport hover:underline" onClick={() => setMulti(false)}>
                  Un seul jour
                </button>
              }
            >
              <input
                type="date"
                className={inputClass}
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </Field>
          ) : (
            <div className="flex items-end">
              <button type="button" className="h-10 text-sm text-transport hover:underline" onClick={() => setMulti(true)}>
                + Trajet sur plusieurs jours
              </button>
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Départ (ville / adresse)" required>
            <input
              className={inputClass}
              value={departure}
              onChange={(e) => setDeparture(e.target.value)}
              placeholder="Lyon"
              required
            />
          </Field>
          <Field label="Arrivée (ville / adresse)" required>
            <input
              className={inputClass}
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Marseille"
              required
            />
          </Field>
        </div>
      </GlassCard>

      <GlassCard className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <Field label="Immatriculation" required={!vehicleOptional} hint={vehicleOptional ? "facultatif" : undefined}>
            <input
              className={cn(inputClass, "font-mono uppercase")}
              value={plate}
              list="trip-plates"
              autoCapitalize="characters"
              onChange={(e) => onPlate(e.target.value)}
              onBlur={() => plate && setPlate(normalizePlate(plate))}
              placeholder="AB-123-CD"
              required={!vehicleOptional}
            />
            <datalist id="trip-plates">
              {vehicles.map((v) => (
                <option key={v.plate} value={v.plate}>
                  {v.model}
                </option>
              ))}
            </datalist>
          </Field>
          <Field label="Modèle exact du véhicule" required={!vehicleOptional} hint={vehicleOptional ? "facultatif" : undefined}>
            <input
              className={inputClass}
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Renault Master III 2.3 dCi 135"
              required={!vehicleOptional}
              minLength={3}
            />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <Field label="Kilomètres (facultatif)">
            <input
              className={inputClass}
              inputMode="numeric"
              value={km}
              onChange={(e) => setKm(e.target.value)}
              placeholder="320"
            />
          </Field>
          <Field label="Remarque (facultatif)">
            <textarea
              className={cn(textareaClass, "min-h-10")}
              rows={1}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
        </div>
      </GlassCard>

      {error && <FormMessage type="error">{error}</FormMessage>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" className="h-10 rounded-xl" onClick={() => router.back()}>
          Annuler
        </Button>
        <Button type="submit" className="h-10 rounded-xl px-5" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />} {trip ? "Enregistrer" : planned ? "Prévoir le trajet" : "Enregistrer le trajet"}
        </Button>
      </div>
    </form>
  );
}
