import type { NextRequest } from "next/server";
import { runDailyJobs } from "@/lib/automations/jobs";
import { isDemoMode } from "@/lib/demo/store";

/**
 * Tâche quotidienne (Vercel Cron, voir vercel.json).
 * Vercel envoie « Authorization: Bearer <CRON_SECRET> » si la variable CRON_SECRET est définie.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (secret ? auth !== `Bearer ${secret}` : !isDemoMode) {
    return Response.json({ error: "Non autorisé" }, { status: 401 });
  }
  const started = Date.now();
  const results = await runDailyJobs();
  return Response.json({
    ok: true,
    demo: isDemoMode,
    duration_ms: Date.now() - started,
    triggered: results.reduce((s, r) => s + r.triggered, 0),
    results,
  });
}
