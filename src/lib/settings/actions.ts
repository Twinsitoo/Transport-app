"use server";

import { refresh } from "next/cache";
import { ROLES, type Role } from "@/lib/auth/roles";
import { requireRole, requireUser } from "@/lib/auth/session";
import { patchAutomation } from "@/lib/data/automations";
import {
  deleteUserRecord,
  inviteUserRecord,
  linkDriverRecord,
  renameUserRecord,
  setUserActiveRecord,
  setUserRoleRecord,
  updateCompanyRecord,
  updateMyProfileRecord,
  updatePricingRule,
  type CompanyPatch,
} from "@/lib/data/settings";
import type { TransportType } from "@/lib/data/types";
import { isDemoMode } from "@/lib/demo/store";
import type { PricingRule } from "@/lib/pricing";

export type ActionResult = { ok: true } | { ok: false; error: string };

const fail = (e: unknown): ActionResult => ({ ok: false, error: e instanceof Error ? e.message : "Action impossible." });
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------------------------------------------------------------------------
// Entreprise
// ---------------------------------------------------------------------------

/** Clé de contrôle IBAN (ISO 13616, modulo 97). */
function validIban(iban: string) {
  const s = iban.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
  const moved = s.slice(4) + s.slice(0, 4);
  const digits = moved.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const ch of digits) rem = (rem * 10 + Number(ch)) % 97;
  return rem === 1;
}

