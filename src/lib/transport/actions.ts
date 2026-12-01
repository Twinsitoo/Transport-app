"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { triggerAutomation } from "@/lib/automations/trigger";
import {
  getAvailability,
  getMission,
  insertMission,
  insertRequest,
  listRequests,
  patchMission,
  setRequestStatus,
  type MissionInput,
} from "@/lib/data/transport";
import type { RequestStatus, TransportType } from "@/lib/data/types";
import { getDemoDataset, isDemoMode } from "@/lib/demo/store";
import { geocode, route, type GeoPoint, type Route } from "@/lib/geo";
import { computeQuote, MAX_VEHICLES, type PricingRule, type QuoteResult } from "@/lib/pricing";
import { MISSION_STATUS, type MissionStatus } from "@/lib/status";
import { createAdminClient } from "@/lib/supabase/admin";

const TRANSPORT_ROLES = ["exploitant"] as const;
const TYPES: TransportType[] = ["porte_voitures", "plateau", "chauffeur"];

// ---------------------------------------------------------------------------
// Estimation (formulaire interne et public)
// ---------------------------------------------------------------------------

export type EstimateInput = {
  pickup: string;
  delivery: string;
  transportType: TransportType;
  vehiclesCount: number;
  isUrgent: boolean;
  nonRolling: boolean;
};

export type EstimateResult =
  | { ok: true; pickup: GeoPoint; delivery: GeoPoint; route: Route; quote: QuoteResult }
  | { ok: false; error: string };

/** Grille tarifaire lisible sans session (formulaire public). */
async function loadPricingRules(): Promise<PricingRule[]> {
  if (isDemoMode) return (await getDemoDataset()).pricingRules;
  const db = createAdminClient();
  const { data: company } = await db.from("companies").select("id").order("created_at").limit(1).single();
  const { data } = await db.from("pricing_rules").select("*").eq("company_id", company?.id ?? "");
  return (data ?? []).map((r) => ({
    ...r,
    base_price: Number(r.base_price),
    price_per_km: Number(r.price_per_km),
    min_price: Number(r.min_price),
    extra_vehicle_discount_pct: Number(r.extra_vehicle_discount_pct),
    urgency_multiplier: Number(r.urgency_multiplier),
    non_rolling_surcharge: Number(r.non_rolling_surcharge),
  }));
}

export async function estimateQuote(input: EstimateInput): Promise<EstimateResult> {
  if (!TYPES.includes(input.transportType)) return { ok: false, error: "Type de transport inconnu." };
  const count = Math.min(Math.max(1, Math.round(input.vehiclesCount || 1)), MAX_VEHICLES[input.transportType]);
  const [pickup, delivery] = await Promise.all([geocode(input.pickup), geocode(input.delivery)]);
  if (!pickup) return { ok: false, error: "Adresse d'enlèvement introuvable." };
  if (!delivery) return { ok: false, error: "Adresse de livraison introuvable." };
  const rules = await loadPricingRules();
  const rule = rules.find((r) => r.transport_type === input.transportType && r.is_active);
  if (!rule) return { ok: false, error: "Ce type de transport n'est pas proposé actuellement." };
  const r = await route(pickup, delivery);
  const quote = computeQuote(
    { distanceKm: r.distanceKm, transportType: input.transportType, vehiclesCount: count, isUrgent: input.isUrgent, nonRolling: input.nonRolling },
    rule,
  );
  return { ok: true, pickup, delivery, route: r, quote };
}

// ---------------------------------------------------------------------------
// Demandes de transport
// ---------------------------------------------------------------------------

