import "server-only";
import { cache } from "react";
import { requireUser } from "@/lib/auth/session";
import { getDemoDataset, isDemoMode } from "@/lib/demo/store";
import { alerts as demoAlerts, vehicleMargins as demoMargins } from "@/lib/demo/views";
import { createClient } from "@/lib/supabase/server";
import { computeDashboard, type DashboardData, type DashboardSource } from "./dashboard-compute";

async function loadFromDemo(): Promise<DashboardSource> {
  const ds = await getDemoDataset();
  const now = new Date();
  return {
    missions: ds.missions,
    vehicleMargins: demoMargins(ds, now),
    invoices: ds.invoices,
    clients: ds.clients,
    drivers: ds.drivers,
    activity: ds.activity,
    alerts: demoAlerts(ds, now),
  };
}

async function loadFromSupabase(): Promise<DashboardSource> {
  const supabase = await createClient();
  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - 13, 1);
  const sinceIso = since.toISOString().slice(0, 10);

  // La RLS limite automatiquement chaque requête à l'entreprise et au rôle.
  const [missions, margins, invoices, unpaid, clients, drivers, activity, alerts] = await Promise.all([
    supabase.from("missions").select("*").gte("created_at", sinceIso),
    supabase.from("v_vehicle_margins").select("*"),
    supabase.from("invoices").select("*").gte("issue_date", sinceIso),
    supabase.from("invoices").select("*").lt("issue_date", sinceIso).in("status", ["envoyee", "en_retard"]),
    supabase.from("clients").select("id, display_name"),
    supabase.from("drivers").select("id, full_name"),
    supabase.from("activity_feed").select("*").order("created_at", { ascending: false }).limit(12),
    supabase.from("v_alerts").select("*"),
  ]);

  const num = <T extends Record<string, unknown>>(rows: T[] | null, keys: (keyof T)[]) =>
    (rows ?? []).map((r) => {
      const out = { ...r };
      for (const k of keys) if (out[k] !== null && out[k] !== undefined) (out as Record<keyof T, unknown>)[k] = Number(out[k]);
      return out;
    });

  return {
    // Les colonnes numeric arrivent en texte depuis PostgREST : conversion explicite.
    missions: num(missions.data, ["price_ht", "distance_km"]) as DashboardSource["missions"],
    vehicleMargins: num(margins.data, [
      "purchase_price", "total_costs", "cost_price", "sale_price", "margin", "margin_pct",
    ]) as DashboardSource["vehicleMargins"],
    invoices: num([...(invoices.data ?? []), ...(unpaid.data ?? [])], [
      "total_ht", "total_vat", "total_ttc", "amount_paid",
    ]) as DashboardSource["invoices"],
    clients: clients.data ?? [],
    drivers: drivers.data ?? [],
    activity: num(activity.data, ["amount"]) as DashboardSource["activity"],
    alerts: (alerts.data ?? []) as DashboardSource["alerts"],
  };
}

/** Données du tableau de bord (une seule lecture par requête). */
export const getDashboardData = cache(async (): Promise<DashboardData> => {
  await requireUser();
  const source = isDemoMode ? await loadFromDemo() : await loadFromSupabase();
  return computeDashboard(source, new Date());
});
