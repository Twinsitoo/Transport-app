import "server-only";
import { cache } from "react";
import { requireRole } from "@/lib/auth/session";
import { webhookEnvName, type AutomationKey } from "@/lib/automations/trigger";
import { getDemoDataset, isDemoMode, mutateDemo } from "@/lib/demo/store";
import { createClient } from "@/lib/supabase/server";
import type { AutomationLog, AutomationRow } from "./types";

export type AutomationView = AutomationRow & {
  /** Le webhook est configuré (URL en base ou variable d'environnement). */
  configured: boolean;
  env_name: string;
  runs_7d: number;
  errors_7d: number;
};

export const listAutomations = cache(async (): Promise<AutomationView[]> => {
  await requireRole([]);
  let rows: AutomationRow[];
  let logs: Pick<AutomationLog, "automation_id" | "status" | "created_at">[];
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();

  if (isDemoMode) {
    const ds = await getDemoDataset();
    rows = ds.automations;
    logs = ds.automationLogs.filter((l) => l.created_at >= since);
  } else {
    const sb = await createClient();
    const [a, l] = await Promise.all([
      sb.from("automations").select("*").order("created_at"),
      sb.from("automation_logs").select("automation_id, status, created_at").gte("created_at", since).limit(5000),
    ]);
    rows = (a.data ?? []) as AutomationRow[];
    logs = (l.data ?? []) as typeof logs;
  }

  return rows.map((r) => {
    const env = webhookEnvName(r.key as AutomationKey);
    const mine = logs.filter((l) => l.automation_id === r.id);
    return {
      ...r,
      configured: !!r.webhook_url || !!process.env[env],
      env_name: env,
      runs_7d: mine.length,
      errors_7d: mine.filter((l) => l.status === "error").length,
    };
  });
});

export async function listAutomationLogs(automationId: string, limit = 50): Promise<AutomationLog[]> {
  await requireRole([]);
  if (isDemoMode) {
    const ds = await getDemoDataset();
    return ds.automationLogs
      .filter((l) => l.automation_id === automationId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit);
  }
  const sb = await createClient();
  const { data } = await sb
    .from("automation_logs")
    .select("*")
    .eq("automation_id", automationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as AutomationLog[];
}

export async function patchAutomation(
  id: string,
  patch: Partial<Pick<AutomationRow, "is_active" | "webhook_url" | "config">>,
) {
  await requireRole([]);
  if (isDemoMode) {
    await mutateDemo((ds) => {
      const a = ds.automations.find((x) => x.id === id);
      if (a) Object.assign(a, patch);
    });
    return;
  }
  const sb = await createClient();
  const { error } = await sb.from("automations").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
}