/** Clé de Luhn du SIRET (14 chiffres). */
function validSiret(siret: string) {
  const d = siret.replace(/\s/g, "");
  if (!/^\d{14}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    let n = Number(d[13 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

export async function saveCompany(patch: CompanyPatch): Promise<ActionResult> {
  await requireRole([]);
  if (patch.name !== undefined && !patch.name?.trim()) return { ok: false, error: "La raison sociale est obligatoire." };
  if (patch.siret && !validSiret(patch.siret)) return { ok: false, error: "SIRET invalide (14 chiffres, clé de contrôle incorrecte)." };
  if (patch.iban && !validIban(patch.iban)) return { ok: false, error: "IBAN invalide (clé de contrôle incorrecte)." };
  if (patch.email && !EMAIL_RE.test(patch.email)) return { ok: false, error: "Email invalide." };
  for (const [k, label, min, max] of [
    ["payment_terms_days", "Délai de paiement", 0, 60],
    ["late_penalty_rate", "Taux de pénalités", 0, 50],
    ["dormant_stock_days", "Seuil de stock dormant", 7, 365],
    ["default_vat_rate", "Taux de TVA", 0, 30],
  ] as const) {
    const v = patch[k];
    if (v !== undefined && v !== null && (Number.isNaN(v) || v < min || v > max)) return { ok: false, error: `${label} : entre ${min} et ${max}.` };
  }
  // Délai légal maximal entre professionnels : 60 jours (art. L441-10 du Code de commerce)
  if (patch.invoice_prefix !== undefined && !/^[A-Z0-9]{1,6}$/i.test(patch.invoice_prefix ?? "")) return { ok: false, error: "Préfixe de facture : 1 à 6 lettres ou chiffres." };
  if (patch.quote_prefix !== undefined && !/^[A-Z0-9]{1,6}$/i.test(patch.quote_prefix ?? "")) return { ok: false, error: "Préfixe de devis : 1 à 6 lettres ou chiffres." };
  try {
    await updateCompanyRecord(patch);
  } catch (e) {
    return fail(e);
  }
  refresh();
  return { ok: true };
}

/** Logo : URL de données (démo, ≤ 300 Ko) ou chemin dans le bucket company-assets. */
export async function saveCompanyLogo(logoPath: string | null): Promise<ActionResult> {
  const user = await requireRole([]);
  if (logoPath) {
    if (isDemoMode ? !logoPath.startsWith("data:image/") : !logoPath.startsWith(`${user.companyId}/`)) return { ok: false, error: "Fichier invalide." };
    if (isDemoMode && logoPath.length > 400_000) return { ok: false, error: "Logo trop lourd pour le mode démo." };
  }
  await updateCompanyRecord({ logo_path: logoPath });
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Tarifs
// ---------------------------------------------------------------------------

export async function savePricingRule(type: TransportType, rule: Omit<PricingRule, "transport_type">): Promise<ActionResult> {
  await requireRole([]);
  const checks: [number, string, number, number][] = [
    [rule.base_price, "Forfait", 0, 10_000],
    [rule.price_per_km, "Prix au km", 0, 50],
    [rule.min_price, "Prix plancher", 0, 10_000],
    [rule.extra_vehicle_discount_pct, "Remise véhicule suppl.", 0, 90],
    [rule.urgency_multiplier, "Coefficient d'urgence", 1, 3],
    [rule.non_rolling_surcharge, "Supplément non roulant", 0, 5_000],
  ];
  for (const [v, label, min, max] of checks) {
    if (!Number.isFinite(v) || v < min || v > max) return { ok: false, error: `${label} : entre ${min} et ${max}.` };
  }
  if (!rule.label.trim()) return { ok: false, error: "Libellé obligatoire." };
  try {
    await updatePricingRule(type, { ...rule, label: rule.label.trim() });
  } catch (e) {
    return fail(e);
  }
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Webhooks (édition groupée)
// ---------------------------------------------------------------------------

export async function saveWebhookUrls(entries: { id: string; url: string }[]): Promise<ActionResult> {
  await requireRole([]);
  for (const e of entries) {
    if (e.url.trim() && !/^https:\/\/\S+$/i.test(e.url.trim())) return { ok: false, error: `URL invalide : ${e.url}` };
  }
  try {
    await Promise.all(entries.map((e) => patchAutomation(e.id, { webhook_url: e.url.trim() || null })));
  } catch (e) {
    return fail(e);
  }
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Utilisateurs
// ---------------------------------------------------------------------------

export async function inviteUser(input: {
  email: string;
  fullName: string;
  role: Role;
  driverId: string | null;
  password?: string;
}): Promise<ActionResult> {
  await requireRole([]);
  if (!EMAIL_RE.test(input.email.trim())) return { ok: false, error: "Email invalide." };
  if (input.fullName.trim().length < 2) return { ok: false, error: "Indiquez le nom." };
  if (!ROLES.includes(input.role)) return { ok: false, error: "Rôle inconnu." };
  const password = input.password?.trim() ? input.password : null;
  if (password && password.length < 10) return { ok: false, error: "Mot de passe provisoire : 10 caractères minimum." };
  try {
    await inviteUserRecord({
      password,
      email: input.email.trim().toLowerCase(),
      fullName: input.fullName.trim(),
      role: input.role,
      driverId: input.role === "chauffeur" ? input.driverId : null,
    });
  } catch (e) {
    return fail(e);
  }
  refresh();
  return { ok: true };
}

export async function changeUserRole(userId: string, role: Role): Promise<ActionResult> {
  await requireRole([]);
  if (!ROLES.includes(role)) return { ok: false, error: "Rôle inconnu." };
  try {
    await setUserRoleRecord(userId, role);
  } catch (e) {
    return fail(e);
  }
  refresh();
  return { ok: true };
}

export async function changeUserActive(userId: string, active: boolean): Promise<ActionResult> {
  try {
    await setUserActiveRecord(userId, active);
  } catch (e) {
    return fail(e);
  }
  refresh();
  return { ok: true };
}

export async function renameUser(userId: string, fullName: string): Promise<ActionResult> {
  const name = fullName.trim().replace(/s+/g, " ").slice(0, 120);
  if (name.length < 2) return { ok: false, error: "Indiquez le nom." };
  try {
    await renameUserRecord(userId, name);
  } catch (e) {
    return fail(e);
  }
  refresh();
  return { ok: true };
}

export async function deleteUser(userId: string): Promise<ActionResult> {
  try {
    await deleteUserRecord(userId);
  } catch (e) {
    return fail(e);
  }
  refresh();
  return { ok: true };
}

export async function linkDriver(userId: string, driverId: string | null): Promise<ActionResult> {
  try {
    await linkDriverRecord(userId, driverId);
  } catch (e) {
    return fail(e);
  }
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Mon compte
// ---------------------------------------------------------------------------

export async function saveMyProfile(input: { fullName: string; phone: string }): Promise<ActionResult> {
  await requireUser();
  if (input.fullName.trim().length < 2) return { ok: false, error: "Indiquez votre nom." };
  try {
    await updateMyProfileRecord({ full_name: input.fullName.trim(), phone: input.phone.trim() || null });
  } catch (e) {
    return fail(e);
  }
  refresh();
  return { ok: true };
}
