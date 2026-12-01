"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { listAutomations, patchAutomation } from "@/lib/data/automations";
import { catalogByKey } from "./catalog";
import { runDailyJobs, type JobResult } from "./jobs";
import { triggerAutomation, type AutomationKey, type TriggerResult } from "./trigger";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

// Réservé à l'administrateur (requireRole([]) : aucun autre rôle autorisé)

export async function toggleAutomation(id: string, active: boolean): Promise<ActionResult> {
  await requireRole([]);
  await patchAutomation(id, { is_active: active });
  refresh();
  return { ok: true };
}

export async function saveAutomationSettings(
  id: string,
  input: { webhook_url: string; days: string },
): Promise<ActionResult> {
  await requireRole([]);
  const url = input.webhook_url.trim();
  if (url && !/^https:\/\/[^\s]+$/i.test(url)) return { ok: false, error: "L'URL du webhook doit commencer par https://" };
  const current = (await listAutomations()).find((a) => a.id === id);
  if (!current) return { ok: false, error: "Automatisation introuvable." };

  const config = { ...current.config };
  if (input.days.trim()) {
    const days = input.days
      .split(/[,;\s]+/)
      .filter(Boolean)
      .map(Number);
    if (days.some((d) => !Number.isInteger(d) || d < 0 || d > 365)) return { ok: false, error: "Jours invalides (ex. 7, 15, 30)." };
    config.days = Array.isArray(current.config.days) ? [...new Set(days)].sort((a, b) => a - b) : days[0];
  }
  await patchAutomation(id, { webhook_url: url || null, config });
  refresh();
  return { ok: true };
}

/** Envoie l'exemple du catalogue au webhook (même si l'automatisation est désactivée). */
export async function testAutomation(id: string): Promise<ActionResult<TriggerResult>> {
  const user = await requireRole([]);
  const a = (await listAutomations()).find((x) => x.id === id);
  if (!a) return { ok: false, error: "Automatisation introuvable." };
  const entry = catalogByKey.get(a.key as AutomationKey);
  const result = await triggerAutomation(a.key as AutomationKey, { test: true, ...(entry?.example ?? {}) }, {
    companyId: user.companyId,
    source: "manuel",
    force: true,
  });
  refresh();
  return { ok: true, data: result };
}

export async function runScheduledNow(): Promise<ActionResult<JobResult[]>> {
  await requireRole([]);
  const results = await runDailyJobs();
  refresh();
  return { ok: true, data: results };
}
