import "server-only";
import { cache } from "react";
import type { Role } from "@/lib/auth/roles";
import { requireRole, requireUser } from "@/lib/auth/session";
import { demoId, getDemoDataset, isDemoMode, mutateDemo } from "@/lib/demo/store";
import type { PricingRule } from "@/lib/pricing";
import { createAdminClient } from "@/lib/supabase/admin";
import { SUPABASE_URL } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { Company, Profile, TransportType } from "./types";

/** URL affichable du logo (URL de données en démo, sinon bucket public company-assets). */
export function companyLogoUrl(logoPath: string | null | undefined): string | null {
  if (!logoPath) return null;
  if (logoPath.startsWith("data:") || logoPath.startsWith("http")) return logoPath;
  return `${SUPABASE_URL}/storage/v1/object/public/company-assets/${logoPath}`;
}

// ---------------------------------------------------------------------------
// Entreprise
// ---------------------------------------------------------------------------

export type CompanyPatch = Partial<Omit<Company, "id">>;

export async function updateCompanyRecord(patch: CompanyPatch) {
  const user = await requireRole([]);
  if (isDemoMode) {
    await mutateDemo((ds) => Object.assign(ds.company, patch));
    return;
  }
  const sb = await createClient();
  const { error } = await sb.from("companies").update(patch).eq("id", user.companyId);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Grille tarifaire
// ---------------------------------------------------------------------------

export const getPricingRules = cache(async (): Promise<PricingRule[]> => {
  await requireRole([]);
  if (isDemoMode) return (await getDemoDataset()).pricingRules;
  const sb = await createClient();
  const { data } = await sb.from("pricing_rules").select("*").order("transport_type");
  return (data ?? []).map((r) => ({
    ...r,
    base_price: Number(r.base_price),
    price_per_km: Number(r.price_per_km),
    min_price: Number(r.min_price),
    extra_vehicle_discount_pct: Number(r.extra_vehicle_discount_pct),
    urgency_multiplier: Number(r.urgency_multiplier),
    non_rolling_surcharge: Number(r.non_rolling_surcharge),
  })) as PricingRule[];
});

export async function updatePricingRule(type: TransportType, patch: Partial<Omit<PricingRule, "transport_type">>) {
  const user = await requireRole([]);
  if (isDemoMode) {
    await mutateDemo((ds) => Object.assign(ds.pricingRules.find((r) => r.transport_type === type) ?? {}, patch));
    return;
  }
  const sb = await createClient();
  const { error } = await sb.from("pricing_rules").update(patch).eq("company_id", user.companyId).eq("transport_type", type);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Utilisateurs
// ---------------------------------------------------------------------------

export type UserRow = Profile & { driver_id: string | null; driver_name: string | null; is_self: boolean };
export type DriverOption = { id: string; full_name: string; profile_id: string | null };

export const listUsers = cache(async (): Promise<{ users: UserRow[]; drivers: DriverOption[] }> => {
  const me = await requireRole([]);
  let profiles: Profile[];
  let drivers: DriverOption[];
  if (isDemoMode) {
    const ds = await getDemoDataset();
    profiles = ds.profiles;
    drivers = ds.drivers.map(({ id, full_name, profile_id }) => ({ id, full_name, profile_id }));
  } else {
    const sb = await createClient();
    const [p, d] = await Promise.all([
      sb.from("profiles").select("id, company_id, role, full_name, email, phone, is_active").order("full_name"),
      sb.from("drivers").select("id, full_name, profile_id").order("last_name"),
    ]);
    profiles = (p.data ?? []) as Profile[];
    drivers = d.data ?? [];
  }
  return {
    users: profiles.map((p) => {
      const drv = drivers.find((d) => d.profile_id === p.id);
      return { ...p, driver_id: drv?.id ?? null, driver_name: drv?.full_name ?? null, is_self: p.id === me.id };
    }),
    drivers,
  };
});

/**
 * Invite un utilisateur : email d'invitation Supabase (lien → /auth/confirm → choix du mot de passe),
 * puis rôle, entreprise et fiche chauffeur éventuelle.
 */
const DRIVER_COLORS = ["#f5a524", "#7f8a99", "#e04810", "#c2410c", "#a8a29e", "#d97706"];

export async function inviteUserRecord(input: { email: string; fullName: string; role: Role; driverId: string | null; password?: string | null }) {
  const me = await requireRole([]);
  if (isDemoMode) {
    await mutateDemo((ds) => {
      if (ds.profiles.some((p) => p.email.toLowerCase() === input.email.toLowerCase())) throw new Error("Un utilisateur existe déjà avec cet email.");
      const id = demoId();
      ds.profiles.push({ id, company_id: ds.company.id, role: input.role, full_name: input.fullName, email: input.email, phone: null, is_active: true });
      if (input.driverId) Object.assign(ds.drivers.find((d) => d.id === input.driverId) ?? {}, { profile_id: id });
      else if (input.role === "chauffeur") {
        // Pas de fiche existante : on crée la fiche conducteur du journal des trajets.
        const [first, ...rest] = input.fullName.split(" ");
        ds.drivers.push({
          id: demoId(),
          company_id: ds.company.id,
          profile_id: id,
          first_name: first,
          last_name: rest.join(" "),
          full_name: input.fullName,
          phone: null,
          email: input.email,
          license_expiry: null,
          fimo_fco_expiry: null,
          medical_expiry: null,
          driver_card_expiry: null,
          status: "actif",
          color: DRIVER_COLORS[ds.drivers.length % DRIVER_COLORS.length],
        });
      }
    });
    return;
  }
  const admin = createAdminClient();
  // Avec mot de passe provisoire : compte créé directement, sans email (évite la limite d'envoi de Supabase).
  const { data, error } = input.password
    ? await admin.auth.admin.createUser({
        email: input.email,
        password: input.password,
        email_confirm: true,
        user_metadata: { full_name: input.fullName },
      })
    : await admin.auth.admin.inviteUserByEmail(input.email, {
        data: { full_name: input.fullName },
        redirectTo: `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/auth/confirm?next=/mot-de-passe`,
      });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) throw new Error("Un utilisateur existe déjà avec cet email.");
    if (/rate limit/i.test(error.message))
      throw new Error("Trop d'emails envoyés récemment. Renseignez un mot de passe provisoire pour créer le compte sans email.");
    throw new Error(error.message);
  }
  if (!data.user) throw new Error("Création du compte impossible.");
  const id = data.user.id;
  // Le trigger handle_new_user a créé le profil : on fixe l'entreprise et le rôle
  await admin.auth.admin.updateUserById(id, { app_metadata: { role: input.role, company_id: me.companyId } });
  await admin.from("profiles").update({ role: input.role, company_id: me.companyId, full_name: input.fullName }).eq("id", id);
  // La base crée une fiche conducteur pour tout nouveau compte « chauffeur » (migration 0014).
  const { data: auto } = await admin.from("drivers").select("id").eq("profile_id", id).maybeSingle();
  // Autre rôle, ou fiche existante choisie : la fiche créée automatiquement (vide) est retirée.
  if (auto && (input.role !== "chauffeur" || input.driverId)) await admin.from("drivers").delete().eq("id", auto.id);
  if (input.role !== "chauffeur") return;
  const [first, ...rest] = input.fullName.split(" ");
  if (input.driverId) {
    await admin.from("drivers").update({ profile_id: id }).eq("id", input.driverId).eq("company_id", me.companyId);
  } else if (auto) {
    await admin
      .from("drivers")
      .update({ company_id: me.companyId, first_name: first, last_name: rest.join(" "), email: input.email })
      .eq("id", auto.id);
  } else {
    const { count } = await admin.from("drivers").select("id", { count: "exact", head: true }).eq("company_id", me.companyId);
    await admin.from("drivers").insert({
      company_id: me.companyId,
      profile_id: id,
      first_name: first,
      last_name: rest.join(" "),
      email: input.email,
      color: DRIVER_COLORS[(count ?? 0) % DRIVER_COLORS.length],
    });
  }
}

