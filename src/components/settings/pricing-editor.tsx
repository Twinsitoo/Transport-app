"use client";

import { Car, Loader2, Save, Truck, UserRound, type LucideIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, inputClass, Toggle } from "@/components/forms/field";
import { GlassCard, GlassCardHeader } from "@/components/glass";
import { Button } from "@/components/ui/button";
import type { TransportType } from "@/lib/data/types";
import { formatEuro } from "@/lib/format";
import { computeQuote, MAX_VEHICLES, TRANSPORT_TYPE_LABELS, type PricingRule } from "@/lib/pricing";
import { savePricingRule } from "@/lib/settings/actions";

const ICONS: Record<TransportType, LucideIcon> = { porte_voitures: Truck, plateau: Car, chauffeur: UserRound };
const ORDER: TransportType[] = ["porte_voitures", "plateau", "chauffeur"];

type Draft = Record<Exclude<keyof PricingRule, "transport_type" | "is_active">, string> & { is_active: boolean };

const toDraft = (r: PricingRule): Draft => ({
  label: r.label,
  base_price: String(r.base_price),
  price_per_km: String(r.price_per_km),
  min_price: String(r.min_price),
  extra_vehicle_discount_pct: String(r.extra_vehicle_discount_pct),
  urgency_multiplier: String(r.urgency_multiplier),
  non_rolling_surcharge: String(r.non_rolling_surcharge),
  is_active: r.is_active,
});
const num = (v: string) => Number(v.replace(/\s/g, "").replace(",", "."));
const fromDraft = (type: TransportType, d: Draft): PricingRule => ({
  transport_type: type,
  label: d.label,
  base_price: num(d.base_price),
  price_per_km: num(d.price_per_km),
  min_price: num(d.min_price),
  extra_vehicle_discount_pct: num(d.extra_vehicle_discount_pct),
  urgency_multiplier: num(d.urgency_multiplier),
  non_rolling_surcharge: num(d.non_rolling_surcharge),
  is_active: d.is_active,
});

/** Grille tarifaire du transport : édition par type + simulation en direct. */
export function PricingEditor({ rules }: { rules: PricingRule[] }) {
  const [drafts, setDrafts] = useState<Record<TransportType, Draft>>(
    () => Object.fromEntries(ORDER.map((t) => [t, toDraft(rules.find((r) => r.transport_type === t)!)])) as Record<TransportType, Draft>,
  );
  const [km, setKm] = useState(300);
  const [count, setCount] = useState(1);
  const [urgent, setUrgent] = useState(false);
  const [nonRolling, setNonRolling] = useState(false);
  const [saving, setSaving] = useState<TransportType | null>(null);
  const [, start] = useTransition();

  const set = (t: TransportType, k: keyof Draft, v: string | boolean) => setDrafts((d) => ({ ...d, [t]: { ...d[t], [k]: v } }));

  function save(t: TransportType) {
    setSaving(t);
    start(async () => {
      const res = await savePricingRule(t, fromDraft(t, drafts[t]));
      setSaving(null);
      if (res.ok) toast.success(`Tarif « ${drafts[t].label} » enregistré`);
      else toast.error(res.error);
    });
  }

  return (
    <div className="space-y-4">
      <GlassCard>
        <GlassCardHeader
          title="Simulation"
          description="Prix HT calculés avec la grille ci-dessous (formulaire public, saisie interne)"
        />
        <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <Field label={`Distance : ${km.toLocaleString("fr-FR")} km`}>
              <input type="range" min={10} max={1200} step={10} value={km} onChange={(e) => setKm(Number(e.target.value))} className="w-full accent-[var(--primary)]" />
            </Field>
            <Field label="Véhicules">
              <input type="number" min={1} max={8} value={count} onChange={(e) => setCount(Math.min(8, Math.max(1, Number(e.target.value) || 1)))} className={`${inputClass} w-24`} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-1">
            <Toggle checked={urgent} onChange={setUrgent} label="Urgent" />
            <Toggle checked={nonRolling} onChange={setNonRolling} label="Non roulant" />
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {ORDER.map((t) => {
            const rule = fromDraft(t, drafts[t]);
            const n = Math.min(count, MAX_VEHICLES[t]);
            const q = computeQuote({ distanceKm: km, transportType: t, vehiclesCount: n, isUrgent: urgent, nonRolling }, rule);
            const Icon = ICONS[t];
            return (
              <div key={t} className={`rounded-xl p-3 ring-1 ${rule.is_active ? "bg-transport/[0.07] ring-transport/25" : "bg-foreground/[0.03] opacity-60 ring-border"}`}>
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Icon className="size-4 text-transport" /> {TRANSPORT_TYPE_LABELS[t]}
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{formatEuro(q.priceHt)}</p>
                <p className="text-xs text-muted-foreground">
                  {n < count ? `limité à ${n} véhicule · ` : ""}
                  {formatEuro(q.priceTtc)} TTC · {rule.is_active ? "proposé" : "désactivé"}
                </p>
              </div>
            );
          })}
        </div>
      </GlassCard>

      <div className="grid gap-4 xl:grid-cols-3">
        {ORDER.map((t) => {
          const d = drafts[t];
          const Icon = ICONS[t];
          return (
            <GlassCard key={t}>
              <div className="mb-4 flex items-start justify-between gap-3">
                <p className="flex items-center gap-2 font-semibold">
                  <Icon className="size-4.5 text-transport" /> {TRANSPORT_TYPE_LABELS[t]}
                </p>
                <Toggle checked={d.is_active} onChange={(v) => set(t, "is_active", v)} label="Proposé" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Libellé" className="col-span-2">
                  <input className={inputClass} value={d.label} onChange={(e) => set(t, "label", e.target.value)} />
                </Field>
                <Field label="Forfait (€ HT)">
                  <input className={inputClass} inputMode="decimal" value={d.base_price} onChange={(e) => set(t, "base_price", e.target.value)} />
                </Field>
                <Field label="Prix au km (€ HT)">
                  <input className={inputClass} inputMode="decimal" value={d.price_per_km} onChange={(e) => set(t, "price_per_km", e.target.value)} />
                </Field>
                <Field label="Prix plancher (€ HT)">
                  <input className={inputClass} inputMode="decimal" value={d.min_price} onChange={(e) => set(t, "min_price", e.target.value)} />
                </Field>
                <Field label="Coef. urgence">
                  <input className={inputClass} inputMode="decimal" value={d.urgency_multiplier} onChange={(e) => set(t, "urgency_multiplier", e.target.value)} />
                </Field>
                <Field label="Remise véh. suppl. (%)">
                  <input className={inputClass} inputMode="decimal" value={d.extra_vehicle_discount_pct} onChange={(e) => set(t, "extra_vehicle_discount_pct", e.target.value)} />
                </Field>
                <Field label="Non roulant (€ / véh.)">
                  <input className={inputClass} inputMode="decimal" value={d.non_rolling_surcharge} onChange={(e) => set(t, "non_rolling_surcharge", e.target.value)} />
                </Field>
              </div>
              <Button className="mt-4 h-9 w-full rounded-xl" disabled={saving === t} onClick={() => save(t)}>
                {saving === t ? <Loader2 className="animate-spin" /> : <Save />} Enregistrer
              </Button>
            </GlassCard>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Prix = max(plancher, forfait + km × prix au km) ; chaque véhicule supplémentaire avec remise ; + supplément non roulant ; × coefficient
        d&apos;urgence ; arrondi aux 5 €.
      </p>
    </div>
  );
}
