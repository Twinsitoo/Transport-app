/**
 * Catalogue des 12 automatisations : documentation des déclencheurs,
 * des variables d'environnement et des formats de payload envoyés à n8n.
 * Sert à la page Automatisations et au README.
 */
import type { AutomationKey } from "./trigger";

export type AutomationCategory = "transport" | "facturation" | "flotte" | "vo" | "reporting";

export type CatalogEntry = {
  key: AutomationKey;
  name: string;
  description: string;
  trigger: string;
  category: AutomationCategory;
  /** Déclenché par la tâche planifiée quotidienne (sinon : par une action dans l'app). */
  scheduled: boolean;
  /** Réglages modifiables (ex. jours de relance). */
  config?: { key: string; label: string; kind: "days" | "number" };
  /** Exemple de champ `data` envoyé à n8n. */
  example: Record<string, unknown>;
  /** Retour attendu de n8n vers /api/webhooks/n8n/<key> (facultatif). */
  callback?: Record<string, unknown>;
};

export const CATEGORY_LABELS: Record<AutomationCategory, string> = {
  transport: "Transport",
  facturation: "Facturation",
  flotte: "Flotte & chauffeurs",
  vo: "Véhicules d'occasion",
  reporting: "Pilotage",
};

export const AUTOMATION_CATALOG: CatalogEntry[] = [
  {
    key: "quote_created",
    name: "Envoi du devis",
    description: "Génère le devis PDF et l'envoie par email au client.",
    trigger: "Nouvelle demande de devis (formulaire public ou saisie) et envoi d'un devis",
    category: "transport",
    scheduled: false,
    example: {
      request_id: "uuid",
      quote_id: "uuid",
      number: "D-2026-0004",
      contact_name: "Bastien Morel",
      contact_email: "client@example.com",
      pickup: "Place Bellecour 69002 Lyon",
      delivery: "Place de la Comédie 34000 Montpellier",
      price_ht: 355,
      price_ttc: 426,
      pdf_url: "https://…/api/pdf/devis/<id>",
    },
    callback: { quote_id: "uuid", sent: true },
  },
  {
    key: "quote_reminder",
    name: "Relance des devis",
    description: "Relance les devis envoyés restés sans réponse.",
    trigger: "Devis non signé à J+3 et J+7",
    category: "transport",
    scheduled: true,
    config: { key: "days", label: "Relancer après (jours)", kind: "days" },
    example: { quote_id: "uuid", number: "D-2026-0004", client: { display_name: "…", email: "…" }, days_since_sent: 3, reminder: 1, total_ttc: 426, pdf_url: "…" },
  },
  {
    key: "mission_confirmed",
    name: "Feuille de route chauffeur",
    description: "Envoie la feuille de route au chauffeur par SMS ou WhatsApp.",
    trigger: "Mission confirmée",
    category: "transport",
    scheduled: false,
    example: {
      mission_id: "uuid",
      number: 124,
      pickup: "…",
      delivery: "…",
      planned_pickup_at: "2026-12-08T08:00:00Z",
      driver: { full_name: "Karim Benali", phone: "06…" },
      client: { display_name: "…", phone: "…" },
      tracking_url: "https://…/suivi/<token>",
    },
  },
  {
    key: "mission_status_changed",
    name: "Suivi client",
    description: "Informe le client à chaque étape de sa mission (email / SMS).",
    trigger: "Changement de statut d'une mission",
    category: "transport",
    scheduled: false,
    example: { mission_id: "uuid", number: 124, from: "planifiee", to: "enlevee", client: { email: "…", phone: "…" }, tracking_url: "…" },
  },
  {
    key: "mission_delivered",
    name: "Facturation automatique",
    description: "Envoie la facture au client dès son émission (mission livrée ou vente).",
    trigger: "Facture émise",
    category: "facturation",
    scheduled: false,
    example: { invoice_id: "uuid", number: "F-2026-0343", kind: "transport", client: { email: "…" }, total_ttc: 792, due_date: "2026-12-31", pdf_url: "…" },
    callback: { invoice_id: "uuid", sent: true },
  },
  {
    key: "invoice_reminder",
    name: "Relance des impayés",
    description: "Relance les factures échues et non réglées ; les passe au statut « en retard ».",
    trigger: "Facture impayée à J+7, J+15 et J+30 après l'échéance",
    category: "facturation",
    scheduled: true,
    config: { key: "days", label: "Relancer après l'échéance (jours)", kind: "days" },
    example: { invoice_id: "uuid", number: "F-2026-0264", client: { display_name: "…", email: "…" }, days_overdue: 15, reminder: 2, balance: 1758, pdf_url: "…" },
  },
  {
    key: "document_expiring",
    name: "Alertes documents",
    description: "Prévient l'administrateur des échéances flotte et chauffeurs (CT, assurance, permis, FIMO…).",
    trigger: "Échéance à J-30 et J-7",
    category: "flotte",
    scheduled: true,
    config: { key: "days", label: "Alerter avant l'échéance (jours)", kind: "days" },
    example: { items: [{ type: "truck_deadline", title: "Porteur 8 places (FG-482-KL) — Contrôle technique", due_date: "2026-12-08", days_left: 7 }] },
  },
  {
    key: "stock_dormant",
    name: "Stock dormant",
    description: "Signale les véhicules immobilisés avec une suggestion de baisse de prix.",
    trigger: "Véhicule en stock depuis plus de 60 jours",
    category: "vo",
    scheduled: true,
    config: { key: "days", label: "Seuil (jours en stock)", kind: "number" },
    example: { vehicles: [{ vehicle_id: "uuid", reference: "VO-0013", title: "Ford Fiesta", days_in_stock: 74, price: 9200, suggested_price: 8900 }] },
  },
  {
    key: "vehicle_for_sale",
    name: "Annonce IA",
    description: "Rédige l'annonce optimisée Leboncoin / La Centrale (bouton « Générer l'annonce » ou mise en vente).",
    trigger: "Véhicule passé « En vente »",
    category: "vo",
    scheduled: false,
    example: { vehicle_id: "uuid", reference: "VO-0013", make: "Ford", model: "Fiesta", year: 2021, mileage: 38814, options: ["GPS"], price: 9200 },
    callback: { vehicle_id: "uuid", title: "Ford Fiesta 1.0 EcoBoost…", text: "Texte de l'annonce…" },
  },
  {
    key: "weekly_report",
    name: "Rapport hebdomadaire",
    description: "Envoie les indicateurs de la semaine au dirigeant.",
    trigger: "Chaque lundi matin",
    category: "reporting",
    scheduled: true,
    example: { week: "2026-W49", revenue_ht: 31250, transport_ht: 11250, vo_ht: 20000, missions_delivered: 12, vehicles_sold: 2, unpaid_amount: 5880, late_missions: 2, alerts: 7 },
  },
  {
    key: "document_ocr",
    name: "Lecture IA des documents",
    description: "Lit la carte grise ou la facture d'achat importée et pré-remplit la fiche véhicule.",
    trigger: "Carte grise ou facture d'achat ajoutée à un véhicule",
    category: "vo",
    scheduled: false,
    example: { vehicle_id: "uuid", document_id: "uuid", doc_type: "carte_grise", file_url: "URL signée valable 1 h" },
    callback: { vehicle_id: "uuid", fields: { vin: "VF1…", plate: "AB-123-CD", first_registration: "2019-05-14", make: "Renault", model: "Clio", fiscal_power: 4 } },
  },
  {
    key: "fuel_ticket_ocr",
    name: "Lecture des tickets carburant",
    description: "Lit le ticket scanné (montant, litres, station, carburant) pour contrôler la saisie du conducteur.",
    trigger: "Ticket carburant scanné par un conducteur",
    category: "flotte",
    scheduled: false,
    example: { ticket_id: "uuid", trip_id: "uuid", driver: "Elodie", amount_ttc: 78.15, ticket_date: "2026-12-02", image_url: "URL signée valable 1 h" },
    callback: { ticket_id: "uuid", fields: { amount_ttc: 78.15, liters: 45.2, station: "Station du Rhône", fuel_type: "Gazole" } },
  },
];

export const catalogByKey = new Map(AUTOMATION_CATALOG.map((c) => [c.key, c]));
