import "server-only";
import { cache } from "react";
import { hasRole } from "@/lib/auth/roles";
import { requireUser, type SessionUser } from "@/lib/auth/session";
import { fuelReceiptLines, receiptDataUrl, transcriptReceiptLines } from "@/lib/demo/receipt-image";
import { demoId, getDemoDataset, isDemoMode, mutateDemo } from "@/lib/demo/store";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { monthBounds, sum } from "@/lib/trips/format";
import type { FuelTicket, Trip } from "./types";

/**
 * Journal des trajets et tickets carburant.
 * - Patron (admin) : tous les conducteurs.
 * - Conducteur : uniquement ses trajets et ses tickets (RLS trips_driver / fuel_tickets_driver).
 * Chaque requête filtre aussi par conducteur côté serveur, en plus de la RLS.
 */

export type LogDriver = { id: string; name: string; color: string; profile_id: string | null };

export type LogContext = {
  user: SessionUser;
  isBoss: boolean;
  myDriverId: string | null;
  /** Conducteurs visibles (le patron : tous ; un conducteur : lui seul). */
  drivers: LogDriver[];
};

export type TripRow = Trip & {
  driver_name: string;
  driver_color: string;
  tickets: FuelTicket[];
  total: number;
  liters_total: number;
};

const driverName = (d: { first_name: string; last_name: string }) => `${d.first_name} ${d.last_name}`.trim();
const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export const getLogContext = cache(async (): Promise<LogContext> => {
  const user = await requireUser();
  const isBoss = hasRole(user.role, ["exploitant"]);
  let all: LogDriver[];
  if (isDemoMode) {
    const ds = await getDemoDataset();
    all = ds.drivers
      .filter((d) => d.status !== "inactif" || d.profile_id === user.id)
      .map((d) => ({ id: d.id, name: driverName(d), color: d.color, profile_id: d.profile_id }));
  } else {
    const sb = await createClient();
    const { data } = await sb.from("drivers").select("id, first_name, last_name, color, profile_id, status").order("first_name");
    all = (data ?? [])
      .filter((d) => d.status !== "inactif" || d.profile_id === user.id)
      .map((d) => ({ id: d.id, name: driverName(d), color: d.color, profile_id: d.profile_id }));
  }
  const mine = all.find((d) => d.profile_id === user.id) ?? null;
  return { user, isBoss, myDriverId: mine?.id ?? null, drivers: isBoss ? all : mine ? [mine] : [] };
});

function decorate(trips: Trip[], tickets: FuelTicket[], drivers: LogDriver[]): TripRow[] {
  const byTrip = new Map<string, FuelTicket[]>();
  for (const t of tickets) byTrip.set(t.trip_id, [...(byTrip.get(t.trip_id) ?? []), t]);
  const dm = new Map(drivers.map((d) => [d.id, d]));
  return trips.map((t) => {
    const ts = (byTrip.get(t.id) ?? []).sort((a, b) => a.ticket_date.localeCompare(b.ticket_date) || a.created_at.localeCompare(b.created_at));
    return {
      ...t,
      driver_name: dm.get(t.driver_id)?.name ?? "—",
      driver_color: dm.get(t.driver_id)?.color ?? "#94a3b8",
      tickets: ts,
      total: sum(ts.map((x) => x.amount_ttc)),
      liters_total: sum(ts.map((x) => x.liters ?? 0)),
    };
  });
}

const tripSort = (a: Trip, b: Trip) => b.start_date.localeCompare(a.start_date) || b.created_at.localeCompare(a.created_at);

const toTicket = (r: Record<string, unknown>) =>
  ({ ...r, amount_ttc: Number(r.amount_ttc), liters: n(r.liters), ocr_amount: n(r.ocr_amount) }) as FuelTicket;

