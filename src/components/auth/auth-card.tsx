import { GlassCard } from "@/components/glass";
import { Brand } from "@/components/layout/brand";
import { ThemeToggle } from "@/components/layout/theme-toggle";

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

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted-foreground">
        {label}
        {hint}
      </span>
      {children}
    </label>
  );
}

export const inputClass =
  "h-10 w-full rounded-xl border border-border bg-foreground/[0.04] px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-ring/60 focus:ring-2 focus:ring-ring/30";

export function FormMessage({ type, children }: { type: "error" | "success"; children: React.ReactNode }) {
  return (
    <p
      role={type === "error" ? "alert" : "status"}
      className={
        type === "error"
          ? "rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger ring-1 ring-danger/25"
          : "rounded-xl bg-success/10 px-3 py-2 text-sm text-success ring-1 ring-success/25"
      }
    >
      {children}
    </p>
  );
}
