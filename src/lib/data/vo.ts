import "server-only";
import { cache } from "react";
import { requireUser } from "@/lib/auth/session";
import { demoId, getDemoDataset, isDemoMode, mutateDemo } from "@/lib/demo/store";
import { vehicleMargins as demoMargins } from "@/lib/demo/views";
import type { MissionStatus, VehicleStatus } from "@/lib/status";
import { SUPABASE_URL } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { Client, DocumentRow, Supplier, VehicleCost, VehicleMargin, VehiclePhoto, VehicleStock } from "./types";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type VehicleListRow = VehicleMargin & {
  year: number | null;
  mileage: number | null;
  energy: VehicleStock["energy"];
  gearbox: VehicleStock["gearbox"];
  color: string | null;
  version: string | null;
  target_sale_price: number | null;
  cover_url: string | null;
  photos_count: number;
  dormant: boolean;
};

export type VehicleDetail = VehicleStock & {
  margin: VehicleMargin;
  costs: VehicleCost[];
  photos: VehiclePhoto[];
  documents: DocumentRow[];
  supplier_name: string | null;
  buyer_name: string | null;
  missions: { id: string; number: number; status: MissionStatus }[];
  dormant: boolean;
  dormant_days_threshold: number;
  /** Prix modifié il y a moins de 15 jours : pas de nouvelle suggestion de baisse. */
  recently_repriced: boolean;
};

export type VoLookups = {
  suppliers: Pick<Supplier, "id" | "name" | "category">[];
  clients: Pick<Client, "id" | "display_name">[];
  dormantDays: number;
  companyId: string;
};

export type VehicleInput = Omit<
  VehicleStock,
  "id" | "company_id" | "reference" | "status_changed_at" | "created_at" | "sold_price" | "sold_at" | "buyer_client_id"
> & { sold_price?: number | null; sold_at?: string | null; buyer_client_id?: string | null };

export type VehiclePatch = Partial<Omit<VehicleStock, "id" | "company_id" | "reference" | "created_at">>;

export type CostInput = Omit<VehicleCost, "id" | "vehicle_id">;