/** Trajets d'un mois (AAAA-MM), d'un conducteur ou de tous (patron), avec leurs tickets. */
export async function listTrips(opts: { month: string; driverId?: string | null; q?: string }): Promise<TripRow[]> {
  const ctx = await getLogContext();
  const driverId = ctx.isBoss ? (opts.driverId ?? null) : ctx.myDriverId;
  if (!ctx.isBoss && !driverId) return [];
  const { from, to } = monthBounds(opts.month);
  const q = opts.q?.trim().toLowerCase();
  const match = (t: Trip) =>
    !q ||
    [t.departure, t.destination, t.vehicle_plate, t.vehicle_model, t.notes ?? ""].some((f) =>
      f.toLowerCase().replace(/-/g, "").includes(q.replace(/-/g, "")),
    );

  let trips: Trip[];
  let tickets: FuelTicket[];
  if (isDemoMode) {
    const ds = await getDemoDataset();
    trips = ds.trips.filter((t) => t.start_date >= from && t.start_date <= to && (!driverId || t.driver_id === driverId));
    const ids = new Set(trips.map((t) => t.id));
    tickets = ds.fuelTickets.filter((x) => ids.has(x.trip_id));
  } else {
    const sb = await createClient();
    let query = sb.from("trips").select("*").gte("start_date", from).lte("start_date", to);
    if (driverId) query = query.eq("driver_id", driverId);
    const { data } = await query.order("start_date", { ascending: false }).limit(2000);
    trips = (data ?? []).map((t) => ({ ...t, km: n(t.km) })) as Trip[];
    const ids = trips.map((t) => t.id);
    tickets = [];
    for (let i = 0; i < ids.length; i += 200) {
      const { data: tk } = await sb.from("fuel_tickets").select("*").in("trip_id", ids.slice(i, i + 200));
      tickets.push(...(tk ?? []).map(toTicket));
    }
  }
  return decorate(trips.filter(match).sort(tripSort), tickets, ctx.drivers);
}

/** Un trajet avec ses tickets (null s'il n'est pas visible par l'utilisateur). */
export async function getTrip(id: string): Promise<TripRow | null> {
  const ctx = await getLogContext();
  let trip: Trip | undefined;
  let tickets: FuelTicket[];
  if (isDemoMode) {
    const ds = await getDemoDataset();
    trip = ds.trips.find((t) => t.id === id);
    tickets = ds.fuelTickets.filter((x) => x.trip_id === id);
  } else {
    const sb = await createClient();
    const { data } = await sb.from("trips").select("*").eq("id", id).maybeSingle();
    trip = data ? ({ ...data, km: n(data.km) } as Trip) : undefined;
    const { data: tk } = await sb.from("fuel_tickets").select("*").eq("trip_id", id);
    tickets = (tk ?? []).map(toTicket);
  }
  if (!trip) return null;
  if (!ctx.isBoss && trip.driver_id !== ctx.myDriverId) return null;
  return decorate([trip], tickets, ctx.drivers)[0];
}

export async function getTicket(id: string): Promise<{ ticket: FuelTicket; trip: TripRow } | null> {
  let ticket: FuelTicket | undefined;
  if (isDemoMode) {
    ticket = (await getDemoDataset()).fuelTickets.find((t) => t.id === id);
  } else {
    const sb = await createClient();
    const { data } = await sb.from("fuel_tickets").select("*").eq("id", id).maybeSingle();
    ticket = data ? toTicket(data) : undefined;
  }
  if (!ticket) return null;
  const trip = await getTrip(ticket.trip_id);
  return trip ? { ticket, trip } : null;
}

/** Trajets prévus par le patron et pas encore complétés (tous mois confondus). */
export async function listPlannedTrips(driverId?: string | null): Promise<TripRow[]> {
  const ctx = await getLogContext();
  const only = ctx.isBoss ? (driverId ?? null) : ctx.myDriverId;
  if (!ctx.isBoss && !only) return [];
  let trips: Trip[];
  let tickets: FuelTicket[];
  if (isDemoMode) {
    const ds = await getDemoDataset();
    trips = ds.trips.filter((t) => t.completed_at === null && (!only || t.driver_id === only));
    const ids = new Set(trips.map((t) => t.id));
    tickets = ds.fuelTickets.filter((x) => ids.has(x.trip_id));
  } else {
    const sb = await createClient();
    let query = sb.from("trips").select("*").is("completed_at", null);
    if (only) query = query.eq("driver_id", only);
    const { data } = await query.order("start_date").limit(200);
    trips = (data ?? []).map((t) => ({ ...t, km: n(t.km) })) as Trip[];
    const { data: tk } = trips.length ? await sb.from("fuel_tickets").select("*").in("trip_id", trips.map((t) => t.id)) : { data: [] };
    tickets = (tk ?? []).map(toTicket);
  }
  return decorate(trips.sort((a, b) => a.start_date.localeCompare(b.start_date)), tickets, ctx.drivers);
}

