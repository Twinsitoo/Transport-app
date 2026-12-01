import { GlassCard } from "@/components/glass";
import { Brand } from "@/components/layout/brand";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export { Field, FormMessage, inputClass } from "@/components/forms/field";

/** Gabarit des écrans d'authentification (connexion, mot de passe). */
export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <Brand />
        </div>
        <GlassCard className="p-6 sm:p-8">
          <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
          <div className="mt-6">{children}</div>
        </GlassCard>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Transport de véhicules &amp; véhicules d&apos;occasion
        </p>
      </div>
    </div>
  );
}
