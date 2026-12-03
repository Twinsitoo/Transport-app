/**
 * Types des lignes de la base (sous-ensemble utile à l'app).
 * Les noms de colonnes reprennent ceux de Postgres : les lignes Supabase
 * et les données de démo ont exactement la même forme.
 */
import type { Role } from "@/lib/auth/roles";
import type { InvoiceStatus, MissionStatus, VehicleStatus } from "@/lib/status";

export type TransportType = "plateau" | "porte_voitures" | "chauffeur";
export type ClientCategory = "concession" | "loueur" | "garage" | "particulier" | "marchand" | "autre";

export type Company = {
  id: string;
  name: string;
  siret: string | null;
  vat_number: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  iban: string | null;
  dormant_stock_days: number;
  // Mentions légales des factures
  legal_form?: string | null;
  share_capital?: number | null;
  rcs?: string | null;
  ape_code?: string | null;
  bic?: string | null;
  bank_name?: string | null;
  website?: string | null;
  legal_mentions?: string | null;
  payment_terms_days?: number;
  late_penalty_rate?: number;
  default_vat_rate?: number;
  invoice_prefix?: string;
  quote_prefix?: string;
  logo_path?: string | null;
};

export type Profile = {
  id: string;
  company_id: string;
  role: Role;
  full_name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
};

export type Client = {
  id: string;
  company_id: string;
  type: "b2b" | "b2c";
  category: ClientCategory;
  company_name: string | null;
  first_name: string | null;
  last_name: string | null;
  display_name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  created_at: string;
};

export type Supplier = {
  id: string;
  company_id: string;
  category: "garage" | "carrossier" | "controle_technique" | "encheres" | "transporteur" | "nettoyage" | "autre";
  name: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
};

export type Driver = {
  id: string;
  company_id: string;
  profile_id: string | null;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  license_expiry: string | null;
  fimo_fco_expiry: string | null;
  medical_expiry: string | null;
  driver_card_expiry: string | null;
  status: "actif" | "inactif";
  color: string;
};

export type Truck = {
  id: string;
  company_id: string;
  name: string;
  type: "plateau" | "porte_voitures" | "fourgon";
  plate: string;
  brand: string | null;
  model: string | null;
  capacity: number;
  ct_expiry: string | null;
  insurance_expiry: string | null;
  next_service_date: string | null;
  tachograph_expiry: string | null;
  status: "disponible" | "en_mission" | "maintenance" | "hors_service";
};

export type Mission = {
  id: string;
  company_id: string;
  number: number;
  status: MissionStatus;
  status_changed_at: string;
  client_id: string | null;
  vehicle_stock_id: string | null;
  transport_type: TransportType;
  is_urgent: boolean;
  pickup_address: string;
  pickup_city: string | null;
  pickup_lat: number | null;
  pickup_lng: number | null;
  pickup_contact: string | null;
  pickup_phone: string | null;
  delivery_address: string;
  delivery_city: string | null;
  delivery_lat: number | null;
  delivery_lng: number | null;
  delivery_contact: string | null;
  delivery_phone: string | null;
  planned_pickup_at: string | null;
  planned_delivery_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  driver_id: string | null;
  truck_id: string | null;
  distance_km: number | null;
  price_ht: number | null;
  current_lat: number | null;
  current_lng: number | null;
  tracking_token: string;
  created_at: string;
};

export type RequestStatus = "nouvelle" | "devis_envoye" | "acceptee" | "refusee" | "convertie";

export type TransportRequest = {
  id: string;
  company_id: string;
  source: "public" | "interne";
  status: RequestStatus;
  client_id: string | null;
  contact_name: string | null;
  contact_company: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  pickup_address: string;
  pickup_lat: number | null;
  pickup_lng: number | null;
  delivery_address: string;
  delivery_lat: number | null;
  delivery_lng: number | null;
  desired_date: string | null;
  transport_type: TransportType;
  vehicles_count: number;
  vehicles_description: string | null;
  is_urgent: boolean;
  non_rolling: boolean;
  distance_km: number | null;
  duration_min: number | null;
  computed_price_ht: number | null;
  notes: string | null;
  created_at: string;
};