async function assertNotLastAdmin(userId: string, nextRole: Role | null, nextActive: boolean | null) {
  const { users } = await listUsers();
  const target = users.find((u) => u.id === userId);
  if (!target) throw new Error("Utilisateur introuvable.");
  const losesAdmin = target.role === "admin" && ((nextRole && nextRole !== "admin") || nextActive === false);
  if (losesAdmin && users.filter((u) => u.role === "admin" && u.is_active).length <= 1) {
    throw new Error("Il doit rester au moins un administrateur actif.");
  }
  return target;
}

export async function setUserRoleRecord(userId: string, role: Role) {
  const me = await requireRole([]);
  await assertNotLastAdmin(userId, role, null);
  if (isDemoMode) {
    await mutateDemo((ds) => Object.assign(ds.profiles.find((p) => p.id === userId) ?? {}, { role }));
    return;
  }
  const admin = createAdminClient();
  // Le rôle n'est pas modifiable par l'utilisateur lui-même (droits de colonne) : client service_role
  const { error } = await admin.from("profiles").update({ role }).eq("id", userId).eq("company_id", me.companyId);
  if (error) throw new Error(error.message);
  await admin.auth.admin.updateUserById(userId, { app_metadata: { role, company_id: me.companyId } });
}

export async function setUserActiveRecord(userId: string, active: boolean) {
  const me = await requireRole([]);
  if (userId === me.id && !active) throw new Error("Vous ne pouvez pas désactiver votre propre compte.");
  await assertNotLastAdmin(userId, null, active);
  if (isDemoMode) {
    await mutateDemo((ds) => Object.assign(ds.profiles.find((p) => p.id === userId) ?? {}, { is_active: active }));
    return;
  }
  const admin = createAdminClient();
  const { error } = await admin.from("profiles").update({ is_active: active }).eq("id", userId).eq("company_id", me.companyId);
  if (error) throw new Error(error.message);
  // Compte désactivé : connexion bloquée (en plus de la RLS qui ignore les profils inactifs)
  await admin.auth.admin.updateUserById(userId, { ban_duration: active ? "none" : "876000h" });
}