export type RequestFormInput = EstimateInput & {
  clientId: string | null;
  contactName: string;
  contactCompany: string;
  contactEmail: string;
  contactPhone: string;
  desiredDate: string;
  vehiclesDescription: string;
  notes: string;
};

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateRequest(input: RequestFormInput, requireContact: boolean): string | null {
  if (input.pickup.trim().length < 5) return "Indiquez l'adresse d'enlèvement.";
  if (input.delivery.trim().length < 5) return "Indiquez l'adresse de livraison.";
  if (requireContact) {
    if (input.contactName.trim().length < 2) return "Indiquez votre nom.";
    if (!EMAIL_RE.test(input.contactEmail.trim())) return "Adresse email invalide.";
    if (input.contactPhone.replace(/\D/g, "").length < 10) return "Numéro de téléphone invalide.";
  } else if (!input.clientId && input.contactName.trim().length < 2) {
    return "Choisissez un client ou indiquez un contact.";
  }
  if (input.desiredDate && Number.isNaN(Date.parse(input.desiredDate))) return "Date souhaitée invalide.";
  if (input.desiredDate && input.desiredDate < new Date().toISOString().slice(0, 10)) return "La date souhaitée est déjà passée.";
  return null;
}

async function saveRequest(input: RequestFormInput, source: "public" | "interne", companyId: string | null) {
  const est = await estimateQuote(input);
  if (!est.ok) return est;
  const id = await insertRequest(
    {
      source,
      client_id: input.clientId,
      contact_name: input.contactName.trim() || null,
      contact_company: input.contactCompany.trim() || null,
      contact_email: input.contactEmail.trim() || null,
      contact_phone: input.contactPhone.trim() || null,
      pickup_address: est.pickup.label,
      pickup_lat: est.pickup.lat,
      pickup_lng: est.pickup.lng,
      delivery_address: est.delivery.label,
      delivery_lat: est.delivery.lat,
      delivery_lng: est.delivery.lng,
      desired_date: input.desiredDate || null,
      transport_type: input.transportType,
      vehicles_count: Math.max(1, Math.round(input.vehiclesCount)),
      vehicles_description: input.vehiclesDescription.trim() || null,
      is_urgent: input.isUrgent,
      non_rolling: input.nonRolling,
      distance_km: est.route.distanceKm,
      duration_min: est.route.durationMin,
      computed_price_ht: est.quote.priceHt,
      notes: input.notes.trim() || null,
    },
    companyId,
    source === "public",
  );
  return { ok: true as const, id, estimate: est };
}

export async function createRequest(input: RequestFormInput): Promise<ActionResult<{ id: string }>> {
  const user = await requireRole(TRANSPORT_ROLES);
  const err = validateRequest(input, false);
  if (err) return { ok: false, error: err };
  const saved = await saveRequest(input, "interne", user.companyId);
  if (!saved.ok) return saved;
  await triggerAutomation(
    "quote_created",
    { request_id: saved.id, price_ht: saved.estimate.quote.priceHt, contact_email: input.contactEmail || null },
    { companyId: user.companyId, entity: { type: "transport_request", id: saved.id } },
  );
  refresh();
  return { ok: true, data: { id: saved.id } };
}

/** Formulaire public de devis (sans session). Champ « website » : piège à robots. */
export async function submitPublicQuote(
  input: RequestFormInput & { website?: string },
): Promise<ActionResult<{ priceHt: number; priceTtc: number; distanceKm: number }>> {
  if (input.website) return { ok: true, data: { priceHt: 0, priceTtc: 0, distanceKm: 0 } };
  const err = validateRequest({ ...input, clientId: null }, true);
  if (err) return { ok: false, error: err };
  const saved = await saveRequest({ ...input, clientId: null }, "public", null);
  if (!saved.ok) return saved;
  if (!isDemoMode) {
    const db = createAdminClient();
    const { data: company } = await db.from("companies").select("id").order("created_at").limit(1).single();
    if (company) {
      await triggerAutomation(
        "quote_created",
        {
          request_id: saved.id,
          contact_name: input.contactName,
          contact_email: input.contactEmail,
          pickup: saved.estimate.pickup.label,
          delivery: saved.estimate.delivery.label,
          price_ht: saved.estimate.quote.priceHt,
          price_ttc: saved.estimate.quote.priceTtc,
        },
        { companyId: company.id, entity: { type: "transport_request", id: saved.id } },
      );
    }
  }
  return {
    ok: true,
    data: {
      priceHt: saved.estimate.quote.priceHt,
      priceTtc: saved.estimate.quote.priceTtc,
      distanceKm: saved.estimate.route.distanceKm,
    },
  };
}