export type DriverAbsence = {
  id: string;
  driver_id: string;
  start_date: string;
  end_date: string;
  reason: "conges" | "maladie" | "formation" | "autre";
};

export type MissionVehicle = {
  id: string;
  mission_id: string;
  make: string;
  model: string | null;
  plate: string | null;
  is_rolling: boolean;
};

export type VehicleStock = {
  id: string;
  company_id: string;
  reference: string;
  status: VehicleStatus;
  status_changed_at: string;
  make: string;
  model: string;
  version: string | null;
  vin: string | null;
  plate: string | null;
  year: number | null;
  mileage: number | null;
  energy: "essence" | "diesel" | "hybride" | "hybride_rechargeable" | "electrique" | "gpl" | "autre" | null;
  gearbox: "manuelle" | "automatique" | null;
  color: string | null;
  purchase_date: string | null;
  purchase_price: number | null;
  supplier_id: string | null;
  vat_regime: "normal" | "marge";
  target_sale_price: number | null;
  sold_price: number | null;
  sold_at: string | null;
  buyer_client_id: string | null;
  created_at: string;
  // Détails complémentaires (fiche véhicule)
  first_registration?: string | null;
  doors?: number | null;
  seats?: number | null;
  fiscal_power?: number | null;
  power_hp?: number | null;
  options?: string[];
  source?: string | null;
  spotted_at?: string | null;
  delivered_at?: string | null;
  ad_title?: string | null;
  ad_text?: string | null;
  ad_generated_at?: string | null;
  notes?: string | null;
  price_changed_at?: string | null;
};

export type Energy = NonNullable<VehicleStock["energy"]>;
export type Gearbox = NonNullable<VehicleStock["gearbox"]>;

export type VehiclePhoto = {
  id: string;
  vehicle_id: string;
  /** Chemin dans le bucket (Supabase) ou URL de données (mode démo). */
  file_path: string;
  /** URL affichable. */
  url: string;
  position: number;
  is_cover: boolean;
};

export type DocumentRow = {
  id: string;
  entity_type: "driver" | "truck" | "vehicle" | "client" | "supplier" | "mission" | "company";
  entity_id: string;
  doc_type: string;
  label: string | null;
  file_path: string;
  url: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  expires_at: string | null;
  created_at: string;
};

export type VehicleCost = {
  id: string;
  vehicle_id: string;
  category:
    | "transport"
    | "reparation"
    | "carrosserie"
    | "pneumatiques"
    | "controle_technique"
    | "nettoyage"
    | "administratif"
    | "autre";
  label: string;
  amount_ht: number;
  supplier_id: string | null;
  cost_date: string;
};

/** Ligne de la vue v_vehicle_margins. */
export type VehicleMargin = {
  id: string;
  reference: string;
  make: string;
  model: string;
  plate: string | null;
  status: VehicleStatus;
  purchase_date: string | null;
  sold_at: string | null;
  purchase_price: number | null;
  total_costs: number;
  cost_price: number;
  sale_price: number | null;
  margin: number | null;
  margin_pct: number | null;
  days_in_stock: number | null;
};

export type Invoice = {
  id: string;
  company_id: string;
  number: string | null;
  kind: "transport" | "vente_vo" | "autre";
  status: InvoiceStatus | "annulee";
  vat_regime: "normal" | "marge";
  client_id: string | null;
  mission_id: string | null;
  vehicle_id: string | null;
  issue_date: string;
  due_date: string;
  total_ht: number;
  total_vat: number;
  total_ttc: number;
  amount_paid: number;
  paid_at: string | null;
  quote_id?: string | null;
  sent_at?: string | null;
  notes?: string | null;
  created_at?: string;
};

export type DocLine = {
  id: string;
  position: number;
  label: string;
  description: string | null;
  quantity: number;
  unit_price_ht: number;
  vat_rate: number;
  total_ht: number;
};

export type InvoiceLine = DocLine & { invoice_id: string };
export type QuoteLine = DocLine & { quote_id: string };

export type PaymentMethod = "virement" | "carte" | "cheque" | "especes" | "prelevement" | "autre";

