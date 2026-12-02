import type { DamageItem, PhotoSlot, ReportKind } from "@/lib/data/types";

/** Photos obligatoires d'un PV (4 faces + compteur). */
export const PHOTO_SLOTS: { id: PhotoSlot; label: string; hint: string }[] = [
  { id: "front", label: "Avant", hint: "Face avant entière, plaque lisible" },
  { id: "back", label: "Arrière", hint: "Face arrière entière, plaque lisible" },
  { id: "left", label: "Côté gauche", hint: "Côté conducteur, de l'avant à l'arrière" },
  { id: "right", label: "Côté droit", hint: "Côté passager, de l'avant à l'arrière" },
  { id: "odometer", label: "Compteur", hint: "Tableau de bord contact mis, kilométrage lisible" },
];

/**
 * Zones du schéma véhicule (vue de dessus, avant en haut).
 * Coordonnées dans un repère 120 × 240 pour le schéma SVG.
 */
export const DAMAGE_ZONES: { id: string; label: string; x: number; y: number; w: number; h: number }[] = [
  { id: "pare_choc_av", label: "Pare-chocs avant", x: 14, y: 4, w: 92, h: 18 },
  { id: "capot", label: "Capot", x: 20, y: 24, w: 80, h: 44 },
  { id: "aile_av_g", label: "Aile avant gauche", x: 4, y: 24, w: 14, h: 44 },
  { id: "aile_av_d", label: "Aile avant droite", x: 102, y: 24, w: 14, h: 44 },
  { id: "pare_brise", label: "Pare-brise", x: 20, y: 70, w: 80, h: 18 },
  { id: "porte_av_g", label: "Porte avant gauche", x: 4, y: 70, w: 14, h: 46 },
  { id: "porte_av_d", label: "Porte avant droite", x: 102, y: 70, w: 14, h: 46 },
  { id: "toit", label: "Toit", x: 20, y: 90, w: 80, h: 62 },
  { id: "porte_ar_g", label: "Porte arrière gauche", x: 4, y: 118, w: 14, h: 46 },
  { id: "porte_ar_d", label: "Porte arrière droite", x: 102, y: 118, w: 14, h: 46 },
  { id: "lunette", label: "Lunette arrière", x: 20, y: 154, w: 80, h: 16 },
  { id: "aile_ar_g", label: "Aile arrière gauche", x: 4, y: 166, w: 14, h: 46 },
  { id: "aile_ar_d", label: "Aile arrière droite", x: 102, y: 166, w: 14, h: 46 },
  { id: "coffre", label: "Coffre / hayon", x: 20, y: 172, w: 80, h: 40 },
  { id: "pare_choc_ar", label: "Pare-chocs arrière", x: 14, y: 214, w: 92, h: 22 },
  { id: "jantes", label: "Jantes / pneus", x: -1, y: -1, w: 0, h: 0 },
  { id: "interieur", label: "Intérieur", x: -1, y: -1, w: 0, h: 0 },
];

export const DAMAGE_TYPES: Record<string, string> = {
  rayure: "Rayure",
  choc: "Choc / bosse",
  eclat: "Éclat",
  fissure: "Fissure / bris",
  manquant: "Élément manquant",
  salissure: "Salissure",
  autre: "Autre",
};

export const DAMAGE_SEVERITIES: Record<DamageItem["severity"], string> = {
  legere: "Légère",
  moyenne: "Moyenne",
  importante: "Importante",
};

export const REPORT_KIND_LABELS: Record<ReportKind, string> = {
  enlevement: "PV d'enlèvement",
  livraison: "PV de livraison",
};

export const zoneLabel = (id: string) => DAMAGE_ZONES.find((z) => z.id === id)?.label ?? id;
