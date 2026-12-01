import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { catalogByKey } from "@/lib/automations/catalog";
import type { AutomationKey } from "@/lib/automations/trigger";
import { demoId, isDemoMode, mutateDemo } from "@/lib/demo/store";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Retours de n8n : POST /api/webhooks/n8n/<clé>
 * En-tête obligatoire « X-Webhook-Secret: <N8N_WEBHOOK_SECRET> ».
 *
 *  - vehicle_for_sale : { vehicle_id, title, text }         → annonce enregistrée
 *  - document_ocr     : { vehicle_id, fields: { … } }       → champs vides de la fiche complétés
 *  - mission_delivered: { invoice_id, sent: true }          → date d'envoi de la facture
 *  - quote_created    : { quote_id, sent: true }            → devis marqué envoyé
 *  - autres clés      : journalisé uniquement
 * Chaque retour est inscrit au journal (source « n8n-callback »).
 */

const OCR_FIELDS = [
  "make", "model", "version", "vin", "plate", "first_registration", "year", "mileage", "energy", "gearbox",
  "color", "fiscal_power", "power_hp", "doors", "seats", "purchase_price", "purchase_date",
] as const;

function authorized(request: NextRequest) {
  const secret = process.env.N8N_WEBHOOK_SECRET;
  if (!secret) return isDemoMode; // sans secret : refusé hors démo
  const given = request.headers.get("x-webhook-secret") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

export async function POST(request: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  if (!authorized(request)) return Response.json({ error: "Non autorisé" }, { status: 401 });
  const { key } = await params;
  if (!catalogByKey.has(key as AutomationKey)) return Response.json({ error: "Clé inconnue" }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "JSON invalide" }, { status: 400 });
  }
  const data = (body.data as Record<string, unknown>) ?? body;
  const now = new Date().toISOString();

  // ----- Mode démo : on journalise et on applique en mémoire ----------------
  if (isDemoMode) {
    const applied = await mutateDemo((ds) => {
      const automation = ds.automations.find((a) => a.key === key)!;
      let result = "journalisé";
      if (key === "vehicle_for_sale" && isUuid(data.vehicle_id)) {
        const v = ds.vehicles.find((x) => x.id === data.vehicle_id);
        if (v && typeof data.text === "string") {
          Object.assign(v, { ad_title: String(data.title ?? "").slice(0, 120) || null, ad_text: data.text, ad_generated_at: now });
          result = "annonce enregistrée";
        }
      }
      if (key === "document_ocr" && isUuid(data.vehicle_id) && data.fields && typeof data.fields === "object") {
        const v = ds.vehicles.find((x) => x.id === data.vehicle_id) as Record<string, unknown> | undefined;
        if (v) {
          const filled: string[] = [];
          for (const f of OCR_FIELDS) {
            const val = (data.fields as Record<string, unknown>)[f];
            if (val !== undefined && val !== null && val !== "" && (v[f] === null || v[f] === undefined || v[f] === "")) {
              v[f] = val;
              filled.push(f);
            }
          }
          result = `champs complétés : ${filled.join(", ") || "aucun"}`;
        }
      }
      ds.automationLogs.unshift({
        id: demoId(),
        automation_id: automation.id,
        status: "success",
        source: "n8n-callback",
        entity_type: null,
        entity_id: null,
        payload: data,
        response: { result },
        http_status: 200,
        duration_ms: 0,
        error: null,
        created_at: now,
      });
      return result;
    });
    return Response.json({ ok: true, result: applied });
  }

  // ----- Supabase -----------------------------------------------------------
  const db = createAdminClient();
  let companyId: string | null = null;
  let result = "journalisé";

  if (key === "vehicle_for_sale" && isUuid(data.vehicle_id) && typeof data.text === "string") {
    const { data: v } = await db.from("vehicles_stock").select("company_id").eq("id", data.vehicle_id).maybeSingle();
    if (v) {
      companyId = v.company_id;
      await db
        .from("vehicles_stock")
        .update({ ad_title: String(data.title ?? "").slice(0, 120) || null, ad_text: data.text, ad_generated_at: now })
        .eq("id", data.vehicle_id);
      result = "annonce enregistrée";
    }
  } else if (key === "document_ocr" && isUuid(data.vehicle_id) && data.fields && typeof data.fields === "object") {
    const { data: v } = await db.from("vehicles_stock").select("*").eq("id", data.vehicle_id).maybeSingle();
    if (v) {
      companyId = v.company_id;
      const patch: Record<string, unknown> = {};
      for (const f of OCR_FIELDS) {
        const val = (data.fields as Record<string, unknown>)[f];
        // On ne remplace jamais une valeur déjà saisie
        if (val !== undefined && val !== null && val !== "" && (v[f] === null || v[f] === "")) patch[f] = val;
      }
      if (Object.keys(patch).length) await db.from("vehicles_stock").update(patch).eq("id", data.vehicle_id);
      result = `champs complétés : ${Object.keys(patch).join(", ") || "aucun"}`;
    }
  } else if (key === "mission_delivered" && isUuid(data.invoice_id)) {
    const { data: inv } = await db.from("invoices").select("company_id").eq("id", data.invoice_id).maybeSingle();
    if (inv) {
      companyId = inv.company_id;
      if (data.sent) await db.from("invoices").update({ sent_at: now }).eq("id", data.invoice_id);
      result = "envoi de la facture confirmé";
    }
  } else if (key === "quote_created" && isUuid(data.quote_id)) {
    const { data: q } = await db.from("quotes").select("company_id, status").eq("id", data.quote_id).maybeSingle();
    if (q) {
      companyId = q.company_id;
      if (data.sent && q.status === "brouillon") await db.from("quotes").update({ status: "envoye", sent_at: now }).eq("id", data.quote_id);
      result = "envoi du devis confirmé";
    }
  }

  if (!companyId) {
    const { data: co } = await db.from("companies").select("id").order("created_at").limit(1).single();
    companyId = co?.id ?? null;
  }
  if (companyId) {
    const { data: automation } = await db.from("automations").select("id").eq("company_id", companyId).eq("key", key).maybeSingle();
    if (automation) {
      await db.from("automation_logs").insert({
        company_id: companyId,
        automation_id: automation.id,
        status: "success",
        source: "n8n-callback",
        payload: data,
        response: { result },
        http_status: 200,
        duration_ms: 0,
      });
    }
  }
  return Response.json({ ok: true, result });
}
