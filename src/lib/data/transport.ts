import "server-only";
import { cache } from "react";
import { requireUser } from "@/lib/auth/session";
import { demoId, getDemoDataset, isDemoMode, mutateDemo } from "@/lib/demo/store";
import type { PricingRule } from "@/lib/pricing";
import type { MissionStatus } from "@/lib/status";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type {
  Client,
  Driver,
  DriverAbsence,
  Mission,
  MissionVehicle,
  RequestStatus,
  TransportRequest,
  TransportType,
  Truck,
} from "./types";

// ---------------------------------------------------------------------------
// Types exposés
// ---------------------------------------------------------------------------

export type MissionRow = Mission & {
  client_name: string | null;
  driver_name: string | null;
  driver_color: string | null;
  truck_name: string | null;
  vehicles_count: number;
  vehicles_label: string;
};

export type MissionDetail = MissionRow & {
  vehicles: MissionVehicle[];
  client: Pick<Client, "id" | "display_name" | "email" | "phone" | "city"> | null;
  driver: Pick<Driver, "id" | "full_name" | "phone"> | null;
  truck: Pick<Truck, "id" | "name" | "plate" | "capacity"> | null;
};

export type TransportLookups = {
  clients: Pick<Client, "id" | "display_name" | "type">[];
  drivers: Pick<Driver, "id" | "full_name" | "color" | "status">[];
  trucks: Pick<Truck, "id" | "name" | "plate" | "type" | "capacity" | "status">[];
  pricingRules: PricingRule[];
};

export type RequestRow = TransportRequest & { client_name: string | null };

export type MissionInput = {
  client_id: string | null;
  request_id?: string | null;
  vehicle_stock_id?: string | null;
  transport_type: TransportType;
  is_urgent: boolean;
  pickup_address: string;
  pickup_city: string | null;
  pickup_lat: number | null;
  pickup_lng: number | null;
  pickup_contact?: string | null;
  pickup_phone?: string | null;
  delivery_address: string;
  delivery_city: string | null;
  delivery_lat: number | null;
  delivery_lng: number | null;
  delivery_contact?: string | null;
  delivery_phone?: string | null;
  planned_pickup_at: string | null;
  planned_delivery_at: string | null;
  distance_km: number | null;
  price_ht: number | null;
  status: MissionStatus;
  notes?: string | null;
  vehicles: { make: string; model: string | null; plate: string | null; is_rolling: boolean }[];
};

export type MissionPatch = Partial<
  Pick<
    Mission,
    "status" | "driver_id" | "truck_id" | "planned_pickup_at" | "planned_delivery_at" | "price_ht" | "current_lat" | "current_lng"
  >
>;

export type RequestInput = Omit<
  TransportRequest,
  "id" | "company_id" | "status" | "created_at" | "duration_min"
> & { duration_min?: number | null };

// ---------------------------------------------------------------------------
// Utilitaires
// ---------------------------------------------------------------------------

const toNum = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function vehiclesLabel(vs: { make: string; model: string | null }[]) {
  if (!vs.length) return "—";
  const first = `${vs[0].make} ${vs[0].model ?? ""}`.trim();
  return vs.length > 1 ? `${first} +${vs.length - 1}` : first;
}

function decorate(
  m: Mission,
  ctx: {
    clients: Map<string, string>;
    drivers: Map<string, { name: string; color: string }>;
    trucks: Map<string, string>;
    vehicles: Map<string, MissionVehicle[]>;
  },
): MissionRow {
  const vs = ctx.vehicles.get(m.id) ?? [];
  const d = m.driver_id ? ctx.drivers.get(m.driver_id) : undefined;
  return {
    ...m,
    client_name: m.client_id ? (ctx.clients.get(m.client_id) ?? null) : null,
    driver_name: d?.name ?? null,
    driver_color: d?.color ?? null,
    truck_name: m.truck_id ? (ctx.trucks.get(m.truck_id) ?? null) : null,
    vehicles_count: vs.length,
    vehicles_label: vehiclesLabel(vs),
  };
}