export async function updateRequestStatus(id: string, status: RequestStatus): Promise<ActionResult> {
  await requireRole(TRANSPORT_ROLES);
  await setRequestStatus(id, status);
  refresh();
  return { ok: true };
}

/** Transforme une demande en mission confirmée, puis ouvre la mission. */
export async function convertRequestToMission(requestId: string) {
  const user = await requireRole(TRANSPORT_ROLES);
  const req = (await listRequests()).find((r) => r.id === requestId);
  if (!req) throw new Error("Demande introuvable.");
  const desired = req.desired_date ? `${req.desired_date}T08:00:00+01:00` : null;
  const pickupAt = desired ? new Date(desired).toISOString() : null;
  const deliveryAt =
    pickupAt && req.duration_min ? new Date(new Date(pickupAt).getTime() + (req.duration_min + 60) * 60_000).toISOString() : null;
  const city = (label: string) => label.match(/\d{5}\s+(.+)$/)?.[1] ?? null;

  const { id } = await insertMission(
    {
      client_id: req.client_id,
      request_id: req.id,
      transport_type: req.transport_type,
      is_urgent: req.is_urgent,
      pickup_address: req.pickup_address,
      pickup_city: city(req.pickup_address),
      pickup_lat: req.pickup_lat,
      pickup_lng: req.pickup_lng,
      delivery_address: req.delivery_address,
      delivery_city: city(req.delivery_address),
      delivery_lat: req.delivery_lat,
      delivery_lng: req.delivery_lng,
      planned_pickup_at: pickupAt,
      planned_delivery_at: deliveryAt,
      distance_km: req.distance_km,
      price_ht: req.computed_price_ht,
      status: "confirmee",
      notes: req.notes,
      vehicles: Array.from({ length: req.vehicles_count }, (_, i) => ({
        make: i === 0 && req.vehicles_description ? req.vehicles_description : "Véhicule",
        model: null,
        plate: null,
        is_rolling: !req.non_rolling,
      })),
    },
    user.companyId,
    user.id,
  );
  await setRequestStatus(requestId, "convertie");
  redirect(`/transport/missions/${id}`);
}

// ---------------------------------------------------------------------------
// Missions
// ---------------------------------------------------------------------------

export type MissionFormInput = Omit<MissionInput, "status"> & { status?: MissionStatus };

export async function createMission(input: MissionFormInput): Promise<ActionResult<{ id: string }>> {
  const user = await requireRole(TRANSPORT_ROLES);
  if (input.pickup_address.trim().length < 5 || input.delivery_address.trim().length < 5)
    return { ok: false, error: "Adresses d'enlèvement et de livraison requises." };
  if (!input.vehicles.length || input.vehicles.some((v) => !v.make.trim()))
    return { ok: false, error: "Ajoutez au moins un véhicule (marque requise)." };
  if (input.planned_pickup_at && input.planned_delivery_at && input.planned_delivery_at < input.planned_pickup_at)
    return { ok: false, error: "La livraison doit être prévue après l'enlèvement." };

  // Géocodage côté serveur si le formulaire n'a pas fourni les coordonnées
  const data = { ...input };
  if (data.pickup_lat === null || data.delivery_lat === null) {
    const [p, d] = await Promise.all([geocode(data.pickup_address), geocode(data.delivery_address)]);
    if (p) Object.assign(data, { pickup_address: p.label, pickup_city: p.city, pickup_lat: p.lat, pickup_lng: p.lng });
    if (d) Object.assign(data, { delivery_address: d.label, delivery_city: d.city, delivery_lat: d.lat, delivery_lng: d.lng });
    if (p && d && data.distance_km === null) data.distance_km = (await route(p, d)).distanceKm;
  }
  const { id } = await insertMission({ ...data, status: data.status ?? "confirmee" }, user.companyId, user.id);
  refresh();
  return { ok: true, data: { id } };
}

