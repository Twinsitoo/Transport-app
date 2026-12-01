"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, FormMessage, inputClass, textareaClass } from "@/components/forms/field";
import { GlassCard, GlassCardHeader } from "@/components/glass";
import { Button } from "@/components/ui/button";
import type { Energy, Gearbox, VehicleStock } from "@/lib/data/types";
import type { VoLookups } from "@/lib/data/vo";
import { cn } from "@/lib/utils";
import { createVehicle, updateVehicle } from "@/lib/vo/actions";
import { ENERGY_LABELS, GEARBOX_LABELS } from "@/lib/vo/labels";
import { MarginBreakdown } from "./margin-card";
import { OptionsInput } from "./options-input";

type FormState = {
  status: "repere" | "achete";
  make: string;
  model: string;
  version: string;
  vin: string;
  plate: string;
  first_registration: string;
  year: string;
  mileage: string;
  energy: Energy | "";
  gearbox: Gearbox | "";
  color: string;
  doors: string;
  seats: string;
  fiscal_power: string;
  power_hp: string;
  options: string[];
  source: string;
  supplier_id: string;
  spotted_at: string;
  purchase_date: string;
  purchase_price: string;
  target_sale_price: string;
  vat_regime: "normal" | "marge";
  notes: string;
};

const s = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : String(v));
const n = (v: string) => (v.trim() === "" ? null : Number(v.replace(/\s/g, "").replace(",", ".")));
const d = (v: string) => (v.trim() === "" ? null : v);

function fromVehicle(v?: VehicleStock): FormState {
  return {
    status: v?.status === "repere" ? "repere" : "achete",
    make: s(v?.make),
    model: s(v?.model),
    version: s(v?.version),
    vin: s(v?.vin),
    plate: s(v?.plate),
    first_registration: s(v?.first_registration),
    year: s(v?.year),
    mileage: s(v?.mileage),
    energy: v?.energy ?? "",
    gearbox: v?.gearbox ?? "",
    color: s(v?.color),
    doors: s(v?.doors),
    seats: s(v?.seats),
    fiscal_power: s(v?.fiscal_power),
    power_hp: s(v?.power_hp),
    options: v?.options ?? [],
    source: s(v?.source),
    supplier_id: s(v?.supplier_id),
    spotted_at: s(v?.spotted_at),
    purchase_date: s(v?.purchase_date),
    purchase_price: s(v?.purchase_price),
    target_sale_price: s(v?.target_sale_price),
    vat_regime: v?.vat_regime ?? "marge",
    notes: s(v?.notes),
  };
}

/**
 * Fiche véhicule (création ou modification) avec calcul de marge en direct.
 * En modification, le statut n'est pas modifiable ici (étapes dédiées).
 */
