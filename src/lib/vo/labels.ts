import type { Energy, Gearbox, VehicleCost } from "@/lib/data/types";

export const ENERGY_LABELS: Record<Energy, string> = {
  essence: "Essence",
  diesel: "Diesel",
  hybride: "Hybride",
  hybride_rechargeable: "Hybride rechargeable",
  electrique: "Électrique",
  gpl: "GPL",
  autre: "Autre",
};

export const GEARBOX_LABELS: Record<Gearbox, string> = {
  manuelle: "Manuelle",
  automatique: "Automatique",
};

export const COST_CATEGORY_LABELS: Record<VehicleCost["category"], string> = {
  transport: "Transport",
  reparation: "Mécanique",
  carrosserie: "Carrosserie",
  pneumatiques: "Pneumatiques",
  controle_technique: "Contrôle technique",
  nettoyage: "Nettoyage / préparation",
  administratif: "Frais administratifs",
  autre: "Autre",
};

export const VEHICLE_DOC_TYPES: { value: string; label: string; expires: boolean }[] = [
  { value: "carte_grise", label: "Carte grise", expires: false },
  { value: "controle_technique", label: "Contrôle technique", expires: true },
  { value: "facture_achat", label: "Facture d'achat", expires: false },
  { value: "facture_frais", label: "Facture de frais", expires: false },
  { value: "certificat_cession", label: "Certificat de cession", expires: false },
  { value: "non_gage", label: "Certificat de non-gage", expires: false },
  { value: "autre", label: "Autre document", expires: false },
];
