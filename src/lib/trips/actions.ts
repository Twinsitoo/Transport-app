"use server";

import { refresh } from "next/cache";
import { triggerAutomation } from "@/lib/automations/trigger";
import {
  deleteTicketRecord,
  deleteTripRecord,
  findSimilarTickets,
  getLogContext,
  getTicket,
  getTrip,
  insertTicket,
  insertTrip,
  removeTicketFiles,
  ticketSignedUrl,
  updateTicket,
  updateTrip,
  type TripWrite,
} from "@/lib/data/trips";
import { isDemoMode } from "@/lib/demo/store";
import { euro, FUEL_TYPES, normalizePlate, placeShort, shortDate } from "./format";
import { isTicketOcrConfigured, readingAgrees, readTicketImage, sanitizeReading, type TicketReading } from "./ticket-ocr";

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const isDate = (v: string | null | undefined): v is string =>
  !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const clean = (v: string | null | undefined, max = 200) => (v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

export type TripInput = {
  driverId: string;
  startDate: string;
  endDate: string | null;
  departure: string;
  destination: string;
  plate: string;
  model: string;
  km: number | null;
  notes: string;
  /** Patron : trajet prévu, à compléter par le conducteur (véhicule facultatif). */
  planned?: boolean;
};

/** Crée ou modifie un trajet. Un conducteur ne peut saisir que pour lui-même. */
export async function saveTrip(input: TripInput, id?: string): Promise<Result<{ id: string }>> {
  const ctx = await getLogContext();
  const driverId = ctx.isBoss ? input.driverId : ctx.myDriverId;
  if (!driverId || !ctx.drivers.some((d) => d.id === driverId))
    return {
      ok: false,
      error: ctx.isBoss ? "Choisissez le conducteur." : "Votre compte n'est relié à aucun conducteur.",
    };
  if (!isDate(input.startDate)) return { ok: false, error: "Date du trajet invalide." };
  if (input.endDate && (!isDate(input.endDate) || input.endDate < input.startDate))
    return {
      ok: false,
      error: "La date de fin doit être après la date de départ.",
    };

  const row: TripWrite = {
    driver_id: driverId,
    start_date: input.startDate,
    end_date: input.endDate && input.endDate !== input.startDate ? input.endDate : null,
    departure: clean(input.departure),
    destination: clean(input.destination),
    vehicle_plate: normalizePlate(clean(input.plate, 20)),
    vehicle_model: clean(input.model, 120),
    km: input.km === null || Number.isNaN(input.km) ? null : Math.round(input.km),
    notes: clean(input.notes, 500) || null,
  };
  if (!row.departure || !row.destination) return { ok: false, error: "Indiquez le départ et l'arrivée." };
  if (row.km !== null && (row.km < 0 || row.km > 5000)) return { ok: false, error: "Kilométrage invalide." };

  const existing = id ? await getTrip(id) : null;
  if (id && !existing) return { ok: false, error: "Trajet introuvable." };
  // Un trajet prévu (pas encore validé) peut rester sans véhicule.
  const planned = existing ? existing.completed_at === null : ctx.isBoss && !!input.planned;
  const vehicleError = checkVehicle(row);
  if (vehicleError && !planned) return { ok: false, error: vehicleError };
  if (planned && row.vehicle_plate && !row.vehicle_model) return { ok: false, error: "Indiquez aussi le modèle exact du véhicule." };

  if (id) {
    await updateTrip(id, row);
    refresh();
    return { ok: true, data: { id } };
  }
  const newId = await insertTrip({ ...row, completed_at: planned ? null : new Date().toISOString() }, ctx.user);
  refresh();
  return { ok: true, data: { id: newId } };
}

function checkVehicle(row: Pick<TripWrite, "vehicle_plate" | "vehicle_model">): string | null {
  if (!row.vehicle_plate) return "Indiquez l'immatriculation du véhicule.";
  if (row.vehicle_model.length < 3) return "Indiquez le modèle exact du véhicule.";
  return null;
}

/** Le conducteur (ou le patron) valide un trajet prévu une fois complété. */
export async function completeTrip(id: string): Promise<Result> {
  const trip = await getTrip(id);
  if (!trip) return { ok: false, error: "Trajet introuvable." };
  if (trip.completed_at) return { ok: true };
  const err = checkVehicle(trip);
  if (err) return { ok: false, error: `${err} Touchez « Compléter » pour l'ajouter.` };
  await updateTrip(id, {
    driver_id: trip.driver_id,
    start_date: trip.start_date,
    end_date: trip.end_date,
    departure: trip.departure,
    destination: trip.destination,
    vehicle_plate: trip.vehicle_plate,
    vehicle_model: trip.vehicle_model,
    km: trip.km,
    notes: trip.notes,
    completed_at: new Date().toISOString(),
  });
  refresh();
  return { ok: true };
}

export async function deleteTrip(id: string): Promise<Result> {
  const trip = await getTrip(id);
  if (!trip) return { ok: false, error: "Trajet introuvable." };
  const files = await deleteTripRecord(id);
  await removeTicketFiles(files);
  refresh();
  return { ok: true };
}

export type TicketInput = {
  tripId: string;
  ticketDate: string;
  amount: number;
  liters: number | null;
  station: string;
  fuelType: string;
  /** Scan envoyé (obligatoire à la création). */
  imagePath?: string;
  /** Lecture IA faite pendant le scan (lignes du ticket pour la retranscription). */
  ocr?: TicketReading | null;
};

/**
 * Lecture automatique d'un ticket par l'IA (photo redressée, en URL de données).
 * « off » : clé ANTHROPIC_API_KEY absente, la saisie reste manuelle.
 */
export async function readTicket(dataUrl: string): Promise<{ ok: true; data: TicketReading } | { ok: false; error: "off" | "unreadable" }> {
  await getLogContext();
  if (!isTicketOcrConfigured()) return { ok: false, error: "off" };
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m || dataUrl.length > 3_500_000) return { ok: false, error: "unreadable" };
  const data = await readTicketImage(m[2], m[1] as "image/jpeg" | "image/png" | "image/webp");
  return data ? { ok: true, data } : { ok: false, error: "unreadable" };
}

