import { Camera, MapPin, PenLine, Smartphone } from "lucide-react";
import { GlassCard } from "@/components/glass";
import { BrandMark } from "@/components/layout/brand";
import { DemoBadge } from "@/components/layout/demo-badge";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { requireUser } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/demo/store";

export const metadata = { title: "Mes missions" };

/** Vue mobile chauffeur : interface dédiée, construite au dernier module. */
export default async function ChauffeurPage() {
  const user = await requireUser();
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pt-4 pb-8">
      <header className="glass flex h-14 items-center gap-3 rounded-2xl px-3">
        <BrandMark className="size-8" />
        <p className="text-sm font-semibold">Mes missions</p>
        <div className="ml-auto flex items-center gap-1">
          {isDemoMode && <DemoBadge role={user.role} />}
          <ThemeToggle />
        </div>
      </header>

      <GlassCard className="mt-4 text-center">
        <Smartphone className="mx-auto size-8 text-transport" />
        <h1 className="mt-3 text-lg font-semibold">Espace chauffeur</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Vue mobile simplifiée, construite au module « Vue mobile chauffeur ».
        </p>
        <ul className="mt-5 space-y-2 text-left text-sm">
          <li className="flex items-center gap-3 rounded-xl bg-foreground/[0.04] p-3">
            <MapPin className="size-4 text-transport" /> Missions du jour et itinéraires
          </li>
          <li className="flex items-center gap-3 rounded-xl bg-foreground/[0.04] p-3">
            <Camera className="size-4 text-transport" /> Photos d&apos;état des lieux
          </li>
          <li className="flex items-center gap-3 rounded-xl bg-foreground/[0.04] p-3">
            <PenLine className="size-4 text-transport" /> Signature client et PV PDF
          </li>
        </ul>
      </GlassCard>
    </div>
  );
}