export function VehicleForm({
  lookups,
  vehicle,
  totalCosts = 0,
}: {
  lookups: Pick<VoLookups, "suppliers">;
  vehicle?: VehicleStock;
  totalCosts?: number;
}) {
  const router = useRouter();
  const editing = !!vehicle;
  const [f, setF] = useState<FormState>(() => fromVehicle(vehicle));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((x) => ({ ...x, [k]: v }));

  function payload() {
    return {
      make: f.make.trim(),
      model: f.model.trim(),
      version: d(f.version),
      vin: d(f.vin),
      plate: d(f.plate),
      first_registration: d(f.first_registration),
      year: n(f.year),
      mileage: n(f.mileage),
      energy: f.energy || null,
      gearbox: f.gearbox || null,
      color: d(f.color),
      doors: n(f.doors),
      seats: n(f.seats),
      fiscal_power: n(f.fiscal_power),
      power_hp: n(f.power_hp),
      options: f.options,
      source: d(f.source),
      supplier_id: d(f.supplier_id),
      spotted_at: d(f.spotted_at),
      purchase_date: d(f.purchase_date),
      purchase_price: n(f.purchase_price),
      target_sale_price: n(f.target_sale_price),
      vat_regime: f.vat_regime,
      notes: d(f.notes),
    };
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      if (editing) {
        const res = await updateVehicle(vehicle.id, payload());
        if (!res.ok) return setError(res.error);
        toast.success("Fiche enregistrée");
      } else {
        if (f.status === "achete" && !f.purchase_price) return setError("Indiquez le prix d'achat d'un véhicule acheté.");
        const res = await createVehicle({ ...payload(), status: f.status });
        if (!res.ok) return setError(res.error);
        toast.success("Véhicule ajouté au stock");
        router.push(`/vehicules/${res.data?.id}`);
      }
    });
  }

  const sectionGrid = "grid gap-4 sm:grid-cols-2 xl:grid-cols-3";

  return (
    <form onSubmit={submit} className={cn("grid gap-4", !editing && "lg:grid-cols-[1fr_340px]")}>
      <div className="space-y-4">
        {!editing && (
          <GlassCard>
            <GlassCardHeader title="Étape" />
            <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["repere", "Repéré", "Véhicule identifié, pas encore acheté"],
                  ["achete", "Acheté", "Le véhicule entre dans le stock"],
                ] as const
              ).map(([value, label, hint]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={f.status === value}
                  onClick={() => set("status", value)}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-all",
                    f.status === value ? "border-vo/60 bg-vo/10" : "border-border bg-foreground/[0.03] hover:border-foreground/20",
                  )}
                >
                  <span className="block text-sm font-medium">{label}</span>
                  <span className="block text-xs text-muted-foreground">{hint}</span>
                </button>
              ))}
            </div>
          </GlassCard>
        )}

        <GlassCard>
          <GlassCardHeader title="Identification" />
          <div className={sectionGrid}>
            <Field label="Marque" required>
              <input className={inputClass} value={f.make} onChange={(e) => set("make", e.target.value)} required />
            </Field>
            <Field label="Modèle" required>
              <input className={inputClass} value={f.model} onChange={(e) => set("model", e.target.value)} required />
            </Field>
            <Field label="Version / finition">
              <input className={inputClass} value={f.version} onChange={(e) => set("version", e.target.value)} placeholder="1.5 dCi 90 Intens" />
            </Field>
            <Field label="Immatriculation">
              <input className={cn(inputClass, "uppercase")} value={f.plate} onChange={(e) => set("plate", e.target.value)} placeholder="AB-123-CD" />
            </Field>
            <Field label="VIN (n° de série)" className="sm:col-span-2 xl:col-span-1">
              <input
                className={cn(inputClass, "font-mono uppercase")}
                value={f.vin}
                maxLength={17}
                onChange={(e) => set("vin", e.target.value)}
                placeholder="17 caractères"
              />
            </Field>
            <Field label="1ʳᵉ mise en circulation">
              <input type="date" className={inputClass} value={f.first_registration} onChange={(e) => set("first_registration", e.target.value)} />
            </Field>
          </div>
        </GlassCard>

        <GlassCard>
          <GlassCardHeader title="Caractéristiques" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="Année">
              <input inputMode="numeric" className={inputClass} value={f.year} onChange={(e) => set("year", e.target.value.replace(/\D/g, ""))} />
            </Field>
            <Field label="Kilométrage">
              <input inputMode="numeric" className={inputClass} value={f.mileage} onChange={(e) => set("mileage", e.target.value.replace(/\D/g, ""))} />
            </Field>
            <Field label="Énergie">
              <select className={inputClass} value={f.energy} onChange={(e) => set("energy", e.target.value as Energy | "")}>
                <option value="">—</option>
                {(Object.keys(ENERGY_LABELS) as Energy[]).map((k) => (
                  <option key={k} value={k}>
                    {ENERGY_LABELS[k]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Boîte">
              <select className={inputClass} value={f.gearbox} onChange={(e) => set("gearbox", e.target.value as Gearbox | "")}>
                <option value="">—</option>
                {(Object.keys(GEARBOX_LABELS) as Gearbox[]).map((k) => (
                  <option key={k} value={k}>
                    {GEARBOX_LABELS[k]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Couleur">
              <input className={inputClass} value={f.color} onChange={(e) => set("color", e.target.value)} />
            </Field>
            <Field label="Puissance (ch)">
              <input inputMode="numeric" className={inputClass} value={f.power_hp} onChange={(e) => set("power_hp", e.target.value.replace(/\D/g, ""))} />
            </Field>
            <Field label="Puissance fiscale (CV)">
              <input inputMode="numeric" className={inputClass} value={f.fiscal_power} onChange={(e) => set("fiscal_power", e.target.value.replace(/\D/g, ""))} />
            </Field>
            <Field label="Portes / places">
              <div className="flex gap-2">
                <input inputMode="numeric" aria-label="Portes" className={inputClass} value={f.doors} onChange={(e) => set("doors", e.target.value.replace(/\D/g, ""))} />
                <input inputMode="numeric" aria-label="Places" className={inputClass} value={f.seats} onChange={(e) => set("seats", e.target.value.replace(/\D/g, ""))} />
              </div>
            </Field>
          </div>
          <Field label="Équipements et options" className="mt-4">
            <OptionsInput value={f.options} onChange={(v) => set("options", v)} />
          </Field>
        </GlassCard>

        <GlassCard>
          <GlassCardHeader title="Achat et vente" />
          <div className={sectionGrid}>
            <Field label="Origine">
              <input className={inputClass} list="vo-sources" value={f.source} onChange={(e) => set("source", e.target.value)} />
              <datalist id="vo-sources">
                {["Particulier", "Enchères", "Reprise client", "Marchand", "Loueur"].map((o) => (
                  <option key={o} value={o} />
                ))}
              </datalist>
            </Field>
            <Field label="Fournisseur">
              <select className={inputClass} value={f.supplier_id} onChange={(e) => set("supplier_id", e.target.value)}>
                <option value="">—</option>
                {lookups.suppliers.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Repéré le">
              <input type="date" className={inputClass} value={f.spotted_at} onChange={(e) => set("spotted_at", e.target.value)} />
            </Field>
            <Field label="Prix d'achat (€)" required={f.status === "achete"}>
              <input inputMode="decimal" className={inputClass} value={f.purchase_price} onChange={(e) => set("purchase_price", e.target.value.replace(/[^\d.,]/g, ""))} />
            </Field>
            <Field label="Acheté le">
              <input type="date" className={inputClass} value={f.purchase_date} onChange={(e) => set("purchase_date", e.target.value)} />
            </Field>
            <Field label="Prix de vente affiché (€)">
              <input inputMode="decimal" className={inputClass} value={f.target_sale_price} onChange={(e) => set("target_sale_price", e.target.value.replace(/[^\d.,]/g, ""))} />
            </Field>
            <Field label="Régime de TVA" className="sm:col-span-2 xl:col-span-3">
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ["marge", "TVA sur marge", "Véhicule acheté à un particulier (art. 297 A CGI)"],
                    ["normal", "TVA normale", "Véhicule acheté avec TVA récupérable"],
                  ] as const
                ).map(([value, label, hint]) => (
                  <label
                    key={value}
                    className={cn(
                      "flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm",
                      f.vat_regime === value ? "border-vo/60 bg-vo/10" : "border-border bg-foreground/[0.03]",
                    )}
                  >
                    <input type="radio" name="vat" className="mt-1 accent-[var(--vo)]" checked={f.vat_regime === value} onChange={() => set("vat_regime", value)} />
                    <span>
                      <span className="block font-medium">{label}</span>
                      <span className="block text-xs text-muted-foreground">{hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </Field>
          </div>
          <Field label="Notes internes" className="mt-4">
            <textarea className={textareaClass} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
          </Field>
        </GlassCard>

        {editing && (
          <div className="flex items-center justify-end gap-3">
            {error && <FormMessage type="error">{error}</FormMessage>}
            <Button type="submit" disabled={pending} className="h-10 rounded-xl px-5">
              {pending && <Loader2 className="animate-spin" />}
              Enregistrer la fiche
            </Button>
          </div>
        )}
      </div>

      {!editing && (
        <div className="lg:sticky lg:top-24 lg:self-start">
          <GlassCard accent="vo">
            <GlassCardHeader title="Marge prévisionnelle" description="Mise à jour en direct" />
            <MarginBreakdown
              purchasePrice={n(f.purchase_price)}
              totalCosts={totalCosts}
              salePrice={n(f.target_sale_price)}
              vatRegime={f.vat_regime}
              saleLabel="Prix de vente affiché"
            />
            <p className="mt-3 text-xs text-muted-foreground">Les frais de remise en état s&apos;ajoutent ensuite, ligne par ligne, sur la fiche.</p>
            {error && (
              <div className="mt-4">
                <FormMessage type="error">{error}</FormMessage>
              </div>
            )}
            <Button type="submit" disabled={pending} className="mt-5 h-10 w-full rounded-xl">
              {pending && <Loader2 className="animate-spin" />}
              Ajouter au stock
            </Button>
          </GlassCard>
        </div>
      )}
    </form>
  );
}
