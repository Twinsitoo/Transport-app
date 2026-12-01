"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { triggerAutomation, webhookEnvName } from "@/lib/automations/trigger";
import { insertMission } from "@/lib/data/transport";
import type { VehicleCost } from "@/lib/data/types";
import {
  getVehicle,
  insertCost,
  insertDocument,
  insertPhoto,
  insertVehicle,
  patchVehicle,
  removeCost,
  removeDocument,
  removePhoto,
  reorderPhotos,
  setCoverPhoto,
  type VehicleInput,
  type VehiclePatch,
} from "@/lib/data/vo";
import { getDemoDataset, isDemoMode } from "@/lib/demo/store";
import { geocode, route } from "@/lib/geo";
import { VEHICLE_STATUS, type VehicleStatus } from "@/lib/status";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { buildAdTemplate, type GeneratedAd } from "./ad-template";

const VO_ROLES = ["commercial_vo"] as const;

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/i;
const PLATE_RE = /^([A-Z]{2}-?\d{3}-?[A-Z]{2}|\d{1,4}\s?[A-Z]{1,3}\s?\d{2,3})$/i;

function validateVehicle(v: Partial<VehicleInput>): string | null {
  if (v.make !== undefined && !v.make.trim()) return "La marque est obligatoire.";
  if (v.model !== undefined && !v.model.trim()) return "Le modèle est obligatoire.";
  if (v.vin && !VIN_RE.test(v.vin.trim())) return "Le VIN doit comporter 17 caractères (sans I, O ni Q).";
  if (v.plate && !PLATE_RE.test(v.plate.trim())) return "Immatriculation invalide (format AB-123-CD).";
  const year = v.year;
  if (year && (year < 1950 || year > new Date().getFullYear() + 1)) return "Année invalide.";
  for (const [k, label] of [
    ["purchase_price", "Prix d'achat"],
    ["target_sale_price", "Prix de vente"],
    ["sold_price", "Prix de vente réel"],
    ["mileage", "Kilométrage"],
  ] as const) {
    const val = v[k];
    if (val !== null && val !== undefined && (Number.isNaN(val) || val < 0)) return `${label} invalide.`;
  }
  return null;
}

function normalize<T extends Partial<VehicleInput>>(v: T): T {
  return {
    ...v,
    ...(v.vin !== undefined && { vin: v.vin?.trim().toUpperCase() || null }),
    ...(v.plate !== undefined && {
      plate: v.plate?.trim().toUpperCase().replace(/^([A-Z]{2})-?(\d{3})-?([A-Z]{2})$/, "$1-$2-$3") || null,
    }),
  };
}

// ---------------------------------------------------------------------------
// Véhicule
// ---------------------------------------------------------------------------

export async function createVehicle(input: VehicleInput): Promise<ActionResult<{ id: string }>> {
  const user = await requireRole(VO_ROLES);
  const err = validateVehicle(input);
  if (err) return { ok: false, error: err };
  const id = await insertVehicle(normalize(input), user.companyId, user.id);
  refresh();
  return { ok: true, data: { id } };
}

export async function updateVehicle(id: string, patch: VehiclePatch): Promise<ActionResult> {
  await requireRole(VO_ROLES);
  const err = validateVehicle(patch as Partial<VehicleInput>);
  if (err) return { ok: false, error: err };
  const rest = { ...patch };
  delete rest.status; // le statut passe par changeVehicleStatus
  await patchVehicle(id, normalize(rest));
  refresh();
  return { ok: true };
}

/** Statuts qui exigent un prix d'achat. */
const NEEDS_PURCHASE: VehicleStatus[] = ["achete", "en_preparation", "en_vente", "reserve", "vendu", "livre"];