/**
 * Doublon probable : un ticket du même jour et du même montant existe déjà
 * (avec la même heure si la lecture IA l'a relevée sur les deux).
 */
export async function checkDuplicateTicket(input: { ticketDate: string; amount: number; time?: string | null }): Promise<string | null> {
  if (!isDate(input.ticketDate) || !Number.isFinite(input.amount)) return null;
  const same = (await findSimilarTickets(input.ticketDate, Math.round(input.amount * 100) / 100)).find(
    (t) => !input.time || !t.ocr_data?.time || t.ocr_data.time === input.time,
  );
  if (!same) return null;
  const trip = await getTrip(same.trip_id);
  return `Un ticket de ${euro(same.amount_ttc)} du ${shortDate(same.ticket_date)} est déjà enregistré${
    trip ? ` (trajet ${placeShort(trip.departure)} → ${placeShort(trip.destination)}, ${trip.driver_name})` : ""
  }. Est-ce le même ticket ?`;
}

function validTicket(input: TicketInput): string | null {
  if (!isDate(input.ticketDate)) return "Date du ticket invalide.";
  if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 5000) return "Montant du ticket invalide.";
  if (input.liters !== null && (!Number.isFinite(input.liters) || input.liters < 0 || input.liters > 1500))
    return "Nombre de litres invalide.";
  if (input.fuelType && !(FUEL_TYPES as readonly string[]).includes(input.fuelType)) return "Carburant inconnu.";
  return null;
}

/** Ajoute un ticket scanné à un trajet (le conducteur du ticket est celui du trajet). */
export async function addTicket(input: TicketInput): Promise<Result<{ id: string }>> {
  const ctx = await getLogContext();
  const trip = await getTrip(input.tripId);
  if (!trip) return { ok: false, error: "Trajet introuvable." };
  const err = validTicket(input);
  if (err) return { ok: false, error: err };
  const path = input.imagePath ?? "";
  const okPath = isDemoMode
    ? /^data:image\/(jpeg|png|webp);base64,/.test(path) && path.length < 3_000_000
    : path.startsWith(`${ctx.user.companyId}/${trip.driver_id}/`) && !path.includes("..");
  if (!okPath) return { ok: false, error: "Le scan du ticket est manquant." };
  const ocr = input.ocr && Array.isArray(input.ocr.lines) ? sanitizeReading(input.ocr) : null;

  const id = await insertTicket(
    {
      trip_id: trip.id,
      ticket_date: input.ticketDate,
      amount_ttc: Math.round(input.amount * 100) / 100,
      liters: input.liters === null ? null : Math.round(input.liters * 100) / 100,
      station: clean(input.station, 120) || null,
      fuel_type: input.fuelType || null,
      image_path: path,
      // Lignes lues gardées pour le PDF seulement si elles concordent avec la saisie.
      ...(ocr && { ocr_data: readingAgrees(ocr, input) ? ocr : null, ocr_status: "done" as const, ocr_amount: ocr.amount_ttc }),
    },
    trip,
    ctx.user,
  );
  if (ocr) {
    refresh();
    return { ok: true, data: { id } };
  }

  // Lecture automatique (n8n) pour contrôler le montant saisi.
  const res = await triggerAutomation(
    "fuel_ticket_ocr",
    {
      ticket_id: id,
      trip_id: trip.id,
      driver: trip.driver_name,
      amount_ttc: input.amount,
      ticket_date: input.ticketDate,
      image_url: await ticketSignedUrl(path),
    },
    { companyId: ctx.user.companyId, entity: { type: "fuel_ticket", id } },
  );
  if (res.status === "success" && !isDemoMode) await updateTicket(id, { ocr_status: "pending" });

  refresh();
  return { ok: true, data: { id } };
}

export async function editTicket(id: string, input: TicketInput): Promise<Result> {
  const found = await getTicket(id);
  if (!found) return { ok: false, error: "Ticket introuvable." };
  const err = validTicket(input);
  if (err) return { ok: false, error: err };
  const ocr = found.ticket.ocr_data;
  await updateTicket(id, {
    ...(ocr && !readingAgrees(ocr, input) && { ocr_data: null }),
    ticket_date: input.ticketDate,
    amount_ttc: Math.round(input.amount * 100) / 100,
    liters: input.liters === null ? null : Math.round(input.liters * 100) / 100,
    station: clean(input.station, 120) || null,
    fuel_type: input.fuelType || null,
  });
  refresh();
  return { ok: true };
}

export async function deleteTicket(id: string): Promise<Result> {
  const found = await getTicket(id);
  if (!found) return { ok: false, error: "Ticket introuvable." };
  const path = await deleteTicketRecord(id);
  if (path) await removeTicketFiles([path]);
  refresh();
  return { ok: true };
}
