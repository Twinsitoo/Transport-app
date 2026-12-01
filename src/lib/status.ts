/**
 * Statuts métier : libellés français + tonalité visuelle.
 * Les clés correspondent aux enums Postgres.
 */
export type Tone = "cyan" | "amber" | "green" | "red" | "violet" | "blue" | "slate" | "pink";

export type StatusDef = { label: string; tone: Tone };

export const MISSION_STATUS = {
  devis: { label: "Devis", tone: "slate" },
  confirmee: { label: "Confirmée", tone: "blue" },
  planifiee: { label: "Planifiée", tone: "violet" },
  enlevee: { label: "Enlevée", tone: "amber" },
  en_transit: { label: "En transit", tone: "cyan" },
  livree: { label: "Livrée", tone: "green" },
  facturee: { label: "Facturée", tone: "pink" },
  annulee: { label: "Annulée", tone: "red" },
} as const satisfies Record<string, StatusDef>;

export const VEHICLE_STATUS = {
  repere: { label: "Repéré", tone: "slate" },
  achete: { label: "Acheté", tone: "blue" },
  en_preparation: { label: "En préparation", tone: "violet" },
  en_vente: { label: "En vente", tone: "amber" },
  reserve: { label: "Réservé", tone: "cyan" },
  vendu: { label: "Vendu", tone: "green" },
  livre: { label: "Livré", tone: "pink" },
} as const satisfies Record<string, StatusDef>;

export const INVOICE_STATUS = {
  brouillon: { label: "Brouillon", tone: "slate" },
  envoyee: { label: "Envoyée", tone: "blue" },
  payee: { label: "Payée", tone: "green" },
  en_retard: { label: "En retard", tone: "red" },
  annulee: { label: "Annulée", tone: "slate" },
} as const satisfies Record<string, StatusDef>;

export const QUOTE_STATUS = {
  brouillon: { label: "Brouillon", tone: "slate" },
  envoye: { label: "Envoyé", tone: "blue" },
  accepte: { label: "Accepté", tone: "green" },
  refuse: { label: "Refusé", tone: "red" },
  expire: { label: "Expiré", tone: "amber" },
} as const satisfies Record<string, StatusDef>;

export const REQUEST_STATUS = {
  nouvelle: { label: "Nouvelle", tone: "cyan" },
  devis_envoye: { label: "Devis envoyé", tone: "blue" },
  acceptee: { label: "Acceptée", tone: "green" },
  refusee: { label: "Refusée", tone: "red" },
  convertie: { label: "Convertie en mission", tone: "violet" },
} as const satisfies Record<string, StatusDef>;

export const AUTOMATION_STATUS = {
  success: { label: "Succès", tone: "green" },
  error: { label: "Erreur", tone: "red" },
  pending: { label: "En attente", tone: "slate" },
} as const satisfies Record<string, StatusDef>;

export type MissionStatus = keyof typeof MISSION_STATUS;
export type VehicleStatus = keyof typeof VEHICLE_STATUS;
export type InvoiceStatus = keyof typeof INVOICE_STATUS;
export type QuoteStatus = keyof typeof QUOTE_STATUS;
export type AutomationStatus = keyof typeof AUTOMATION_STATUS;