/** Renomme un utilisateur (profil, compte et fiche conducteur liée). */
export async function renameUserRecord(userId: string, fullName: string) {
  const me = await requireRole([]);
  const [first, ...rest] = fullName.split(" ");
  if (isDemoMode) {
    await mutateDemo((ds) => {
      const p = ds.profiles.find((x) => x.id === userId);
      if (!p) throw new Error("Utilisateur introuvable.");
      p.full_name = fullName;
      const d = ds.drivers.find((x) => x.profile_id === userId);
      if (d) Object.assign(d, { first_name: first, last_name: rest.join(" "), full_name: fullName });
    });
    return;
  }
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .update({ full_name: fullName })
    .eq("id", userId)
    .eq("company_id", me.companyId)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Utilisateur introuvable.");
  await admin.auth.admin.updateUserById(userId, { user_metadata: { full_name: fullName } });
  await admin.from("drivers").update({ first_name: first, last_name: rest.join(" ") }).eq("profile_id", userId).eq("company_id", me.companyId);
}

/**
 * Supprime définitivement un compte. Sa fiche conducteur est retirée si elle n'a
 * aucun trajet ; sinon elle est gardée (sans compte) pour conserver l'historique.
 */
export async function deleteUserRecord(userId: string) {
  const me = await requireRole([]);
  if (userId === me.id) throw new Error("Vous ne pouvez pas supprimer votre propre compte.");
  await assertNotLastAdmin(userId, null, false);
  if (isDemoMode) {
    await mutateDemo((ds) => {
      ds.profiles = ds.profiles.filter((p) => p.id !== userId);
      const d = ds.drivers.find((x) => x.profile_id === userId);
      if (!d) return;
      if (ds.trips.some((t) => t.driver_id === d.id)) d.profile_id = null;
      else ds.drivers = ds.drivers.filter((x) => x.id !== d.id);
    });
    return;
  }
  const admin = createAdminClient();
  const { data: driver } = await admin.from("drivers").select("id").eq("profile_id", userId).eq("company_id", me.companyId).maybeSingle();
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw new Error(error.message);
  // Fiche avec trajets : la base refuse sa suppression (on delete restrict), elle reste.
  if (driver) await admin.from("drivers").delete().eq("id", driver.id);
}

export async function linkDriverRecord(userId: string, driverId: string | null) {
  const me = await requireRole([]);
  if (isDemoMode) {
    await mutateDemo((ds) => {
      for (const d of ds.drivers) if (d.profile_id === userId) d.profile_id = null;
      if (driverId) Object.assign(ds.drivers.find((d) => d.id === driverId) ?? {}, { profile_id: userId });
    });
    return;
  }
  const admin = createAdminClient();
  await admin.from("drivers").update({ profile_id: null }).eq("profile_id", userId).eq("company_id", me.companyId);
  if (driverId) {
    const { error } = await admin.from("drivers").update({ profile_id: userId }).eq("id", driverId).eq("company_id", me.companyId);
    if (error) throw new Error(error.message);
  }
}

// ---------------------------------------------------------------------------
// Mon compte (tous les rôles)
// ---------------------------------------------------------------------------

export async function getMyProfile(): Promise<Profile> {
  const me = await requireUser();
  if (isDemoMode) return (await getDemoDataset()).profiles.find((p) => p.id === me.id)!;
  const sb = await createClient();
  const { data } = await sb.from("profiles").select("id, company_id, role, full_name, email, phone, is_active").eq("id", me.id).single();
  return data as Profile;
}

export async function updateMyProfileRecord(patch: { full_name: string; phone: string | null }) {
  const me = await requireUser();
  if (isDemoMode) {
    await mutateDemo((ds) => Object.assign(ds.profiles.find((p) => p.id === me.id) ?? {}, patch));
    return;
  }
  const sb = await createClient();
  const { error } = await sb.from("profiles").update(patch).eq("id", me.id);
  if (error) throw new Error(error.message);
}
