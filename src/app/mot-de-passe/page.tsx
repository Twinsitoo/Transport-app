import { AuthCard } from "@/components/auth/auth-card";
import { PasswordForm } from "@/components/auth/password-form";

export const metadata = { title: "Choisir un mot de passe" };

/** Atteinte via le lien d'invitation ou de réinitialisation (session déjà ouverte). */
export default function PasswordPage() {
  return (
    <AuthCard title="Choisir un mot de passe" description="10 caractères minimum.">
      <PasswordForm />
    </AuthCard>
  );
}