function groupBy<T, K>(rows: T[], key: (r: T) => K) {
  const map = new Map<K, T[]>();
  for (const r of rows) map.set(key(r), [...(map.get(key(r)) ?? []), r]);
  return map;
}

// ---------------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------------

export const getTransportLookups = cache(async (): Promise<TransportLookups> => {
  await requireUser();
  if (isDemoMode) {
    const ds = await getDemoDataset();
    return {
      clients: ds.clients.map(({ id, display_name, type }) => ({ id, display_name, type })),
      drivers: ds.drivers.map(({ id, full_name, color, status }) => ({ id, full_name, color, status })),
      trucks: ds.trucks.map(({ id, name, plate, type, capacity, status }) => ({ id, name, plate, type, capacity, status })),
      pricingRules: ds.pricingRules,
    };
  }
  const sb = await createClient();
  const [c, d, t, p] = await Promise.all([
    sb.from("clients").select("id, display_name, type").eq("is_archived", false).order("display_name"),
    sb.from("drivers").select("id, full_name, color, status").order("last_name"),
    sb.from("trucks").select("id, name, plate, type, capacity, status").order("name"),
    sb.from("pricing_rules").select("*"),
  ]);
  return {
    clients: c.data ?? [],
    drivers: d.data ?? [],
    trucks: t.data ?? [],
    pricingRules: (p.data ?? []).map((r) => ({
      ...r,
      base_price: Number(r.base_price),
      price_per_km: Number(r.price_per_km),
      min_price: Number(r.min_price),
      extra_vehicle_discount_pct: Number(r.extra_vehicle_discount_pct),
      urgency_multiplier: Number(r.urgency_multiplier),
      non_rolling_surcharge: Number(r.non_rolling_surcharge),
    })),
  };
});

export const listMissions = cache(async (): Promise<MissionRow[]> => {
  await requireUser();
  if (isDemoMode) {
    const ds = await getDemoDataset();
    return ds.missions
      .map((m) =>
        decorate(m, {
          clients: new Map(ds.clients.map((c) => [c.id, c.display_name])),
          drivers: new Map(ds.drivers.map((d) => [d.id, { name: d.full_name, color: d.color }])),
          trucks: new Map(ds.trucks.map((t) => [t.id, t.name])),
          vehicles: groupBy(ds.missionVehicles, (v) => v.mission_id),
        }),
      )
      .sort((a, b) => b.number - a.number);
  }
  const sb = await createClient();
  const [m, c, d, t, v] = await Promise.all([
    sb.from("missions").select("*").order("number", { ascending: false }).limit(500),
    sb.from("clients").select("id, display_name"),
    sb.from("drivers").select("id, full_name, color"),
    sb.from("trucks").select("id, name"),
    sb.from("mission_vehicles").select("id, mission_id, make, model, plate, is_rolling"),
  ]);
  return (m.data ?? []).map((row) =>
    decorate(
      { ...row, price_ht: toNum(row.price_ht), distance_km: toNum(row.distance_km) } as Mission,
      {
        clients: new Map((c.data ?? []).map((x) => [x.id, x.display_name])),
        drivers: new Map((d.data ?? []).map((x) => [x.id, { name: x.full_name, color: x.color }])),
        trucks: new Map((t.data ?? []).map((x) => [x.id, x.name])),
        vehicles: groupBy((v.data ?? []) as MissionVehicle[], (x) => x.mission_id),
      },
    ),
  );
});

