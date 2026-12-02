import "server-only";
import { cache } from "react";
import { requireRole, type SessionUser } from "@/lib/auth/session";
import { demoId, getDemoDataset, isDemoMode, mutateDemo } from "@/lib/demo/store";
import { parisDayKey } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getMission, listMissions, patchMission, type MissionDetail, type MissionPatch, type MissionRow } from "./transport";
import type { DeliveryReport, ReportKind } from "./types";

/**
 * Espace chauffeur : missions du chauffeur connecté et PV d'enlèvement / de livraison.
 * - Supabase : la RLS limite la lecture aux missions du chauffeur ; les changements
 *   de statut passent par le client service_role après vérification de l'affectation.
 * - L'administrateur voit toutes les missions (contrôle).
 */

export type DriverContext = {
  user: SessionUser;
  driverId: string | null;
  driverName: string | null;
  /** Admin : aperçu de toutes les missions. */
  overview: boolean;
};

export const getDriverContext = cache(async (): Promise<DriverContext> => {
  const user = await requireRole(["chauffeur"]);
  let driver: { id: string; full_name: string } | null = null;
  if (isDemoMode) {
    const ds = await getDemoDataset();
    const d = ds.drivers.find((x) => x.profile_id === user.id);
    driver = d ? { id: d.id, full_name: d.full_name } : null;
  } else {
    const sb = await createClient();
    const { data } = await sb.from("drivers").select("id, full_name").eq("profile_id", user.id).maybeSingle();
    driver = data;
  }
  return { user, driverId: driver?.id ?? null, driverName: driver?.full_name ?? null, overview: user.role === "admin" };
});

const ACTIVE = ["confirmee", "planifiee", "enlevee", "en_transit"] as const;

export type DriverMissionGroups = {
  today: MissionRow[];
  upcoming: MissionRow[];
  done: MissionRow[];
};

/** Missions du jour (dont celles en cours ou en retard), à venir (7 jours) et livrées récemment. */
export async function listDriverMissions(now: Date): Promise<DriverMissionGroups> {
  const ctx = await getDriverContext();
  const all = (await listMissions()).filter((m) => (ctx.overview ? m.driver_id !== null : m.driver_id === ctx.driverId));
  const today = parisDayKey(now)!;
  const in7 = parisDayKey(new Date(now.getTime() + 7 * 86_400_000))!;
  const dayOf = (m: MissionRow) => parisDayKey(m.planned_pickup_at) ?? today;
  const byPickup = (a: MissionRow, b: MissionRow) =>
    (a.planned_pickup_at ?? "").localeCompare(b.planned_pickup_at ?? "");

  const active = all.filter((m) => (ACTIVE as readonly string[]).includes(m.status));
  return {
    today: active
      .filter((m) => m.status === "enlevee" || m.status === "en_transit" || dayOf(m) <= today)
      .sort((a, b) => Number(b.status === "en_transit" || b.status === "enlevee") - Number(a.status === "en_transit" || a.status === "enlevee") || byPickup(a, b)),
    upcoming: active
      .filter((m) => m.status !== "enlevee" && m.status !== "en_transit" && dayOf(m) > today && dayOf(m) <= in7)
      .sort(byPickup),
    done: all
      .filter((m) => (m.status === "livree" || m.status === "facturee") && m.delivered_at && now.getTime() - new Date(m.delivered_at).getTime() < 2 * 86_400_000)
      .sort((a, b) => (b.delivered_at ?? "").localeCompare(a.delivered_at ?? "")),
  };
}

/** Mission du chauffeur connecté (null si elle ne lui est pas affectée). */
export async function getDriverMission(id: string): Promise<MissionDetail | null> {
  const ctx = await getDriverContext();
  const m = await getMission(id);
  if (!m) return null;
  if (!ctx.overview && m.driver_id !== ctx.driverId) return null;
  return m;
}

// ---------------------------------------------------------------------------
// PV
// ---------------------------------------------------------------------------

const toReport = (r: Record<string, unknown>): DeliveryReport =>
  ({
    ...r,
    photos: (r.photos ?? {}) as DeliveryReport["photos"],
    damages: (r.damages ?? []) as DeliveryReport["damages"],
  }) as DeliveryReport;

/** PV d'une mission (lecture filtrée par la RLS). */
export async function listMissionReports(missionId: string): Promise<DeliveryReport[]> {
  if (isDemoMode) {
    const ds = await getDemoDataset();
    return ds.deliveryReports.filter((r) => r.mission_id === missionId).sort((a, b) => a.created_at.localeCompare(b.created_at));
  }
  const sb = await createClient();
  const { data } = await sb
    .from("delivery_reports")
    .select("*")
    .eq("mission_id", missionId)
    .order("created_at", { ascending: true });
  return (data ?? []).map(toReport);
}

export async function getReport(id: string): Promise<DeliveryReport | null> {
  if (isDemoMode) {
    const ds = await getDemoDataset();
    return ds.deliveryReports.find((r) => r.id === id) ?? null;
  }
  const sb = await createClient();
  const { data } = await sb.from("delivery_reports").select("*").eq("id", id).maybeSingle();
  return data ? toReport(data) : null;
}

export type ReportInsert = Omit<DeliveryReport, "id" | "created_at" | "pdf_path">;

export async function insertReport(row: ReportInsert): Promise<string> {
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const id = demoId();
      ds.deliveryReports.push({ ...row, id, pdf_path: null, created_at: new Date().toISOString() });
      return id;
    });
  }
  // RLS « reports_driver » : le chauffeur n'écrit que sur ses missions.
  const sb = await createClient();
  const { data, error } = await sb.from("delivery_reports").insert(row).select("id").single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

/** Avancement de la mission par le chauffeur (affectation vérifiée par l'appelant). */
export async function setDriverMissionProgress(id: string, patch: MissionPatch) {
  if (isDemoMode) return patchMission(id, patch);
  const { error } = await createAdminClient().from("missions").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
  return null;
}

/** Un PV de ce type existe-t-il pour chaque véhicule de la mission ? */
export function reportsComplete(mission: MissionDetail, reports: DeliveryReport[], kind: ReportKind) {
  const done = new Set(reports.filter((r) => r.kind === kind).map((r) => r.mission_vehicle_id));
  return mission.vehicles.length === 0 ? done.size > 0 : mission.vehicles.every((v) => done.has(v.id));
}

/**
 * URL affichable d'une photo ou d'une signature de PV :
 * URL de données en démo, sinon URL signée (1 h) du bucket privé.
 */
export async function reportAssetUrls(paths: (string | null | undefined)[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const toSign: string[] = [];
  for (const p of paths) {
    if (!p) continue;
    if (p.startsWith("data:") || p.startsWith("http")) out.set(p, p);
    else toSign.push(p);
  }
  if (toSign.length && !isDemoMode) {
    const { data } = await createAdminClient().storage.from("delivery-reports").createSignedUrls(toSign, 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) out.set(s.path, s.signedUrl);
  }
  return out;
}
