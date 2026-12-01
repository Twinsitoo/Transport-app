import { Database } from "lucide-react";
import { GlassCard } from "@/components/glass";

/** Affiché tant que les variables Supabase ne sont pas renseignées. */
export function SetupNotice() {
  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <GlassCard className="max-w-lg p-8 text-center">
        <Database className="mx-auto size-10 text-transport" />
        <h1 className="mt-4 text-xl font-bold">Base de données non configurée</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Renseignez <code className="rounded bg-foreground/10 px-1">NEXT_PUBLIC_SUPABASE_URL</code> et{" "}
          <code className="rounded bg-foreground/10 px-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> dans{" "}
          <code className="rounded bg-foreground/10 px-1">.env.local</code>, puis redémarrez le serveur.
        </p>
      </GlassCard>
    </div>
  );
}