export async function getMission(id: string): Promise<MissionDetail | null> {
  if (isDemoMode) {
    await requireUser();
    const ds = await getDemoDataset();
    const m = ds.missions.find((x) => x.id === id);
    if (!m) return null;
    const row = (await listMissions()).find((x) => x.id === id)!;
    const c = m.client_id ? ds.clients.find((x) => x.id === m.client_id) : null;
    const d = m.driver_id ? ds.drivers.find((x) => x.id === m.driver_id) : null;
    const t = m.truck_id ? ds.trucks.find((x) => x.id === m.truck_id) : null;
    return {
      ...row,
      vehicles: ds.missionVehicles.filter((v) => v.mission_id === id),
      client: c ? { id: c.id, display_name: c.display_name, email: c.email, phone: c.phone, city: c.city } : null,
      driver: d ? { id: d.id, full_name: d.full_name, phone: d.phone } : null,
      truck: t ? { id: t.id, name: t.name, plate: t.plate, capacity: t.capacity } : null,
    };
  }
  const row = (await listMissions()).find((x) => x.id === id);
  if (!row) return null;
  const sb = await createClient();
  const [v, c, d, t] = await Promise.all([
    sb.from("mission_vehicles").select("*").eq("mission_id", id),
    row.client_id
      ? sb.from("clients").select("id, display_name, email, phone, city").eq("id", row.client_id).maybeSingle()
      : Promise.resolve({ data: null }),
    row.driver_id
      ? sb.from("drivers").select("id, full_name, phone").eq("id", row.driver_id).maybeSingle()
      : Promise.resolve({ data: null }),
    row.truck_id
      ? sb.from("trucks").select("id, name, plate, capacity").eq("id", row.truck_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  return { ...row, vehicles: (v.data ?? []) as MissionVehicle[], client: c.data, driver: d.data, truck: t.data };
}

export const listRequests = cache(async (): Promise<RequestRow[]> => {
  await requireUser();
  if (isDemoMode) {
    const ds = await getDemoDataset();
    const names = new Map(ds.clients.map((c) => [c.id, c.display_name]));
    return [...ds.requests]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((r) => ({ ...r, client_name: r.client_id ? (names.get(r.client_id) ?? null) : null }));
  }
  const sb = await createClient();
  const [r, c] = await Promise.all([
    sb.from("transport_requests").select("*").order("created_at", { ascending: false }).limit(300),
    sb.from("clients").select("id, display_name"),
  ]);
  const names = new Map((c.data ?? []).map((x) => [x.id, x.display_name]));
  return (r.data ?? []).map((x) => ({
    ...(x as TransportRequest),
    distance_km: toNum(x.distance_km),
    computed_price_ht: toNum(x.computed_price_ht),
    client_name: x.client_id ? (names.get(x.client_id) ?? null) : null,
  }));
});

// ---------------------------------------------------------------------------
// Disponibilités chauffeurs / porteurs
// ---------------------------------------------------------------------------

export type Availability = { id: string; available: boolean; reason: string | null };

const ACTIVE: MissionStatus[] = ["confirmee", "planifiee", "enlevee", "en_transit"];

/** Premier document échu à la date de la mission (AAAA-MM-JJ). */
function firstExpired(day: string, docs: [string, string | null][]): string | null {
  return docs.find(([, date]) => date !== null && date < day)?.[0] ?? null;
}

/** Chevauchement de deux créneaux [a1, a2] et [b1, b2]. */
function overlaps(a1: number, a2: number, b1: number, b2: number) {
  return a1 < b2 && b1 < a2;
}

export async function getAvailability(
  start: string,
  end: string,
  excludeMissionId?: string,
): Promise<{ drivers: Availability[]; trucks: Availability[] }> {
  await requireUser();
  let missions: Pick<Mission, "id" | "number" | "status" | "driver_id" | "truck_id" | "planned_pickup_at" | "planned_delivery_at">[];
  let absences: DriverAbsence[];
  let drivers: Pick<Driver, "id" | "status" | "license_expiry" | "fimo_fco_expiry" | "medical_expiry" | "driver_card_expiry">[];
  let trucks: Pick<Truck, "id" | "status" | "ct_expiry" | "insurance_expiry" | "tachograph_expiry">[];

  if (isDemoMode) {
    const ds = await getDemoDataset();
    missions = ds.missions;
    absences = ds.absences;
    drivers = ds.drivers;
    trucks = ds.trucks;
  } else {
    const sb = await createClient();
    const [m, a, d, t] = await Promise.all([
      sb
        .from("missions")
        .select("id, number, status, driver_id, truck_id, planned_pickup_at, planned_delivery_at")
        .in("status", ACTIVE)
        .lt("planned_pickup_at", end),
      sb.from("driver_absences").select("*").lte("start_date", end.slice(0, 10)).gte("end_date", start.slice(0, 10)),
      sb.from("drivers").select("id, status, license_expiry, fimo_fco_expiry, medical_expiry, driver_card_expiry"),
      sb.from("trucks").select("id, status, ct_expiry, insurance_expiry, tachograph_expiry"),
    ]);
    missions = m.data ?? [];
    absences = (a.data ?? []) as DriverAbsence[];
    drivers = d.data ?? [];
    trucks = t.data ?? [];
  }

  const s = new Date(start).getTime();
  const e = new Date(end).getTime();
  const busy = missions.filter(
    (m) =>
      m.id !== excludeMissionId &&
      ACTIVE.includes(m.status) &&
      m.planned_pickup_at &&
      overlaps(s, e, new Date(m.planned_pickup_at).getTime(), new Date(m.planned_delivery_at ?? m.planned_pickup_at).getTime()),
  );
  const day1 = start.slice(0, 10);
  const day2 = end.slice(0, 10);

  return {
    drivers: drivers.map((d) => {
      if (d.status !== "actif") return { id: d.id, available: false, reason: "Inactif" };
      const abs = absences.find((a) => a.driver_id === d.id && a.start_date <= day2 && a.end_date >= day1);
      if (abs) return { id: d.id, available: false, reason: abs.reason === "conges" ? "En congés" : "Absent" };
      const expired = firstExpired(day2, [
        ["Permis expiré", d.license_expiry],
        ["FIMO/FCO expirée", d.fimo_fco_expiry],
        ["Visite médicale expirée", d.medical_expiry],
        ["Carte conducteur expirée", d.driver_card_expiry],
      ]);
      if (expired) return { id: d.id, available: false, reason: expired };
      const m = busy.find((x) => x.driver_id === d.id);
      if (m) return { id: d.id, available: false, reason: `Déjà sur la mission #${m.number}` };
      return { id: d.id, available: true, reason: null };
    }),
    trucks: trucks.map((t) => {
      if (t.status === "maintenance") return { id: t.id, available: false, reason: "En maintenance" };
      if (t.status === "hors_service") return { id: t.id, available: false, reason: "Hors service" };
      const expired = firstExpired(day2, [
        ["Contrôle technique expiré", t.ct_expiry],
        ["Assurance expirée", t.insurance_expiry],
        ["Chronotachygraphe à contrôler", t.tachograph_expiry],
      ]);
      if (expired) return { id: t.id, available: false, reason: expired };
      const m = busy.find((x) => x.truck_id === t.id);
      if (m) return { id: t.id, available: false, reason: `Déjà sur la mission #${m.number}` };
      return { id: t.id, available: true, reason: null };
    }),
  };
}

// ---------------------------------------------------------------------------
// Écriture
// ---------------------------------------------------------------------------

export async function insertRequest(input: RequestInput, companyId: string | null, asPublic = false): Promise<string> {
  const status: RequestStatus = "nouvelle";
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const id = demoId();
      ds.requests.unshift({
        ...input,
        duration_min: input.duration_min ?? null,
        id,
        company_id: ds.company.id,
        status,
        created_at: new Date().toISOString(),
      });
      return id;
    });
  }
  // Formulaire public : pas de session → client service_role, entreprise principale.
  const sb = asPublic ? createAdminClient() : await createClient();
  let company = companyId;
  if (!company) {
    const { data } = await sb.from("companies").select("id").order("created_at").limit(1).single();
    company = data?.id ?? null;
  }
  const { data, error } = await sb
    .from("transport_requests")
    .insert({ ...input, company_id: company, status })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

export async function setRequestStatus(id: string, status: RequestStatus) {
  if (isDemoMode) {
    await mutateDemo((ds) => {
      const r = ds.requests.find((x) => x.id === id);
      if (r) r.status = status;
    });
    return;
  }
  const sb = await createClient();
  const { error } = await sb.from("transport_requests").update({ status }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function insertMission(input: MissionInput, companyId: string, userId: string): Promise<{ id: string; number: number }> {
  const { vehicles, ...mission } = input;
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const id = demoId();
      const number = Math.max(0, ...ds.missions.map((m) => m.number)) + 1;
      const now = new Date().toISOString();
      ds.missions.push({
        id,
        company_id: ds.company.id,
        number,
        status: mission.status,
        status_changed_at: now,
        client_id: mission.client_id,
        vehicle_stock_id: mission.vehicle_stock_id ?? null,
        transport_type: mission.transport_type,
        is_urgent: mission.is_urgent,
        pickup_address: mission.pickup_address,
        pickup_city: mission.pickup_city,
        pickup_lat: mission.pickup_lat,
        pickup_lng: mission.pickup_lng,
        pickup_contact: mission.pickup_contact ?? null,
        pickup_phone: mission.pickup_phone ?? null,
        delivery_contact: mission.delivery_contact ?? null,
        delivery_phone: mission.delivery_phone ?? null,
        delivery_address: mission.delivery_address,
        delivery_city: mission.delivery_city,
        delivery_lat: mission.delivery_lat,
        delivery_lng: mission.delivery_lng,
        planned_pickup_at: mission.planned_pickup_at,
        planned_delivery_at: mission.planned_delivery_at,
        picked_up_at: null,
        delivered_at: null,
        driver_id: null,
        truck_id: null,
        distance_km: mission.distance_km,
        price_ht: mission.price_ht,
        current_lat: null,
        current_lng: null,
        tracking_token: demoId(),
        created_at: now,
      });
      vehicles.forEach((v) => ds.missionVehicles.push({ id: demoId(), mission_id: id, ...v }));
      ds.activity.unshift({
        id: demoId(),
        type: "mission_created",
        entity_type: "mission",
        entity_id: id,
        title: `Mission #${number} créée`,
        amount: mission.price_ht,
        tone: "transport",
        created_at: now,
      });
      return { id, number };
    });
  }
  const sb = await createClient();
  const { data, error } = await sb
    .from("missions")
    .insert({ ...mission, company_id: companyId, created_by: userId })
    .select("id, number")
    .single();
  if (error) throw new Error(error.message);
  if (vehicles.length) {
    const { error: vErr } = await sb
      .from("mission_vehicles")
      .insert(vehicles.map((v) => ({ ...v, mission_id: data.id, company_id: companyId })));
    if (vErr) throw new Error(vErr.message);
  }
  return data;
}