export type Payment = {
  id: string;
  invoice_id: string;
  amount: number;
  method: PaymentMethod;
  paid_at: string;
  reference: string | null;
};

export type QuoteStatusValue = "brouillon" | "envoye" | "accepte" | "refuse" | "expire";

export type Quote = {
  id: string;
  company_id: string;
  number: string | null;
  status: QuoteStatusValue;
  client_id: string | null;
  request_id: string | null;
  mission_id: string | null;
  issue_date: string;
  valid_until: string;
  total_ht: number;
  total_vat: number;
  total_ttc: number;
  notes: string | null;
  sent_at: string | null;
  accepted_at: string | null;
  created_at: string;
};

export type AutomationRow = {
  id: string;
  key: string;
  name: string;
  description: string;
  trigger_label: string;
  category: string;
  webhook_url: string | null;
  is_active: boolean;
  config: Record<string, unknown>;
  last_run_at: string | null;
  last_status: "success" | "error" | null;
  run_count: number;
  error_count: number;
};

export type AutomationLog = {
  id: string;
  automation_id: string;
  status: "success" | "error";
  source: string;
  entity_type: string | null;
  entity_id: string | null;
  payload: Record<string, unknown> | null;
  response: unknown;
  http_status: number | null;
  duration_ms: number | null;
  error: string | null;
  created_at: string;
};

export type ActivityItem = {
  id: string;
  type: string;
  entity_type: string | null;
  entity_id: string | null;
  title: string;
  amount: number | null;
  tone: "transport" | "vo" | "success" | "danger" | "neutral";
  created_at: string;
};

/** Ligne de la vue v_alerts. */
export type Alert = {
  type: "driver_document" | "truck_deadline" | "stock_dormant" | "mission_late" | "invoice_overdue" | "document_expiring";
  entity_type: string;
  entity_id: string;
  title: string;
  due_date: string | null;
  severity: "danger" | "warning";
};

// ---------------------------------------------------------------------------
// PV d'enlèvement / de livraison (table delivery_reports)
// ---------------------------------------------------------------------------

export type ReportKind = "enlevement" | "livraison";
export type PhotoSlot = "front" | "back" | "left" | "right" | "odometer";

export type DamageItem = {
  zone: string;
  type: string;
  severity: "legere" | "moyenne" | "importante";
  note: string | null;
  photo_path: string | null;
};

export type DeliveryReport = {
  id: string;
  company_id: string;
  mission_id: string;
  mission_vehicle_id: string | null;
  kind: ReportKind;
  /** Chemins dans le bucket « delivery-reports » (URL de données en démo). */
  photos: Partial<Record<PhotoSlot, string>>;
  damages: DamageItem[];
  odometer: number | null;
  fuel_level: number | null;
  remarks: string | null;
  signer_name: string | null;
  signature_path: string | null;
  signed_at: string | null;
  pdf_path: string | null;
  driver_id: string | null;
  lat: number | null;
  lng: number | null;
  created_at: string;
};

// ---------------------------------------------------------------------------
// Journal des trajets et tickets carburant (tables trips, fuel_tickets)
// ---------------------------------------------------------------------------

export type Trip = {
  id: string;
  company_id: string;
  driver_id: string;
  start_date: string;
  end_date: string | null;
  departure: string;
  destination: string;
  vehicle_plate: string;
  vehicle_model: string;
  km: number | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  /** null = trajet prévu par le patron, à compléter par le conducteur. */
  completed_at: string | null;
};

export type FuelTicket = {
  id: string;
  company_id: string;
  trip_id: string;
  driver_id: string;
  ticket_date: string;
  amount_ttc: number;
  liters: number | null;
  station: string | null;
  fuel_type: string | null;
  /** Bucket privé « fuel-tickets » (URL de données en démo). */
  image_path: string;
  ocr_status: "pending" | "done" | "error" | null;
  ocr_amount: number | null;
  /** Lecture IA du ticket (lignes imprimées, heure, pompe…), absente si non lue. */
  ocr_data?: import("@/lib/trips/ticket-ocr").TicketReading | null;
  created_at: string;
};
