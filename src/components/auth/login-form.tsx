"use client";

import { Loader2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { requestPasswordReset, signIn } from "@/lib/auth/actions";
import { Field, FormMessage, inputClass } from "./auth-card";

const QUERY_ERRORS: Record<string, string> = {
  inactive: "Votre compte est désactivé. Contactez votre administrateur.",
  link: "Ce lien est invalide ou a expiré. Demandez-en un nouveau.",
};

export function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const queryError = QUERY_ERRORS[params.get("error") ?? ""];
  const [mode, setMode] = useState<"login" | "reset">("login");

  const [loginState, loginAction, loginPending] = useActionState(signIn, undefined);
  const [resetState, resetAction, resetPending] = useActionState(requestPasswordReset, undefined);

  if (mode === "reset") {
    return (
      <form action={resetAction} className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Saisissez votre email : vous recevrez un lien pour choisir un nouveau mot de passe.
        </p>
        <Field label="Email">
          <input name="email" type="email" autoComplete="email" required className={inputClass} />
        </Field>
        {resetState?.error && <FormMessage type="error">{resetState.error}</FormMessage>}
        {resetState?.success && <FormMessage type="success">{resetState.success}</FormMessage>}
        <Button type="submit" disabled={resetPending} className="h-10 w-full rounded-xl">
          {resetPending && <Loader2 className="animate-spin" />}
          Envoyer le lien
        </Button>
        <button
          type="button"
          onClick={() => setMode("login")}
          className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
        >
          ← Retour à la connexion
        </button>
      </form>
    );
  }

  return (
    <form action={loginAction} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field label="Email">
        <input name="email" type="email" autoComplete="email" required autoFocus className={inputClass} />
      </Field>
      <Field
        label="Mot de passe"
        hint={
          <button
            type="button"
            onClick={() => setMode("reset")}
            className="text-xs font-normal text-primary hover:underline"
          >
            Mot de passe oublié ?
          </button>
        }
      >
        <input name="password" type="password" autoComplete="current-password" required className={inputClass} />
      </Field>
      {(loginState?.error || queryError) && <FormMessage type="error">{loginState?.error ?? queryError}</FormMessage>}
      <Button type="submit" disabled={loginPending} className="h-10 w-full rounded-xl">
        {loginPending && <Loader2 className="animate-spin" />}
        Se connecter
      </Button>
    </form>
  );
}
