import "server-only";
import { connection } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { buildDemoDataset, type DemoDataset } from "./dataset";

/** Mode démo : actif tant que Supabase n'est pas configuré. */
export const isDemoMode = !isSupabaseConfigured;

/**
 * Cache porté par l'objet global du processus : partagé par toutes les routes
 * (en développement, chaque route peut charger sa propre copie des modules)
 * et conservé lors des rechargements à chaud. Incrémenter DEMO_VERSION
 * pour forcer la régénération après une modification de dataset.ts.
 */
const DEMO_VERSION = 10;
type DemoCache = { day: string; version: number; data: DemoDataset };
const store = globalThis as typeof globalThis & { __autoflowDemo?: DemoCache; __autoflowDemoSeq?: number };

/**
 * Données de démo, régénérées une fois par jour (dates relatives à aujourd'hui).
 * connection() : lecture de l'heure courante au moment de la requête.
 */
export async function getDemoDataset(): Promise<DemoDataset> {
  await connection();
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const cached = store.__autoflowDemo;
  if (!cached || cached.day !== day || cached.version !== DEMO_VERSION) {
    store.__autoflowDemo = { day, version: DEMO_VERSION, data: buildDemoDataset(now) };
  }
  return store.__autoflowDemo!.data;
}

/**
 * Modification des données de démo : conservée en mémoire du serveur
 * (jusqu'au redémarrage ou au changement de jour), partagée par tous les visiteurs.
 */
export async function mutateDemo<T>(fn: (ds: DemoDataset) => T): Promise<T> {
  const ds = await getDemoDataset();
  return fn(ds);
}

/** Identifiant unique pour une ligne créée en mode démo. */
export function demoId(): string {
  const seq = (store.__autoflowDemoSeq = (store.__autoflowDemoSeq ?? 0) + 1);
  const hex = (Date.now() * 1000 + seq).toString(16).slice(-12).padStart(12, "0");
  return `00000000-0000-4000-9000-${hex}`;
}
