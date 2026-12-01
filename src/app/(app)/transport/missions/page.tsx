import { Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { CardSkeleton, GlassCard, PageHeader } from "@/components/glass";
import { MissionsView } from "@/components/transport/missions-view";
import { buttonVariants } from "@/components/ui/button";
import { requireRoute } from "@/lib/auth/session";
import { getTransportLookups, listMissions } from "@/lib/data/transport";
import { cn } from "@/lib/utils";

export const metadata = { title: "Missions" };

async function Missions() {
  await requireRoute("/transport/missions");
  const [missions, { drivers }] = await Promise.all([listMissions(), getTransportLookups()]);
  return (
    <GlassCard>
      <MissionsView missions={missions} drivers={drivers} />
    </GlassCard>
  );
}

export default function MissionsPage() {
  return (
    <>
      <PageHeader
        title="Missions"
        description="Glissez une carte pour faire avancer une mission. Les retards sont signalés en rouge."
        actions={
          <Link href="/transport/missions/nouvelle" className={cn(buttonVariants(), "h-9 rounded-xl")}>
            <Plus /> Nouvelle mission
          </Link>
        }
      />
      <Suspense fallback={<CardSkeleton className="min-h-[520px]" />}>
        <Missions />
      </Suspense>
    </>
  );
}