/** Statuts qui exigent un chauffeur affecté. */
const NEEDS_DRIVER: MissionStatus[] = ["planifiee", "enlevee", "en_transit", "livree"];

export async function updateMissionStatus(id: string, status: MissionStatus): Promise<ActionResult> {
  const user = await requireRole(TRANSPORT_ROLES);
  if (!(status in MISSION_STATUS)) return { ok: false, error: "Statut inconnu." };
  const current = await getMission(id);
  if (!current) return { ok: false, error: "Mission introuvable." };
  if (current.status === status) return { ok: true };
  if (status === "facturee")
    return { ok: false, error: "Le statut « Facturée » est posé automatiquement à l'émission de la facture." };
  if (NEEDS_DRIVER.includes(status) && !current.driver_id)
    return { ok: false, error: "Affectez un chauffeur avant de planifier la mission." };
  if (NEEDS_DRIVER.includes(status) && current.transport_type !== "chauffeur" && !current.truck_id)
    return { ok: false, error: "Affectez un porteur avant de planifier la mission." };

  await patchMission(id, { status });

  const payload = {
    mission_id: id,
    number: current.number,
    from: current.status,
    to: status,
    pickup: current.pickup_address,
    delivery: current.delivery_address,
    planned_pickup_at: current.planned_pickup_at,
    planned_delivery_at: current.planned_delivery_at,
    client: current.client,
    driver: current.driver,
    tracking_url: `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/suivi/${current.tracking_token}`,
  };
  const opts = { companyId: user.companyId, entity: { type: "mission", id } };
  await triggerAutomation("mission_status_changed", payload, opts);
  if (status === "confirmee") await triggerAutomation("mission_confirmed", payload, opts);
  if (status === "livree") await triggerAutomation("mission_delivered", payload, opts);

  refresh();
  return { ok: true };
}

export async function assignMission(
  id: string,
  input: { driverId: string | null; truckId: string | null; plannedPickupAt: string | null; plannedDeliveryAt: string | null },
): Promise<ActionResult> {
  await requireRole(TRANSPORT_ROLES);
  const current = await getMission(id);
  if (!current) return { ok: false, error: "Mission introuvable." };
  const start = input.plannedPickupAt;
  const end = input.plannedDeliveryAt ?? input.plannedPickupAt;
  if (start && end && end < start) return { ok: false, error: "La livraison doit être prévue après l'enlèvement." };

  // Contrôle des disponibilités côté serveur (le formulaire peut être obsolète)
  if (start && end && (input.driverId || input.truckId)) {
    const av = await getAvailability(start, end, id);
    const d = input.driverId ? av.drivers.find((x) => x.id === input.driverId) : null;
    if (d && !d.available) return { ok: false, error: `Chauffeur indisponible : ${d.reason}.` };
    const t = input.truckId ? av.trucks.find((x) => x.id === input.truckId) : null;
    if (t && !t.available) return { ok: false, error: `Porteur indisponible : ${t.reason}.` };
  }

  await patchMission(id, {
    driver_id: input.driverId,
    truck_id: input.truckId,
    planned_pickup_at: input.plannedPickupAt,
    planned_delivery_at: input.plannedDeliveryAt,
  });
  refresh();
  return { ok: true };
}

export async function checkAvailability(start: string, end: string, excludeMissionId?: string) {
  await requireRole(TRANSPORT_ROLES);
  return getAvailability(start, end, excludeMissionId);
}
