"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { createClient } from "@/lib/supabase/client";

async function openLink(setError: (m: string) => void) {
  await Promise.resolve();
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const query = new URLSearchParams(window.location.search);
  const rawNext = query.get("next") ?? "/";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  if (hash.get("error") || query.get("error")) {
    setError("Ce lien a expiré ou a déjà été utilisé. Demandez une nouvelle invitation, ou utilisez « Mot de passe oublié ».");
    return;
  }
  const access_token = hash.get("access_token");
  const refresh_token = hash.get("refresh_token");
  if (!access_token || !refresh_token) {
    setError("Lien incomplet. Rouvrez le lien reçu par email, ou demandez-en un nouveau.");
    return;
  }
  const type = hash.get("type");
  const { error: e } = await createClient().auth.setSession({ access_token, refresh_token });
  if (e) {
    setError("Ce lien a expiré ou a déjà été utilisé. Demandez une nouvelle invitation, ou utilisez « Mot de passe oublié ».");
    return;
  }
  window.location.replace(type === "invite" || type === "recovery" ? "/mot-de-passe" : next);
}

/**
 * Lien reçu par email avec le modèle Supabase par défaut ({{ .ConfirmationURL }}) :
 * la session arrive dans le fragment « #access_token=… », invisible du serveur.
 * On l'enregistre ici, puis invitation / réinitialisation → choix du mot de passe.
 */
export default function AuthCallbackPage() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void openLink(setError);
  }, []);

  return (
    <AuthCard title={error ? "Lien invalide" : "Connexion…"} description={error ?? "Ouverture de votre compte."}>
      {error ? (
        <a href="/login" className="text-sm font-medium text-primary hover:underline">
          Retour à la connexion
        </a>
      ) : (
        <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
      )}
    </AuthCard>
  );
}