const IN_STOCK: VehicleStatus[] = ["achete", "en_preparation", "en_vente"];
const NUMERIC = ["purchase_price", "target_sale_price", "sold_price"] as const;

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const publicPhotoUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/vehicle-photos/${path}`;

function recentlyRepriced(at: string | null | undefined) {
  return !!at && Date.now() - new Date(at).getTime() < 15 * 86_400_000;
}

function isDormant(m: Pick<VehicleMargin, "status" | "days_in_stock">, threshold: number) {
  return IN_STOCK.includes(m.status) && (m.days_in_stock ?? 0) > threshold;
}

// ---------------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------------

export const getVoLookups = cache(async (): Promise<VoLookups> => {
  const user = await requireUser();
  if (isDemoMode) {
    const ds = await getDemoDataset();
    return {
      suppliers: ds.suppliers.map(({ id, name, category }) => ({ id, name, category })),
      clients: ds.clients.map(({ id, display_name }) => ({ id, display_name })),
      dormantDays: ds.company.dormant_stock_days,
      companyId: ds.company.id,
    };
  }
  const sb = await createClient();
  const [s, c, co] = await Promise.all([
    sb.from("suppliers").select("id, name, category").eq("is_archived", false).order("name"),
    sb.from("clients").select("id, display_name").eq("is_archived", false).order("display_name"),
    sb.from("companies").select("dormant_stock_days").eq("id", user.companyId).single(),
  ]);
  return {
    suppliers: s.data ?? [],
    clients: c.data ?? [],
    dormantDays: co.data?.dormant_stock_days ?? 60,
    companyId: user.companyId,
  };
});

export const listVehicles = cache(async (): Promise<VehicleListRow[]> => {
  const { dormantDays } = await getVoLookups();
  if (isDemoMode) {
    const ds = await getDemoDataset();
    const margins = new Map(demoMargins(ds, new Date()).map((m) => [m.id, m]));
    return ds.vehicles.map((v) => {
      const photos = ds.vehiclePhotos.filter((p) => p.vehicle_id === v.id);
      const m = margins.get(v.id)!;
      return {
        ...m,
        year: v.year,
        mileage: v.mileage,
        energy: v.energy,
        gearbox: v.gearbox,
        color: v.color,
        version: v.version,
        target_sale_price: v.target_sale_price,
        cover_url: (photos.find((p) => p.is_cover) ?? photos[0])?.url ?? null,
        photos_count: photos.length,
        dormant: isDormant(m, dormantDays),
      };
    });
  }
  const sb = await createClient();
  const [m, v, p] = await Promise.all([
    sb.from("v_vehicle_margins").select("*"),
    sb.from("vehicles_stock").select("id, year, mileage, energy, gearbox, color, version, target_sale_price"),
    sb.from("vehicle_photos").select("vehicle_id, file_path, is_cover, position").order("position"),
  ]);
  const details = new Map((v.data ?? []).map((x) => [x.id, x]));
  const photos = new Map<string, { file_path: string; is_cover: boolean }[]>();
  for (const ph of p.data ?? []) photos.set(ph.vehicle_id, [...(photos.get(ph.vehicle_id) ?? []), ph]);
  return (m.data ?? []).map((row) => {
    const margin = {
      ...row,
      purchase_price: num(row.purchase_price),
      total_costs: Number(row.total_costs),
      cost_price: Number(row.cost_price),
      sale_price: num(row.sale_price),
      margin: num(row.margin),
      margin_pct: num(row.margin_pct),
    } as VehicleMargin;
    const d = details.get(row.id);
    const ph = photos.get(row.id) ?? [];
    const cover = ph.find((x) => x.is_cover) ?? ph[0];
    return {
      ...margin,
      year: d?.year ?? null,
      mileage: d?.mileage ?? null,
      energy: d?.energy ?? null,
      gearbox: d?.gearbox ?? null,
      color: d?.color ?? null,
      version: d?.version ?? null,
      target_sale_price: num(d?.target_sale_price),
      cover_url: cover ? publicPhotoUrl(cover.file_path) : null,
      photos_count: ph.length,
      dormant: isDormant(margin, dormantDays),
    };
  });
});

export async function getVehicle(id: string): Promise<VehicleDetail | null> {
  const { dormantDays } = await getVoLookups();
  if (isDemoMode) {
    const ds = await getDemoDataset();
    const v = ds.vehicles.find((x) => x.id === id);
    if (!v) return null;
    const margin = demoMargins(ds, new Date()).find((m) => m.id === id)!;
    return {
      ...v,
      margin,
      costs: ds.vehicleCosts.filter((c) => c.vehicle_id === id).sort((a, b) => a.cost_date.localeCompare(b.cost_date)),
      photos: ds.vehiclePhotos.filter((p) => p.vehicle_id === id).sort((a, b) => a.position - b.position),
      documents: ds.documents.filter((d) => d.entity_type === "vehicle" && d.entity_id === id),
      supplier_name: ds.suppliers.find((s) => s.id === v.supplier_id)?.name ?? null,
      buyer_name: ds.clients.find((c) => c.id === v.buyer_client_id)?.display_name ?? null,
      missions: ds.missions
        .filter((m) => m.vehicle_stock_id === id)
        .map(({ id: mid, number, status }) => ({ id: mid, number, status })),
      dormant: isDormant(margin, dormantDays),
      dormant_days_threshold: dormantDays,
      recently_repriced: recentlyRepriced(v.price_changed_at),
    };
  }
  const sb = await createClient();
  const { data: v } = await sb.from("vehicles_stock").select("*").eq("id", id).maybeSingle();
  if (!v) return null;
  const [m, c, p, d, s, b, ms] = await Promise.all([
    sb.from("v_vehicle_margins").select("*").eq("id", id).single(),
    sb.from("vehicle_costs").select("*").eq("vehicle_id", id).order("cost_date"),
    sb.from("vehicle_photos").select("*").eq("vehicle_id", id).order("position"),
    sb.from("documents").select("*").eq("entity_type", "vehicle").eq("entity_id", id).order("created_at"),
    v.supplier_id ? sb.from("suppliers").select("name").eq("id", v.supplier_id).maybeSingle() : Promise.resolve({ data: null }),
    v.buyer_client_id
      ? sb.from("clients").select("display_name").eq("id", v.buyer_client_id).maybeSingle()
      : Promise.resolve({ data: null }),
    sb.from("missions").select("id, number, status").eq("vehicle_stock_id", id),
  ]);
  // Documents privés : liens signés valables 1 h
  const docs = await Promise.all(
    (d.data ?? []).map(async (doc) => {
      const { data: signed } = await sb.storage.from("documents").createSignedUrl(doc.file_path, 3600);
      return { ...doc, url: signed?.signedUrl ?? null } as DocumentRow;
    }),
  );
  const margin = {
    ...m.data,
    purchase_price: num(m.data?.purchase_price),
    total_costs: Number(m.data?.total_costs ?? 0),
    cost_price: Number(m.data?.cost_price ?? 0),
    sale_price: num(m.data?.sale_price),
    margin: num(m.data?.margin),
    margin_pct: num(m.data?.margin_pct),
  } as VehicleMargin;
  const vehicle = { ...v } as VehicleStock;
  for (const k of NUMERIC) (vehicle as Record<string, unknown>)[k] = num(v[k]);
  return {
    ...vehicle,
    margin,
    costs: (c.data ?? []).map((x) => ({ ...x, amount_ht: Number(x.amount_ht) })) as VehicleCost[],
    photos: (p.data ?? []).map((x) => ({ ...x, url: publicPhotoUrl(x.file_path) })) as VehiclePhoto[],
    documents: docs,
    supplier_name: s.data?.name ?? null,
    buyer_name: b.data?.display_name ?? null,
    missions: (ms.data ?? []) as VehicleDetail["missions"],
    dormant: isDormant(margin, dormantDays),
    dormant_days_threshold: dormantDays,
    recently_repriced: recentlyRepriced(vehicle.price_changed_at),
  };
}

// ---------------------------------------------------------------------------
// Écriture
// ---------------------------------------------------------------------------

const STATUS_WORDS: Partial<Record<VehicleStatus, string>> = {
  achete: "achetée",
  en_preparation: "en préparation",
  en_vente: "en vente",
  reserve: "réservée",
  livre: "livrée",
};

export async function insertVehicle(input: VehicleInput, companyId: string, userId: string): Promise<string> {
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const id = demoId();
      const n = Math.max(0, ...ds.vehicles.map((v) => Number(v.reference.slice(3)) || 0)) + 1;
      const now = new Date().toISOString();
      ds.vehicles.push({
        ...input,
        id,
        company_id: ds.company.id,
        reference: `VO-${String(n).padStart(4, "0")}`,
        status_changed_at: now,
        created_at: now,
        sold_price: input.sold_price ?? null,
        sold_at: input.sold_at ?? null,
        buyer_client_id: input.buyer_client_id ?? null,
        purchase_date: input.purchase_date ?? (input.status !== "repere" ? now.slice(0, 10) : null),
      });
      return id;
    });
  }
  const sb = await createClient();
  const { data, error } = await sb
    .from("vehicles_stock")
    .insert({ ...input, company_id: companyId, created_by: userId })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

/** Met à jour un véhicule ; retourne l'état précédent. */
export async function patchVehicle(id: string, patch: VehiclePatch): Promise<VehicleStock | null> {
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const v = ds.vehicles.find((x) => x.id === id);
      if (!v) return null;
      const before = { ...v };
      const now = new Date().toISOString();
      Object.assign(v, patch);
      if (patch.target_sale_price !== undefined && patch.target_sale_price !== before.target_sale_price) {
        v.price_changed_at = now; // même règle que le trigger SQL vehicles_price_changed
      }
      if (patch.status && patch.status !== before.status) {
        // Mêmes règles que le trigger SQL vehicles_before_write
        v.status_changed_at = now;
        if (patch.status === "vendu" && !v.sold_at) v.sold_at = now.slice(0, 10);
        if (patch.status === "livre" && !v.delivered_at) v.delivered_at = now.slice(0, 10);
        if (patch.status === "achete" && !v.purchase_date) v.purchase_date = now.slice(0, 10);
        const costs = ds.vehicleCosts.filter((c) => c.vehicle_id === id).reduce((s, c) => s + c.amount_ht, 0);
        const sold = patch.status === "vendu";
        ds.activity.unshift({
          id: demoId(),
          type: "vehicle_status",
          entity_type: "vehicle",
          entity_id: id,
          title: sold ? `${v.make} ${v.model} vendue` : `${v.make} ${v.model} → ${STATUS_WORDS[patch.status] ?? patch.status}`,
          amount: sold ? (v.sold_price ?? v.target_sale_price ?? 0) - (v.purchase_price ?? 0) - costs : null,
          tone: sold ? "success" : "vo",
          created_at: now,
        });
      }
      return before;
    });
  }
  const sb = await createClient();
  const { data: before } = await sb.from("vehicles_stock").select("*").eq("id", id).maybeSingle();
  if (!before) return null;
  const { error } = await sb.from("vehicles_stock").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
  return before as VehicleStock;
}

export async function insertCost(vehicleId: string, input: CostInput, companyId: string) {
  if (isDemoMode) {
    await mutateDemo((ds) => ds.vehicleCosts.push({ ...input, id: demoId(), vehicle_id: vehicleId }));
    return;
  }
  const sb = await createClient();
  const { error } = await sb.from("vehicle_costs").insert({ ...input, vehicle_id: vehicleId, company_id: companyId });
  if (error) throw new Error(error.message);
}

export async function removeCost(costId: string) {
  if (isDemoMode) {
    await mutateDemo((ds) => {
      ds.vehicleCosts = ds.vehicleCosts.filter((c) => c.id !== costId);
    });
    return;
  }
  const sb = await createClient();
  const { error } = await sb.from("vehicle_costs").delete().eq("id", costId);
  if (error) throw new Error(error.message);
}

export async function insertPhoto(vehicleId: string, filePath: string, companyId: string): Promise<void> {
  if (isDemoMode) {
    await mutateDemo((ds) => {
      const existing = ds.vehiclePhotos.filter((p) => p.vehicle_id === vehicleId);
      ds.vehiclePhotos.push({
        id: demoId(),
        vehicle_id: vehicleId,
        file_path: filePath,
        url: filePath, // en démo : URL de données
        position: existing.length,
        is_cover: existing.length === 0,
      });
    });
    return;
  }
  const sb = await createClient();
  const { count } = await sb.from("vehicle_photos").select("id", { count: "exact", head: true }).eq("vehicle_id", vehicleId);
  const { error } = await sb.from("vehicle_photos").insert({
    vehicle_id: vehicleId,
    company_id: companyId,
    file_path: filePath,
    position: count ?? 0,
    is_cover: !count,
  });
  if (error) throw new Error(error.message);
}

export async function reorderPhotos(vehicleId: string, orderedIds: string[]) {
  if (isDemoMode) {
    await mutateDemo((ds) => {
      for (const p of ds.vehiclePhotos) {
        if (p.vehicle_id === vehicleId) p.position = orderedIds.indexOf(p.id);
      }
    });
    return;
  }
  const sb = await createClient();
  await Promise.all(orderedIds.map((pid, position) => sb.from("vehicle_photos").update({ position }).eq("id", pid).eq("vehicle_id", vehicleId)));
}

export async function setCoverPhoto(vehicleId: string, photoId: string) {
  if (isDemoMode) {
    await mutateDemo((ds) => {
      for (const p of ds.vehiclePhotos) if (p.vehicle_id === vehicleId) p.is_cover = p.id === photoId;
    });
    return;
  }
  const sb = await createClient();
  // Index unique « une seule couverture » : retirer l'ancienne d'abord
  await sb.from("vehicle_photos").update({ is_cover: false }).eq("vehicle_id", vehicleId);
  const { error } = await sb.from("vehicle_photos").update({ is_cover: true }).eq("id", photoId);
  if (error) throw new Error(error.message);
}

/** Supprime une photo ; retourne le chemin du fichier à effacer du stockage. */
export async function removePhoto(photoId: string): Promise<string | null> {
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const p = ds.vehiclePhotos.find((x) => x.id === photoId);
      if (!p) return null;
      ds.vehiclePhotos = ds.vehiclePhotos.filter((x) => x.id !== photoId);
      const rest = ds.vehiclePhotos.filter((x) => x.vehicle_id === p.vehicle_id).sort((a, b) => a.position - b.position);
      rest.forEach((x, i) => (x.position = i));
      if (p.is_cover && rest[0]) rest[0].is_cover = true;
      return null;
    });
  }
  const sb = await createClient();
  const { data: p } = await sb.from("vehicle_photos").select("*").eq("id", photoId).maybeSingle();
  if (!p) return null;
  await sb.from("vehicle_photos").delete().eq("id", photoId);
  if (p.is_cover) {
    const { data: next } = await sb.from("vehicle_photos").select("id").eq("vehicle_id", p.vehicle_id).order("position").limit(1);
    if (next?.[0]) await sb.from("vehicle_photos").update({ is_cover: true }).eq("id", next[0].id);
  }
  return p.file_path;
}

export async function insertDocument(
  vehicleId: string,
  doc: { doc_type: string; label: string; file_path: string; mime_type: string; size_bytes: number; expires_at: string | null },
  companyId: string,
  userId: string,
) {
  if (isDemoMode) {
    await mutateDemo((ds) =>
      ds.documents.push({
        id: demoId(),
        entity_type: "vehicle",
        entity_id: vehicleId,
        ...doc,
        url: doc.file_path,
        created_at: new Date().toISOString(),
      }),
    );
    return;
  }
  const sb = await createClient();
  const { error } = await sb.from("documents").insert({
    ...doc,
    entity_type: "vehicle",
    entity_id: vehicleId,
    company_id: companyId,
    uploaded_by: userId,
  });
  if (error) throw new Error(error.message);
}

export async function removeDocument(docId: string): Promise<string | null> {
  if (isDemoMode) {
    await mutateDemo((ds) => {
      ds.documents = ds.documents.filter((d) => d.id !== docId);
    });
    return null;
  }
  const sb = await createClient();
  const { data } = await sb.from("documents").select("file_path").eq("id", docId).maybeSingle();
  await sb.from("documents").delete().eq("id", docId);
  return data?.file_path ?? null;
}