export async function changeVehicleStatus(
  id: string,
  status: VehicleStatus,
  sale?: { soldPrice: number; buyerClientId: string | null; soldAt: string },
): Promise<ActionResult> {
  const user = await requireRole(VO_ROLES);
  if (!(status in VEHICLE_STATUS)) return { ok: false, error: "Statut inconnu." };
  const v = await getVehicle(id);
  if (!v) return { ok: false, error: "Véhicule introuvable." };
  if (NEEDS_PURCHASE.includes(status) && !v.purchase_price)
    return { ok: false, error: "Renseignez le prix d'achat avant de passer à cette étape." };
  if (status === "en_vente" && !v.target_sale_price)
    return { ok: false, error: "Renseignez le prix de vente avant de mettre en vente." };
  if (status === "vendu" && !sale && !v.sold_price)
    return { ok: false, error: "Indiquez le prix de vente réel." };
  if (status === "livre" && !sale && !v.sold_price)
    return { ok: false, error: "Enregistrez d'abord la vente (prix réel et acheteur)." };

  const patch: VehiclePatch = { status };
  if (sale) Object.assign(patch, { sold_price: sale.soldPrice, buyer_client_id: sale.buyerClientId, sold_at: sale.soldAt });
  await patchVehicle(id, patch);

  const opts = { companyId: user.companyId, entity: { type: "vehicle", id } };
  if (status === "en_vente" && v.status !== "en_vente") {
    await triggerAutomation(
      "vehicle_for_sale",
      { vehicle_id: id, reference: v.reference, make: v.make, model: v.model, price: v.target_sale_price },
      opts,
    );
  }
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Frais
// ---------------------------------------------------------------------------

const COST_CATEGORIES: VehicleCost["category"][] = [
  "transport", "reparation", "carrosserie", "pneumatiques", "controle_technique", "nettoyage", "administratif", "autre",
];

export async function addVehicleCost(
  vehicleId: string,
  input: { category: VehicleCost["category"]; label: string; amount_ht: number; supplier_id: string | null; cost_date: string },
): Promise<ActionResult> {
  const user = await requireRole(VO_ROLES);
  if (!COST_CATEGORIES.includes(input.category)) return { ok: false, error: "Catégorie inconnue." };
  if (!input.label.trim()) return { ok: false, error: "Indiquez un libellé." };
  if (!Number.isFinite(input.amount_ht) || input.amount_ht <= 0) return { ok: false, error: "Montant invalide." };
  await insertCost(vehicleId, { ...input, label: input.label.trim(), amount_ht: Math.round(input.amount_ht * 100) / 100 }, user.companyId);
  refresh();
  return { ok: true };
}

export async function deleteVehicleCost(costId: string): Promise<ActionResult> {
  await requireRole(VO_ROLES);
  await removeCost(costId);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Photos et documents
// ---------------------------------------------------------------------------

/**
 * Enregistre une photo déjà envoyée dans le stockage (Supabase),
 * ou une image compressée en URL de données (mode démo, ≈ 200 Ko).
 */
export async function addVehiclePhoto(vehicleId: string, filePath: string): Promise<ActionResult> {
  const user = await requireRole(VO_ROLES);
  if (isDemoMode ? !filePath.startsWith("data:image/") : !filePath.startsWith(`${user.companyId}/`))
    return { ok: false, error: "Fichier invalide." };
  if (isDemoMode && filePath.length > 1_500_000) return { ok: false, error: "Image trop lourde pour le mode démo." };
  await insertPhoto(vehicleId, filePath, user.companyId);
  refresh();
  return { ok: true };
}

export async function reorderVehiclePhotos(vehicleId: string, orderedIds: string[]): Promise<ActionResult> {
  await requireRole(VO_ROLES);
  await reorderPhotos(vehicleId, orderedIds);
  refresh();
  return { ok: true };
}

export async function setVehicleCover(vehicleId: string, photoId: string): Promise<ActionResult> {
  await requireRole(VO_ROLES);
  await setCoverPhoto(vehicleId, photoId);
  refresh();
  return { ok: true };
}

export async function deleteVehiclePhoto(photoId: string): Promise<ActionResult> {
  await requireRole(VO_ROLES);
  const path = await removePhoto(photoId);
  if (path && !isDemoMode) await (await createClient()).storage.from("vehicle-photos").remove([path]);
  refresh();
  return { ok: true };
}

export async function addVehicleDocument(
  vehicleId: string,
  doc: { doc_type: string; label: string; file_path: string; mime_type: string; size_bytes: number; expires_at: string | null },
): Promise<ActionResult> {
  const user = await requireRole(VO_ROLES);
  if (!doc.label.trim()) return { ok: false, error: "Indiquez un nom de document." };
  if (isDemoMode && doc.file_path.length > 3_000_000) return { ok: false, error: "Fichier trop lourd pour le mode démo." };
  await insertDocument(vehicleId, doc, user.companyId, user.id);

  // Lecture IA : carte grise ou facture d'achat → pré-remplissage de la fiche (retour n8n)
  if (doc.doc_type === "carte_grise" || doc.doc_type === "facture_achat") {
    let fileUrl: string | null = null;
    if (!isDemoMode) {
      const { data } = await createAdminClient().storage.from("documents").createSignedUrl(doc.file_path, 3600);
      fileUrl = data?.signedUrl ?? null;
    }
    await triggerAutomation(
      "document_ocr",
      {
        vehicle_id: vehicleId,
        doc_type: doc.doc_type,
        mime_type: doc.mime_type,
        file_url: fileUrl,
        callback_url: `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/api/webhooks/n8n/document_ocr`,
      },
      { companyId: user.companyId, entity: { type: "vehicle", id: vehicleId } },
    );
  }
  refresh();
  return { ok: true };
}

export async function deleteVehicleDocument(docId: string): Promise<ActionResult> {
  await requireRole(VO_ROLES);
  const path = await removeDocument(docId);
  if (path && !isDemoMode) await (await createClient()).storage.from("documents").remove([path]);
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Annonce IA
// ---------------------------------------------------------------------------

/**
 * Génère l'annonce : webhook n8n « vehicle_for_sale » (IA) s'il répond avec
 * { title, text } ; sinon modèle local. Le texte n'est pas enregistré tant que
 * l'utilisateur ne l'a pas validé.
 */
export async function generateAd(vehicleId: string): Promise<ActionResult<GeneratedAd & { source: "ia" | "modele" }>> {
  const user = await requireRole(VO_ROLES);
  const v = await getVehicle(vehicleId);
  if (!v) return { ok: false, error: "Véhicule introuvable." };

  let company = { name: user.companyName, phone: null as string | null, city: null as string | null };
  if (isDemoMode) {
    const ds = await getDemoDataset();
    company = { name: ds.company.name, phone: ds.company.phone, city: ds.company.city };
  } else {
    const { data } = await createAdminClient().from("companies").select("name, phone, city").eq("id", user.companyId).single();
    if (data) company = data;

    const url = process.env[webhookEnvName("vehicle_for_sale")];
    if (url) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(process.env.N8N_WEBHOOK_SECRET ? { "X-Webhook-Secret": process.env.N8N_WEBHOOK_SECRET } : {}),
          },
          body: JSON.stringify({
            event: "vehicle_for_sale",
            mode: "generate_ad",
            company,
            vehicle: {
              make: v.make, model: v.model, version: v.version, year: v.year, mileage: v.mileage, energy: v.energy,
              gearbox: v.gearbox, color: v.color, options: v.options, power_hp: v.power_hp, price: v.target_sale_price,
              vat_regime: v.vat_regime,
            },
          }),
          signal: AbortSignal.timeout(30_000),
        });
        if (res.ok) {
          const json = (await res.json()) as Partial<GeneratedAd>;
          if (json.title && json.text) return { ok: true, data: { title: json.title, text: json.text, source: "ia" } };
        }
      } catch {
        // repli sur le modèle local
      }
    }
  }
  return { ok: true, data: { ...buildAdTemplate(v, company), source: "modele" } };
}

