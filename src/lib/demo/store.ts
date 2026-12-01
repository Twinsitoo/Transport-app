import "server-only";
import { connection } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { buildDemoDataset, type DemoDataset } from "./dataset";

/** Mode démo : actif tant que Supabase n'est pas configuré. */
export const isDemoMode = !isSupabaseConfigured;

let cached: { day: string; data: DemoDataset } | null = null;

/**
 * Données de démo, régénérées une fois par jour (dates relatives à aujourd'hui).
 * connection() : lecture de l'heure courante au moment de la requête.
 */
export async function getDemoDataset(): Promise<DemoDataset> {
  await connection();
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  if (!cached || cached.day !== day) {
    cached = { day, data: buildDemoDataset(now) };
  }
  return cached.data;
}
