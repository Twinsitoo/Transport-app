/**
 * Calcul automatique du prix d'un transport à partir de la grille tarifaire.
 * Fonction pure : utilisée côté serveur (devis) et côté client (estimation en direct).
 *
 *   prix = max(prix plancher, forfait + €/km × distance)
 *        × (1 + (n-1) × (1 - remise véhicule suppl.))      ← véhicules supplémentaires
 *        + supplément non roulant × n
 *        × coefficient d'urgence                            ← si urgent
 */
import type { TransportType } from "@/lib/data/types";

export type PricingRule = {
  transport_type: TransportType;
  label: string;
  base_price: number;
  price_per_km: number;
  min_price: number;
  extra_vehicle_discount_pct: number;
  urgency_multiplier: number;
  non_rolling_surcharge: number;
  is_active: boolean;
};

export type QuoteInput = {
  distanceKm: number;
  transportType: TransportType;
  vehiclesCount: number;
  isUrgent: boolean;
  nonRolling: boolean;
};

export type QuoteLine = { label: string; amount: number };

export type QuoteResult = {
  priceHt: number;
  vatRate: number;
  priceTtc: number;
  lines: QuoteLine[];
};

export const TRANSPORT_TYPE_LABELS: Record<TransportType, string> = {
  porte_voitures: "Porte-voitures",
  plateau: "Plateau",
  chauffeur: "Convoyage par chauffeur",
};

/** Le plateau et le convoyage par chauffeur transportent un seul véhicule à la fois. */
export const MAX_VEHICLES: Record<TransportType, number> = {
  porte_voitures: 8,
  plateau: 1,
  chauffeur: 1,
};

const round = (n: number, step = 1) => Math.round(n / step) * step;

export function computeQuote(input: QuoteInput, rule: PricingRule, vatRate = 20): QuoteResult {
  const km = Math.max(0, input.distanceKm);
  const n = Math.max(1, Math.round(input.vehiclesCount));
  const lines: QuoteLine[] = [];

  const raw = rule.base_price + rule.price_per_km * km;
  const unit = Math.max(rule.min_price, raw);
  lines.push({
    label:
      raw < rule.min_price
        ? `Prix plancher (${TRANSPORT_TYPE_LABELS[input.transportType]})`
        : `Forfait ${round(rule.base_price)} € + ${km.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} km × ${rule.price_per_km.toLocaleString("fr-FR")} €`,
    amount: unit,
  });

  if (n > 1) {
    const factor = 1 - rule.extra_vehicle_discount_pct / 100;
    lines.push({
      label: `${n - 1} véhicule(s) supplémentaire(s)${rule.extra_vehicle_discount_pct ? ` (−${rule.extra_vehicle_discount_pct} %)` : ""}`,
      amount: unit * (n - 1) * factor,
    });
  }

  if (input.nonRolling && rule.non_rolling_surcharge > 0) {
    lines.push({ label: `Supplément véhicule non roulant × ${n}`, amount: rule.non_rolling_surcharge * n });
  }

  let subtotal = lines.reduce((s, l) => s + l.amount, 0);
  if (input.isUrgent && rule.urgency_multiplier > 1) {
    const extra = subtotal * (rule.urgency_multiplier - 1);
    lines.push({ label: `Urgence (+${Math.round((rule.urgency_multiplier - 1) * 100)} %)`, amount: extra });
    subtotal += extra;
  }

  const priceHt = round(subtotal, 5); // arrondi commercial aux 5 €
  return {
    priceHt,
    vatRate,
    priceTtc: Math.round(priceHt * (1 + vatRate / 100) * 100) / 100,
    lines: lines.map((l) => ({ ...l, amount: Math.round(l.amount * 100) / 100 })),
  };
}