/** Véhicules déjà saisis (immatriculation → modèle), pour l'autocomplétion. */
export async function vehicleHistory(): Promise<{ plate: string; model: string }[]> {
  const ctx = await getLogContext();
  let rows: { vehicle_plate: string; vehicle_model: string; created_at: string; driver_id: string }[];
  if (isDemoMode) {
    rows = (await getDemoDataset()).trips;
  } else {
    const sb = await createClient();
    const { data } = await sb
      .from("trips")
      .select("vehicle_plate, vehicle_model, created_at, driver_id")
      .order("created_at", { ascending: false })
      .limit(500);
    rows = data ?? [];
  }
  const seen = new Map<string, string>();
  for (const r of [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    if (!ctx.isBoss && r.driver_id !== ctx.myDriverId) continue;
    if (!r.vehicle_plate) continue;
    if (!seen.has(r.vehicle_plate)) seen.set(r.vehicle_plate, r.vehicle_model);
  }
  return [...seen].map(([plate, model]) => ({ plate, model })).slice(0, 80);
}

// ---------------------------------------------------------------------------
// Écriture
// ---------------------------------------------------------------------------

export type TripWrite = Pick<
  Trip,
  "driver_id" | "start_date" | "end_date" | "departure" | "destination" | "vehicle_plate" | "vehicle_model" | "km" | "notes"
> & { completed_at?: string | null };

export async function insertTrip(row: TripWrite, user: SessionUser): Promise<string> {
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const id = demoId();
      const now = new Date().toISOString();
      ds.trips.push({ completed_at: now, ...row, id, company_id: user.companyId, created_by: user.id, created_at: now });
      return id;
    });
  }
  const sb = await createClient();
  const { data, error } = await sb
    .from("trips")
    .insert({ ...row, company_id: user.companyId, created_by: user.id })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

export async function updateTrip(id: string, row: TripWrite) {
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const t = ds.trips.find((x) => x.id === id);
      if (!t) return;
      Object.assign(t, row);
      // Même comportement que le trigger SQL : les tickets suivent le conducteur du trajet.
      for (const tk of ds.fuelTickets) if (tk.trip_id === id) tk.driver_id = row.driver_id;
    });
  }
  const sb = await createClient();
  const { error } = await sb.from("trips").update(row).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteTripRecord(id: string): Promise<string[]> {
  if (isDemoMode) {
    return mutateDemo((ds) => {
      ds.trips = ds.trips.filter((t) => t.id !== id);
      ds.fuelTickets = ds.fuelTickets.filter((t) => t.trip_id !== id);
      return [];
    });
  }
  const sb = await createClient();
  const { data: tk } = await sb.from("fuel_tickets").select("image_path").eq("trip_id", id);
  const { error } = await sb.from("trips").delete().eq("id", id);
  if (error) throw new Error(error.message);
  return (tk ?? []).map((t) => t.image_path as string);
}

export type TicketWrite = Pick<FuelTicket, "ticket_date" | "amount_ttc" | "liters" | "station" | "fuel_type">;
type TicketOcr = Pick<FuelTicket, "ocr_status" | "ocr_amount" | "ocr_data">;

export async function insertTicket(
  row: TicketWrite & Partial<TicketOcr> & { trip_id: string; image_path: string },
  trip: Trip,
  user: SessionUser,
): Promise<string> {
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const id = demoId();
      ds.fuelTickets.push({
        ...row,
        id,
        company_id: trip.company_id,
        driver_id: trip.driver_id,
        ocr_status: null,
        ocr_amount: null,
        ...row,
        created_at: new Date().toISOString(),
      });
      return id;
    });
  }
  const sb = await createClient();
  const { data, error } = await sb
    .from("fuel_tickets")
    .insert({ ...row, company_id: user.companyId, driver_id: trip.driver_id, created_by: user.id })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

export async function updateTicket(
  id: string,
  row: Partial<TicketWrite & { image_path: string; ocr_status: FuelTicket["ocr_status"]; ocr_data: FuelTicket["ocr_data"] }>,
) {
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const t = ds.fuelTickets.find((x) => x.id === id);
      if (t) Object.assign(t, row);
    });
  }
  const sb = await createClient();
  const { error } = await sb.from("fuel_tickets").update(row).eq("id", id);
  if (error) throw new Error(error.message);
}

/** Tickets déjà enregistrés (visibles) du même jour et du même montant : doublons possibles. */
export async function findSimilarTickets(date: string, amount: number): Promise<FuelTicket[]> {
  const ctx = await getLogContext();
  let tickets: FuelTicket[];
  if (isDemoMode) {
    tickets = (await getDemoDataset()).fuelTickets.filter((t) => t.ticket_date === date && Math.abs(t.amount_ttc - amount) < 0.005);
  } else {
    const sb = await createClient();
    const { data } = await sb.from("fuel_tickets").select("*").eq("ticket_date", date).eq("amount_ttc", amount).limit(5);
    tickets = (data ?? []).map(toTicket);
  }
  return ctx.isBoss ? tickets : tickets.filter((t) => t.driver_id === ctx.myDriverId);
}

