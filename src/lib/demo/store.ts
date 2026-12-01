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

/**
 * Modification des données de démo : conservée en mémoire du serveur
 * (jusqu'au redémarrage ou au changement de jour), partagée par tous les visiteurs.
 */
export async function mutateDemo<T>(fn: (ds: DemoDataset) => T): Promise<T> {
  const ds = await getDemoDataset();
  return fn(ds);
}

let seq = 0;
/** Identifiant unique pour une ligne créée en mode démo. */
export function demoId(): string {
  seq += 1;
  const hex = (Date.now() * 1000 + seq).toString(16).slice(-12).padStart(12, "0");
  return `00000000-0000-4000-9000-${hex}`;
}