const STATUS_WORDS: Partial<Record<MissionStatus, string>> = {
  confirmee: "confirmée",
  planifiee: "planifiée",
  enlevee: "enlevée",
  en_transit: "en transit",
  livree: "livrée",
  facturee: "facturée",
  annulee: "annulée",
};

/** Met à jour une mission. Retourne la mission avant modification (pour les automatisations). */
export async function patchMission(id: string, patch: MissionPatch): Promise<Mission | null> {
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const m = ds.missions.find((x) => x.id === id);
      if (!m) return null;
      const before = { ...m };
      const now = new Date().toISOString();
      Object.assign(m, patch);
      if (patch.status && patch.status !== before.status) {
        m.status_changed_at = now;
        if (patch.status === "enlevee" && !m.picked_up_at) m.picked_up_at = now;
        if (patch.status === "livree" && !m.delivered_at) m.delivered_at = now;
        // Même comportement que le trigger SQL create_invoice_on_delivery : facture brouillon
        if (
          patch.status === "livree" &&
          m.price_ht !== null &&
          !ds.invoices.some((i) => i.mission_id === id && i.status !== "annulee")
        ) {
          const invoiceId = demoId();
          const terms = ds.company.payment_terms_days ?? 30;
          const ht = m.price_ht;
          const vat = Math.round(ht * 20) / 100;
          ds.invoices.push({
            id: invoiceId,
            company_id: ds.company.id,
            number: null,
            kind: "transport",
            status: "brouillon",
            vat_regime: "normal",
            client_id: m.client_id,
            mission_id: id,
            vehicle_id: null,
            issue_date: now.slice(0, 10),
            due_date: new Date(Date.now() + terms * 86_400_000).toISOString().slice(0, 10),
            total_ht: ht,
            total_vat: vat,
            total_ttc: Math.round((ht + vat) * 100) / 100,
            amount_paid: 0,
            paid_at: null,
            notes: "Facture générée automatiquement à la livraison.",
            created_at: now,
          });
          ds.invoiceLines.push({
            id: demoId(),
            invoice_id: invoiceId,
            position: 0,
            label: `Transport mission #${m.number} — ${m.pickup_city ?? m.pickup_address} → ${m.delivery_city ?? m.delivery_address}`,
            description: null,
            quantity: 1,
            unit_price_ht: ht,
            vat_rate: 20,
            total_ht: ht,
          });
        }
        // Même comportement que le trigger SQL du fil d'activité
        ds.activity.unshift({
          id: demoId(),
          type: "mission_status",
          entity_type: "mission",
          entity_id: id,
          title: `Mission #${m.number} ${STATUS_WORDS[patch.status] ?? patch.status}`,
          amount: patch.status === "livree" ? m.price_ht : null,
          tone: patch.status === "livree" ? "success" : patch.status === "annulee" ? "danger" : "transport",
          created_at: now,
        });
      }
      return before;
    });
  }
  const sb = await createClient();
  const { data: before } = await sb.from("missions").select("*").eq("id", id).maybeSingle();
  if (!before) return null;
  const { error } = await sb.from("missions").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
  return before as Mission;
}