export async function deleteTicketRecord(id: string): Promise<string | null> {
  if (isDemoMode) {
    return mutateDemo((ds) => {
      ds.fuelTickets = ds.fuelTickets.filter((t) => t.id !== id);
      return null;
    });
  }
  const sb = await createClient();
  const { data } = await sb.from("fuel_tickets").delete().eq("id", id).select("image_path").maybeSingle();
  return (data?.image_path as string | undefined) ?? null;
}

/** Suppression des scans dans le stockage (après suppression en base). */
export async function removeTicketFiles(paths: string[]) {
  const real = paths.filter((p) => p && !p.startsWith("data:") && !p.startsWith("demo:"));
  if (!real.length || isDemoMode) return;
  await createAdminClient().storage.from("fuel-tickets").remove(real);
}

// ---------------------------------------------------------------------------
// Images des tickets
// ---------------------------------------------------------------------------

export type TicketImage = { data: Buffer; format: "png" | "jpg"; contentType: string };

const imageCache = globalThis as typeof globalThis & { __ticketImages?: Map<string, TicketImage> };

/** Image du scan (fichier du bucket, image envoyée en démo, ou ticket de démonstration généré). */
export async function loadTicketImage(ticket: FuelTicket): Promise<TicketImage | null> {
  const p = ticket.image_path;
  if (p.startsWith("data:")) {
    const m = p.match(/^data:(image\/(png|jpeg|jpg|webp));base64,(.+)$/);
    if (!m) return null;
    return { data: Buffer.from(m[3], "base64"), format: m[2] === "png" ? "png" : "jpg", contentType: m[1] };
  }
  if (p.startsWith("demo:receipt:")) {
    const cacheMap = (imageCache.__ticketImages ??= new Map());
    const key = `${ticket.id}:${ticket.amount_ttc}:${ticket.liters}:${ticket.station}:${ticket.ticket_date}`;
    const hit = cacheMap.get(key);
    if (hit) return hit;
    const seed = Number(p.split(":")[2]) || 1;
    const [station, city] = (ticket.station ?? "Station - France").split(" - ");
    const url = receiptDataUrl(
      fuelReceiptLines({
        station: station.normalize("NFD").replace(/[̀-ͯ]/g, ""),
        city: (city ?? "").normalize("NFD").replace(/[̀-ͯ]/g, ""),
        date: ticket.ticket_date,
        time: `${String(7 + (seed % 12)).padStart(2, "0")}:${String((seed * 7) % 60).padStart(2, "0")}`,
        fuel: (ticket.fuel_type ?? "GAZOLE").normalize("NFD").replace(/[̀-ͯ]/g, ""),
        liters: ticket.liters ?? 40,
        amount: ticket.amount_ttc,
        pump: 1 + (seed % 9),
        card: String(1000 + ((seed * 7919) % 9000)),
      }),
      seed,
    );
    const img: TicketImage = { data: Buffer.from(url.split(",")[1], "base64"), format: "png", contentType: "image/png" };
    if (cacheMap.size > 500) cacheMap.clear();
    cacheMap.set(key, img);
    return img;
  }
  if (isDemoMode) return null;
  const { data, error } = await createAdminClient().storage.from("fuel-tickets").download(p);
  if (error || !data) return null;
  const type = data.type || "image/jpeg";
  return { data: Buffer.from(await data.arrayBuffer()), format: type.includes("png") ? "png" : "jpg", contentType: type };
}

/**
 * Ticket retranscrit au propre (format ticket de caisse) à partir des données du ticket.
 * Null pour les tickets de démonstration, déjà générés dans ce format.
 */
export function ticketTranscriptImage(ticket: FuelTicket): TicketImage | null {
  if (ticket.image_path.startsWith("demo:receipt:")) return null;
  const url = receiptDataUrl(
    transcriptReceiptLines({
      ocr: ticket.ocr_data ?? null,
      station: ticket.station,
      date: ticket.ticket_date,
      fuel: ticket.fuel_type,
      liters: ticket.liters,
      amount: ticket.amount_ttc,
    }),
    7,
  );
  return { data: Buffer.from(url.split(",")[1], "base64"), format: "png", contentType: "image/png" };
}

/** URL signée (1 h) du scan, pour la lecture automatique par n8n. */
export async function ticketSignedUrl(path: string): Promise<string | null> {
  if (isDemoMode || path.startsWith("data:") || path.startsWith("demo:")) return null;
  const { data } = await createAdminClient().storage.from("fuel-tickets").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}
