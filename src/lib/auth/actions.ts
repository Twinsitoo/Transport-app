"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { DEMO_ROLE_COOKIE } from "@/lib/demo/constants";
import { isDemoMode } from "@/lib/demo/store";
import { createClient } from "@/lib/supabase/server";

export type AuthFormState = { error?: string; success?: string } | undefined;

function safeNext(next: FormDataEntryValue | null): string {
  const value = typeof next === "string" ? next : "";
  // Uniquement des chemins internes (évite les redirections ouvertes).
  return value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

export async function signIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Renseignez votre email et votre mot de passe." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.error("Connexion refusée", { code: error.code, status: error.status, message: error.message });
    return {
      error:
        error.code === "invalid_credentials"
          ? "Email ou mot de passe incorrect."
          : error.code === "email_not_confirmed"
            ? "Adresse email non confirmée."
            : "Connexion impossible pour le moment. Réessayez.",
    };
  }
  redirect(safeNext(formData.get("next")));
}

export async function requestPasswordReset(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "Renseignez votre email." };

  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_APP_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/confirm?next=/mot-de-passe`,
  });
  // Même message que le compte existe ou non (pas de divulgation).
  return { success: "Si un compte existe pour cette adresse, un email de réinitialisation vient d'être envoyé." };
}

export async function updatePassword(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 10) return { error: "Le mot de passe doit contenir au moins 10 caractères." };
  if (password !== confirm) return { error: "Les deux mots de passe ne correspondent pas." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: "Impossible de modifier le mot de passe. Le lien a peut-être expiré." };
  redirect("/");
}

export async function signOut() {
  if (isDemoMode) {
    (await cookies()).delete(DEMO_ROLE_COOKIE);
    redirect("/dashboard");
  }
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
