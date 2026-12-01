"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { updatePassword } from "@/lib/auth/actions";
import { Field, FormMessage, inputClass } from "./auth-card";

export function PasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, undefined);
  return (
    <form action={action} className="space-y-4">
      <Field label="Nouveau mot de passe">
        <input name="password" type="password" autoComplete="new-password" minLength={10} required className={inputClass} />
      </Field>
      <Field label="Confirmation">
        <input name="confirm" type="password" autoComplete="new-password" minLength={10} required className={inputClass} />
      </Field>
      {state?.error && <FormMessage type="error">{state.error}</FormMessage>}
      <Button type="submit" disabled={pending} className="h-10 w-full rounded-xl">
        {pending && <Loader2 className="animate-spin" />}
        Enregistrer
      </Button>
    </form>
  );
}