// ---------------------------------------------------------------------------
// Suivi public (sans session)
// ---------------------------------------------------------------------------

export type TrackingView = {
  number: number;
  status: MissionStatus;
  status_changed_at: string;
  pickup_city: string | null;
  delivery_city: string | null;
  pickup_lat: number | null;
  pickup_lng: number | null;
  delivery_lat: number | null;
  delivery_lng: number | null;
  current_lat: number | null;
  current_lng: number | null;
  planned_pickup_at: string | null;
  planned_delivery_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  vehicles: { make: string; model: string | null }[];
  company_name: string;
  company_phone: string | null;
};

/** Lecture par jeton de suivi : ne renvoie que des informations non sensibles. */
export async function getTrackingView(token: string): Promise<TrackingView | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  if (isDemoMode) {
    const ds = await getDemoDataset();
    const m = ds.missions.find((x) => x.tracking_token === token);
    if (!m) return null;
    return {
      ...pickTracking(m),
      vehicles: ds.missionVehicles.filter((v) => v.mission_id === m.id).map(({ make, model }) => ({ make, model })),
      company_name: ds.company.name,
      company_phone: ds.company.phone,
    };
  }
  const sb = createAdminClient();
  const { data: m } = await sb.from("missions").select("*").eq("tracking_token", token).maybeSingle();
  if (!m) return null;
  const [{ data: v }, { data: co }] = await Promise.all([
    sb.from("mission_vehicles").select("make, model").eq("mission_id", m.id),
    sb.from("companies").select("name, phone").eq("id", m.company_id).single(),
  ]);
  return { ...pickTracking(m as Mission), vehicles: v ?? [], company_name: co?.name ?? "", company_phone: co?.phone ?? null };
}

function pickTracking(m: Mission): Omit<TrackingView, "vehicles" | "company_name" | "company_phone"> {
  return {
    number: m.number,
    status: m.status,
    status_changed_at: m.status_changed_at,
    pickup_city: m.pickup_city,
    delivery_city: m.delivery_city,
    pickup_lat: m.pickup_lat,
    pickup_lng: m.pickup_lng,
    delivery_lat: m.delivery_lat,
    delivery_lng: m.delivery_lng,
    current_lat: m.current_lat,
    current_lng: m.current_lng,
    planned_pickup_at: m.planned_pickup_at,
    planned_delivery_at: m.planned_delivery_at,
    picked_up_at: m.picked_up_at,
    delivered_at: m.delivered_at,
  };
}
