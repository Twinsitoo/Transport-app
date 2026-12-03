import "server-only";
import { demoId, isDemoMode, mutateDemo } from "@/lib/demo/store";
import { createAdminClient } from "@/lib/supabase/admin";

/** Clés des automatisations (table automations.key). */
export type AutomationKey =
  | "quote_created"
  | "quote_reminder"
  | "mission_confirmed"
  | "mission_status_changed"
  | "mission_delivered"
  | "invoice_reminder"
  | "document_expiring"
  | "stock_dormant"
  | "vehicle_for_sale"
  | "weekly_report"
  | "document_ocr"
  | "fuel_ticket_ocr";

export type TriggerResult =
  | { status: "success"; httpStatus: number }
  | { status: "error"; error: string; httpStatus?: number }
  | { status: "skipped"; reason: string };

/** Variable d'environnement de l'URL n8n : N8N_WEBHOOK_MISSION_STATUS_CHANGED, etc. */
export function webhookEnvName(key: AutomationKey) {
  return `N8N_WEBHOOK_${key.toUpperCase()}`;
}

/**
 * Déclenche une automatisation :
 *   1. vérifie qu'elle est active pour l'entreprise ;
 *   2. appelle le webhook n8n (URL en base, sinon variable d'environnement) ;
 *   3. journalise le résultat dans automation_logs (compteurs mis à jour par trigger SQL).
 * Ne lève jamais d'exception : une automatisation en échec ne bloque pas l'action métier.
 */
export async function triggerAutomation(
  key: AutomationKey,
  payload: Record<string, unknown>,
  opts: {
    companyId: string;
    source?: "app" | "cron" | "manuel";
    entity?: { type: string; id: string };
    /** Test manuel : s'exécute même si l'automatisation est désactivée. */
    force?: boolean;
  },
): Promise<TriggerResult> {
  if (isDemoMode) {
    // Mode démo : aucun appel réseau, mais l'exécution est journalisée (simulée).
    return mutateDemo((ds) => {
      const a = ds.automations.find((x) => x.key === key);
      if (!a) return { status: "skipped", reason: "Automatisation inconnue." } as TriggerResult;
      if (!a.is_active && !opts.force) return { status: "skipped", reason: "Automatisation désactivée." } as TriggerResult;
      const now = new Date().toISOString();
      ds.automationLogs.unshift({
        id: demoId(),
        automation_id: a.id,
        status: "success",
        source: opts.source ?? "app",
        entity_type: opts.entity?.type ?? null,
        entity_id: opts.entity?.id ?? null,
        payload: { event: key, sent_at: now, company_id: opts.companyId, data: payload },
        response: { simulated: true, message: "Mode démo : webhook non appelé" },
        http_status: 200,
        duration_ms: 0,
        error: null,
        created_at: now,
      });
      Object.assign(a, { last_run_at: now, last_status: "success", run_count: a.run_count + 1 });
      return { status: "success", httpStatus: 200 } as TriggerResult;
    });
  }

  const db = createAdminClient();
  const { data: automation } = await db
    .from("automations")
    .select("id, is_active, webhook_url")
    .eq("company_id", opts.companyId)
    .eq("key", key)
    .maybeSingle();

  if (!automation) return { status: "skipped", reason: "Automatisation inconnue." };
  if (!automation.is_active && !opts.force) return { status: "skipped", reason: "Automatisation désactivée." };

  const url = automation.webhook_url || process.env[webhookEnvName(key)];
  const body = { event: key, sent_at: new Date().toISOString(), company_id: opts.companyId, data: payload };
  const started = Date.now();
  let result: TriggerResult;
  let response: unknown = null;

  if (!url) {
    result = { status: "error", error: `Aucune URL de webhook (${webhookEnvName(key)}).` };
  } else {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.N8N_WEBHOOK_SECRET ? { "X-Webhook-Secret": process.env.N8N_WEBHOOK_SECRET } : {}),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      const text = await res.text();
      try {
        response = JSON.parse(text);
      } catch {
        response = text.slice(0, 2000);
      }
      result = res.ok
        ? { status: "success", httpStatus: res.status }
        : { status: "error", httpStatus: res.status, error: `HTTP ${res.status}` };
    } catch (e) {
      result = { status: "error", error: e instanceof Error ? e.message : "Erreur réseau" };
    }
  }

  await db.from("automation_logs").insert({
    company_id: opts.companyId,
    automation_id: automation.id,
    status: result.status === "success" ? "success" : "error",
    source: opts.source ?? "app",
    entity_type: opts.entity?.type ?? null,
    entity_id: opts.entity?.id ?? null,
    payload: body,
    response,
    http_status: "httpStatus" in result ? (result.httpStatus ?? null) : null,
    duration_ms: Date.now() - started,
    error: result.status === "error" ? result.error : null,
  });

  return result;
}