export async function saveAd(vehicleId: string, ad: { title: string; text: string }): Promise<ActionResult> {
  await requireRole(VO_ROLES);
  await patchVehicle(vehicleId, {
    ad_title: ad.title.trim().slice(0, 120) || null,
    ad_text: ad.text.trim() || null,
    ad_generated_at: new Date().toISOString(),
  });
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Lien avec le transport : rapatriement du véhicule acheté
// ---------------------------------------------------------------------------

export async function createRepatriationMission(
  vehicleId: string,
  input: { pickupAddress: string; pickupDate: string | null },
): Promise<ActionResult<{ id: string; number: number }>> {
  const user = await requireRole(VO_ROLES);
  const v = await getVehicle(vehicleId);
  if (!v) return { ok: false, error: "Véhicule introuvable." };
  if (input.pickupAddress.trim().length < 5) return { ok: false, error: "Indiquez l'adresse d'enlèvement." };

  // Livraison : adresse de l'entreprise
  let companyAddress: string;
  if (isDemoMode) {
    const { company } = await getDemoDataset();
    companyAddress = `${company.address}, ${company.postal_code} ${company.city}`;
  } else {
    const { data } = await createAdminClient()
      .from("companies")
      .select("address, postal_code, city")
      .eq("id", user.companyId)
      .single();
    companyAddress = [data?.address, data?.postal_code, data?.city].filter(Boolean).join(" ");
  }
  const [from, to] = await Promise.all([geocode(input.pickupAddress), geocode(companyAddress)]);
  if (!from) return { ok: false, error: "Adresse d'enlèvement introuvable." };
  const r = to ? await route(from, to) : null;
  const pickupAt = input.pickupDate ? new Date(`${input.pickupDate}T09:00:00+01:00`).toISOString() : null;

  const { id, number } = await insertMission(
    {
      client_id: null,
      vehicle_stock_id: vehicleId,
      transport_type: "plateau",
      is_urgent: false,
      pickup_address: from.label,
      pickup_city: from.city,
      pickup_lat: from.lat,
      pickup_lng: from.lng,
      delivery_address: to?.label ?? companyAddress,
      delivery_city: to?.city ?? null,
      delivery_lat: to?.lat ?? null,
      delivery_lng: to?.lng ?? null,
      planned_pickup_at: pickupAt,
      planned_delivery_at:
        pickupAt && r ? new Date(new Date(pickupAt).getTime() + (r.durationMin + 60) * 60_000).toISOString() : null,
      distance_km: r?.distanceKm ?? null,
      price_ht: null, // transport interne : coût à reporter dans les frais du véhicule
      status: "confirmee",
      notes: `Rapatriement du véhicule ${v.reference} (${v.make} ${v.model}).`,
      vehicles: [{ make: v.make, model: v.model, plate: v.plate, is_rolling: true }],
    },
    user.companyId,
    user.id,
  );
  refresh();
  // Le commercial VO n'a pas accès au planning transport : on reste sur la fiche véhicule.
  return { ok: true, data: { id, number } };
}
