"use server";

import { refresh } from "next/cache";
import {
  getDriverContext,
  getDriverMission,
  insertReport,
  listMissionReports,
  reportsComplete,
  setDriverMissionProgress,
} from "@/lib/data/driver";
import type { DamageItem, PhotoSlot, ReportKind } from "@/lib/data/types";
import { isDemoMode } from "@/lib/demo/store";
import type { MissionStatus } from "@/lib/status";
import { notifyMissionStatus } from "@/lib/transport/notify";
import { DAMAGE_SEVERITIES, DAMAGE_TYPES, DAMAGE_ZONES, PHOTO_SLOTS } from "./labels";

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

export type ReportInput = {
  missionId: string;
  vehicleId: string | null;
  kind: ReportKind;
  photos: Partial<Record<PhotoSlot, string>>;
  damages: DamageItem[];
  odometer: number | null;
  fuelLevel: number | null;
  remarks: string;
  signerName: string;
  signaturePath: string;
  position: { lat: number; lng: number } | null;
};

/** Statuts depuis lesquels chaque PV peut être fait. */
const ALLOWED_FROM: Record<ReportKind, MissionStatus[]> = {
  enlevement: ["confirmee", "planifiee"],
  livraison: ["enlevee", "en_transit"],
};
const NEXT_STATUS: Record<ReportKind, MissionStatus> = { enlevement: "enlevee", livraison: "livree" };

const validPos = (p: ReportInput["position"]) =>
  p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 ? p : null;

/** Fichier envoyé par le chauffeur : dossier de la mission (Supabase) ou image en mémoire (démo). */
function validAsset(path: string | null | undefined, prefix: string) {
  if (!path) return false;
  return isDemoMode ? /^data:image\/(jpeg|png|webp);base64,/.test(path) : path.startsWith(prefix) && !path.includes("..");
}

export async function submitReport(input: ReportInput): Promise<Result<{ reportId: string; status: MissionStatus }>> {
  const ctx = await getDriverContext();
  const m = await getDriverMission(input.missionId);
  if (!m) return { ok: false, error: "Mission introuvable." };
  if (!ALLOWED_FROM[input.kind]?.includes(m.status))
    return { ok: false, error: input.kind === "enlevement" ? "L'enlèvement a déjà été validé." : "Faites d'abord le PV d'enlèvement." };

  const vehicle = input.vehicleId ? m.vehicles.find((v) => v.id === input.vehicleId) : null;
  if (m.vehicles.length > 0 && !vehicle) return { ok: false, error: "Véhicule inconnu pour cette mission." };

  const reports = await listMissionReports(m.id);
  if (reports.some((r) => r.kind === input.kind && r.mission_vehicle_id === (vehicle?.id ?? null)))
    return { ok: false, error: "Le PV de ce véhicule est déjà enregistré." };

  const prefix = `${ctx.user.companyId}/${m.id}/`;
  for (const slot of PHOTO_SLOTS)
    if (!validAsset(input.photos[slot.id], prefix)) return { ok: false, error: `Photo manquante : ${slot.label.toLowerCase()}.` };
  if (input.odometer === null || !Number.isInteger(input.odometer) || input.odometer < 0 || input.odometer > 2_000_000)
    return { ok: false, error: "Kilométrage du compteur invalide." };
  if (input.fuelLevel !== null && (input.fuelLevel < 0 || input.fuelLevel > 100))
    return { ok: false, error: "Niveau de carburant invalide." };
  if (!input.signerName.trim()) return { ok: false, error: "Indiquez le nom du signataire." };
  if (!validAsset(input.signaturePath, prefix)) return { ok: false, error: "La signature est obligatoire." };
  if (input.damages.length > 30) return { ok: false, error: "Trop de dommages déclarés." };

  const damages: DamageItem[] = [];
  for (const d of input.damages) {
    if (!DAMAGE_ZONES.some((z) => z.id === d.zone) || !(d.type in DAMAGE_TYPES) || !(d.severity in DAMAGE_SEVERITIES))
      return { ok: false, error: "Dommage incomplet." };
    if (d.photo_path && !validAsset(d.photo_path, prefix)) return { ok: false, error: "Photo de dommage invalide." };
    damages.push({ zone: d.zone, type: d.type, severity: d.severity, note: d.note?.trim().slice(0, 300) || null, photo_path: d.photo_path || null });
  }

  const pos = validPos(input.position);
  const reportId = await insertReport({
    company_id: ctx.user.companyId,
    mission_id: m.id,
    mission_vehicle_id: vehicle?.id ?? null,
    kind: input.kind,
    photos: Object.fromEntries(PHOTO_SLOTS.map((s) => [s.id, input.photos[s.id]!])),
    damages,
    odometer: input.odometer,
    fuel_level: input.fuelLevel,
    remarks: input.remarks.trim().slice(0, 1000) || null,
    signer_name: input.signerName.trim().slice(0, 120),
    signature_path: input.signaturePath,
    signed_at: new Date().toISOString(),
    driver_id: m.driver_id ?? ctx.driverId,
    lat: pos?.lat ?? null,
    lng: pos?.lng ?? null,
  });

  // Tous les véhicules ont leur PV : la mission avance (enlevée / livrée).
  let status = m.status;
  const all = await listMissionReports(m.id);
  if (reportsComplete(m, all, input.kind)) {
    status = NEXT_STATUS[input.kind];
    await setDriverMissionProgress(m.id, {
      status,
      ...(pos ? { current_lat: pos.lat, current_lng: pos.lng } : {}),
    });
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";
    await notifyMissionStatus(m, status, ctx.user.companyId, {
      reports: all
        .filter((r) => r.kind === input.kind)
        .map((r) => ({ id: r.id, pdf_url: `${appUrl}/api/pdf/pv/${r.id}`, signer: r.signer_name, damages: r.damages.length })),
    });
  }

  refresh();
  return { ok: true, data: { reportId, status } };
}

/** Départ vers le lieu de livraison (enlevée → en transit). */
export async function startTransit(missionId: string, position: { lat: number; lng: number } | null): Promise<Result> {
  const ctx = await getDriverContext();
  const m = await getDriverMission(missionId);
  if (!m) return { ok: false, error: "Mission introuvable." };
  if (m.status !== "enlevee") return { ok: false, error: "La mission doit être enlevée avant le départ." };
  const pos = validPos(position);
  await setDriverMissionProgress(m.id, { status: "en_transit", ...(pos ? { current_lat: pos.lat, current_lng: pos.lng } : {}) });
  await notifyMissionStatus(m, "en_transit", ctx.user.companyId);
  refresh();
  return { ok: true };
}

/** Position en direct (page de suivi client), envoyée pendant le transport. */
export async function sharePosition(missionId: string, position: { lat: number; lng: number }): Promise<Result> {
  const m = await getDriverMission(missionId);
  const pos = validPos(position);
  if (!m || !pos || (m.status !== "enlevee" && m.status !== "en_transit")) return { ok: false, error: "Position ignorée." };
  await setDriverMissionProgress(m.id, { current_lat: pos.lat, current_lng: pos.lng });
  return { ok: true };
}
