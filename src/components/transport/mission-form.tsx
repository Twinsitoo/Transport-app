"use client";

import { Calculator, Loader2, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AddressInput } from "@/components/forms/address-input";
import { Field, FormMessage, inputClass, textareaClass, Toggle } from "@/components/forms/field";
import { GlassCard, GlassCardHeader } from "@/components/glass";
import { Button } from "@/components/ui/button";
import type { TransportType } from "@/lib/data/types";
import { formatEuro, fromParisInputValue } from "@/lib/format";
import { MAX_VEHICLES } from "@/lib/pricing";
import { createMission, estimateQuote, type EstimateResult } from "@/lib/transport/actions";
import { QuoteSummary } from "./quote-summary";
import { TransportTypePicker } from "./transport-type-picker";

type VehicleLine = { make: string; model: string; plate: string; is_rolling: boolean };
const emptyVehicle = (): VehicleLine => ({ make: "", model: "", plate: "", is_rolling: true });

/** Création directe d'une mission (sans passer par une demande). */
export function MissionForm({ clients }: { clients: { id: string; display_name: string }[] }) {
  const router = useRouter();
  const [clientId, setClientId] = useState("");
  const [type, setType] = useState<TransportType>("porte_voitures");
  const [urgent, setUrgent] = useState(false);
  const [pickup, setPickup] = useState("");
  const [pickupContact, setPickupContact] = useState("");
  const [pickupPhone, setPickupPhone] = useState("");
  const [delivery, setDelivery] = useState("");
  const [deliveryContact, setDeliveryContact] = useState("");
  const [deliveryPhone, setDeliveryPhone] = useState("");
  const [pickupAt, setPickupAt] = useState("");
  const [deliveryAt, setDeliveryAt] = useState("");
  const [vehicles, setVehicles] = useState<VehicleLine[]>([emptyVehicle()]);
  const [price, setPrice] = useState("");
  const [notes, setNotes] = useState("");
  const [estimate, setEstimate] = useState<EstimateResult | null>(null);
  const [estimating, startEstimate] = useTransition();
  const [saving, startSave] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const max = MAX_VEHICLES[type];
  const setVehicle = (i: number, patch: Partial<VehicleLine>) =>
    setVehicles((vs) => vs.map((v, j) => (j === i ? { ...v, ...patch } : v)));

  function calculate() {
    startEstimate(async () => {
      const res = await estimateQuote({
        pickup,
        delivery,
        transportType: type,
        vehiclesCount: vehicles.length,
        isUrgent: urgent,
        nonRolling: vehicles.some((v) => !v.is_rolling),
      });
      setEstimate(res);
      if (res.ok) {
        setPrice(String(res.quote.priceHt));
        setPickup(res.pickup.label);
        setDelivery(res.delivery.label);
      }
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const est = estimate?.ok ? estimate : null;
    startSave(async () => {
      const res = await createMission({
        client_id: clientId || null,
        transport_type: type,
        is_urgent: urgent,
        pickup_address: pickup,
        pickup_city: est?.pickup.city ?? null,
        pickup_lat: est?.pickup.lat ?? null,
        pickup_lng: est?.pickup.lng ?? null,
        pickup_contact: pickupContact || null,
        pickup_phone: pickupPhone || null,
        delivery_address: delivery,
        delivery_city: est?.delivery.city ?? null,
        delivery_lat: est?.delivery.lat ?? null,
        delivery_lng: est?.delivery.lng ?? null,
        delivery_contact: deliveryContact || null,
        delivery_phone: deliveryPhone || null,
        planned_pickup_at: fromParisInputValue(pickupAt),
        planned_delivery_at: fromParisInputValue(deliveryAt),
        distance_km: est?.route.distanceKm ?? null,
        price_ht: price ? Number(price.replace(",", ".")) : null,
        notes: notes || null,
        vehicles: vehicles.map((v) => ({
          make: v.make.trim(),
          model: v.model.trim() || null,
          plate: v.plate.trim().toUpperCase() || null,
          is_rolling: v.is_rolling,
        })),
      });
      if (!res.ok) return setError(res.error);
      toast.success("Mission créée");
      router.push(`/transport/missions/${res.data?.id}`);
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <GlassCard>
          <GlassCardHeader title="Client et transport" />
          <Field label="Client" className="mb-4">
            <select className={inputClass} value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">— Sans client (mission interne) —</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.display_name}
                </option>
              ))}
            </select>
          </Field>
          <TransportTypePicker
            value={type}
            onChange={(v) => {
              setType(v);
              setVehicles((vs) => vs.slice(0, MAX_VEHICLES[v]));
            }}
          />
          <div className="mt-2">
            <Toggle checked={urgent} onChange={setUrgent} label="Mission urgente" />
          </div>
        </GlassCard>

        <GlassCard>
          <GlassCardHeader title="Enlèvement et livraison" />
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <Field label="Adresse d'enlèvement" required>
                <AddressInput value={pickup} onChange={setPickup} required />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Contact sur place">
                  <input className={inputClass} value={pickupContact} onChange={(e) => setPickupContact(e.target.value)} />
                </Field>
                <Field label="Téléphone">
                  <input type="tel" className={inputClass} value={pickupPhone} onChange={(e) => setPickupPhone(e.target.value)} />
                </Field>
              </div>
              <Field label="Enlèvement prévu le">
                <input type="datetime-local" className={inputClass} value={pickupAt} onChange={(e) => setPickupAt(e.target.value)} />
              </Field>
            </div>
            <div className="space-y-3">
              <Field label="Adresse de livraison" required>
                <AddressInput value={delivery} onChange={setDelivery} required />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Contact sur place">
                  <input className={inputClass} value={deliveryContact} onChange={(e) => setDeliveryContact(e.target.value)} />
                </Field>
                <Field label="Téléphone">
                  <input type="tel" className={inputClass} value={deliveryPhone} onChange={(e) => setDeliveryPhone(e.target.value)} />
                </Field>
              </div>
              <Field label="Livraison prévue le">
                <input
                  type="datetime-local"
                  className={inputClass}
                  value={deliveryAt}
                  min={pickupAt || undefined}
                  onChange={(e) => setDeliveryAt(e.target.value)}
                />
              </Field>
            </div>
          </div>
        </GlassCard>

        <GlassCard>
          <GlassCardHeader
            title={`Véhicules (${vehicles.length}/${max})`}
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-lg"
                disabled={vehicles.length >= max}
                onClick={() => setVehicles((vs) => [...vs, emptyVehicle()])}
              >
                <Plus /> Ajouter
              </Button>
            }
          />
          <ul className="space-y-3">
            {vehicles.map((v, i) => (
              <li key={i} className="grid gap-2 rounded-xl bg-foreground/[0.03] p-3 sm:grid-cols-[1fr_1fr_140px_auto_auto] sm:items-end">
                <Field label="Marque" required>
                  <input className={inputClass} value={v.make} onChange={(e) => setVehicle(i, { make: e.target.value })} required />
                </Field>
                <Field label="Modèle">
                  <input className={inputClass} value={v.model} onChange={(e) => setVehicle(i, { model: e.target.value })} />
                </Field>
                <Field label="Immatriculation">
                  <input
                    className={`${inputClass} uppercase`}
                    placeholder="AB-123-CD"
                    value={v.plate}
                    onChange={(e) => setVehicle(i, { plate: e.target.value })}
                  />
                </Field>
                <label className="flex h-10 items-center gap-2 text-sm whitespace-nowrap">
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--primary)]"
                    checked={!v.is_rolling}
                    onChange={(e) => setVehicle(i, { is_rolling: !e.target.checked })}
                  />
                  Non roulant
                </label>
                <button
                  type="button"
                  aria-label="Retirer ce véhicule"
                  disabled={vehicles.length === 1}
                  onClick={() => setVehicles((vs) => vs.filter((_, j) => j !== i))}
                  className="grid size-10 place-items-center rounded-xl text-muted-foreground hover:bg-danger/10 hover:text-danger disabled:opacity-30"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
          <Field label="Notes internes" className="mt-4">
            <textarea className={textareaClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </GlassCard>
      </div>

      <div className="lg:sticky lg:top-24 lg:self-start">
        <GlassCard accent="transport">
          <GlassCardHeader
            title="Prix"
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-lg"
                disabled={estimating || pickup.length < 5 || delivery.length < 5}
                onClick={calculate}
              >
                {estimating ? <Loader2 className="animate-spin" /> : <Calculator />} Calculer
              </Button>
            }
          />
          <QuoteSummary estimate={estimate} loading={estimating} />
          <Field label="Prix HT retenu (€)" className="mt-4" hint={price ? formatEuro(Number(price) * 1.2, true) + " TTC" : undefined}>
            <input
              inputMode="decimal"
              className={inputClass}
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/[^\d.,]/g, ""))}
              placeholder="Calculé ou saisi"
            />
          </Field>
          {error && (
            <div className="mt-4">
              <FormMessage type="error">{error}</FormMessage>
            </div>
          )}
          <Button type="submit" disabled={saving} className="mt-5 h-10 w-full rounded-xl">
            {saving && <Loader2 className="animate-spin" />}
            Créer la mission
          </Button>
        </GlassCard>
      </div>
    </form>
  );
}
