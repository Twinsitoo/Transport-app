/**
 * Annonce de secours, générée localement quand le webhook n8n (IA)
 * n'est pas configuré ou ne répond pas. Format pensé pour Leboncoin / La Centrale.
 */
import type { VehicleStock } from "@/lib/data/types";

const ENERGY: Record<string, string> = {
  essence: "Essence",
  diesel: "Diesel",
  hybride: "Hybride",
  hybride_rechargeable: "Hybride rechargeable",
  electrique: "Électrique",
  gpl: "GPL",
  autre: "",
};

export type GeneratedAd = { title: string; text: string };

export function buildAdTemplate(v: VehicleStock, company: { name: string; phone: string | null; city: string | null }): GeneratedAd {
  const km = v.mileage ? `${v.mileage.toLocaleString("fr-FR")} km` : null;
  const energy = v.energy ? ENERGY[v.energy] : null;
  const gearbox = v.gearbox === "automatique" ? "Boîte automatique" : v.gearbox === "manuelle" ? "Boîte manuelle" : null;
  const price = v.target_sale_price ? `${v.target_sale_price.toLocaleString("fr-FR")} €` : null;

  const title = [v.make, v.model, v.version, v.year ? `(${v.year})` : null].filter(Boolean).join(" ").slice(0, 100);

  const specs = [
    v.year && `Année : ${v.year}`,
    km && `Kilométrage : ${km}`,
    energy && `Énergie : ${energy}`,
    gearbox,
    v.power_hp && `Puissance : ${v.power_hp} ch (${v.fiscal_power ?? "?"} CV)`,
    v.color && `Couleur : ${v.color}`,
    v.doors && `${v.doors} portes`,
  ].filter(Boolean);

  const options = (v.options ?? []).filter(Boolean);

  const text = [
    `À vendre : ${v.make} ${v.model}${v.version ? ` ${v.version}` : ""}.`,
    "",
    "CARACTÉRISTIQUES",
    ...specs.map((s) => `• ${s}`),
    ...(options.length ? ["", "ÉQUIPEMENTS", ...options.map((o) => `• ${o}`)] : []),
    "",
    "Véhicule visible sur rendez-vous.",
    "",
    price ? `Prix : ${price}${v.vat_regime === "marge" ? " (TVA sur marge, non récupérable)" : " TTC"}` : null,
    `${company.name}${company.city ? ` — ${company.city}` : ""}${company.phone ? ` — ${company.phone}` : ""}`,
  ]
    .filter((l) => l !== null)
    .join("\n");

  return { title, text };
}
