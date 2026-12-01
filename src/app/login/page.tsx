import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { Shimmer } from "@/components/glass";

export const metadata = { title: "Connexion" };

export default function LoginPage() {
  return (
    <AuthCard title="Connexion" description="Accédez à votre espace de gestion.">
      <Suspense
        fallback={
          <div className="space-y-4">
            <Shimmer className="h-10 w-full" />
            <Shimmer className="h-10 w-full" />
            <Shimmer className="h-10 w-full" />
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
