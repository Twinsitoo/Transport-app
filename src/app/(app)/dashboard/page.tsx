import {
  CarFront,
  Clock,
  Euro,
  FileWarning,
  Package,
  Route,
  Timer,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { AlertsPanel } from "@/components/dashboard/alerts-panel";
import { MarginChart } from "@/components/dashboard/margin-chart";
import { MissionDonut } from "@/components/dashboard/mission-donut";
import { RevenueChart } from "@/components/dashboard/revenue-chart";
import { TopClients } from "@/components/dashboard/top-clients";
import { GlassCard, GlassCardHeader, KpiCard, PageHeader } from "@/components/glass";
import { PageSkeleton } from "@/components/layout/shell-skeleton";
import { MissionsMapLazy } from "@/components/map/missions-map-lazy";
import { buttonVariants } from "@/components/ui/button";
import { requireRoute } from "@/lib/auth/session";
import { getDashboardData } from "@/lib/data/dashboard";
import { isDemoMode } from "@/lib/demo/store";
import { formatEuro } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Tableau de bord" };

function plural(n: number, one: string, many: string) {
  return `${n} ${n > 1 ? many : one}`;
}

async function Dashboard() {
  const user = await requireRoute("/dashboard");
  const data = await getDashboardData();
  const k = data.kpis;
  const firstName = user.fullName.split(" ")[0];

  return (
    <>
      <PageHeader
        title={
          <>
            Bonjour, <span className="text-gradient">{firstName}</span>
          </>
        }
        description="Vue d'ensemble de l'activité transport et véhicules d'occasion · 30 derniers jours."
        actions={
          <>
            <Link href="/vehicules" className={cn(buttonVariants({ variant: "outline" }), "h-9 rounded-xl")}>
              Stock VO
            </Link>
            <Link href="/transport/missions" className={cn(buttonVariants(), "h-9 rounded-xl")}>
              Missions
            </Link>
          </>
        }
      />

      {/* Indicateurs clés */}
      <section aria-label="Indicateurs clés" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Chiffre d'affaires HT"
          value={k.revenueMonth}
          format="currency"
          icon={Euro}
          accent="violet"
          trend={k.revenueTrend ?? undefined}
          hint={`Transport ${formatEuro(k.revenueTransport)} · VO ${formatEuro(k.revenueVo)}`}
        />
        <KpiCard
          label="Marge brute VO"
          value={k.marginVoMonth}
          format="currency"
          icon={TrendingUp}
          accent="success"
          trend={k.marginTrend ?? undefined}
          hint={plural(k.soldCountMonth, "véhicule vendu", "véhicules vendus")}
        />
        <KpiCard
          label="Missions du jour"
          value={k.missionsToday}
          icon={Route}
          accent="transport"
          hint={`${k.missionsInProgress} en cours`}
        />
        <KpiCard
          label="Missions en retard"
          value={k.missionsLate}
          icon={Clock}
          accent={k.missionsLate > 0 ? "danger" : "success"}
          hint={k.missionsLate > 0 ? "livraison prévue dépassée" : "aucun retard"}
        />
        <KpiCard
          label="Véhicules en stock"
          value={k.stockCount}
          icon={CarFront}
          accent="vo"
          hint={`${k.stockInPreparation} en préparation`}
        />
        <KpiCard label="Valeur du stock" value={k.stockValue} format="currency" icon={Package} accent="vo" hint="au prix de revient" />
        <KpiCard
          label="Durée moyenne de stock"
          value={k.stockAvgDays}
          format="days"
          icon={Timer}
          accent="vo"
          hint="véhicules en stock"
        />
        <KpiCard
          label="Factures impayées"
          value={k.unpaidAmount}
          format="currency"
          icon={FileWarning}
          accent={k.unpaidCount > 0 ? "danger" : "success"}
          hint={plural(k.unpaidCount, "facture échue", "factures échues")}
        />
      </section>

      {/* CA mensuel + répartition des missions */}
      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <GlassCard className="lg:col-span-2">
          <GlassCardHeader title="Chiffre d'affaires mensuel HT" description="12 derniers mois · transport et véhicules d'occasion" />
          <RevenueChart data={data.monthlyRevenue} />
        </GlassCard>
        <GlassCard>
          <GlassCardHeader title="Missions par étape" description="Missions en cours et récentes" />
          <MissionDonut data={data.missionStatus} />
        </GlassCard>
      </section>

      {/* Carte + alertes */}
      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <GlassCard className="lg:col-span-2">
          <GlassCardHeader
            title="Missions en cours"
            description={`${plural(data.mapMissions.length, "trajet", "trajets")} aujourd'hui · position des porteurs en direct`}
          />
          <div className="h-[340px] sm:h-[380px] lg:h-[calc(100%-3.75rem)] lg:min-h-[380px]">
            <MissionsMapLazy missions={data.mapMissions} />
          </div>
        </GlassCard>
        <GlassCard>
          <GlassCardHeader
            title="Alertes"
            description={`${data.alerts.filter((a) => a.severity === "danger").length} critiques · ${data.alerts.filter((a) => a.severity === "warning").length} à surveiller`}
          />
          <AlertsPanel alerts={data.alerts} />
        </GlassCard>
      </section>

      {/* Marges VO, top clients, activité */}
      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <GlassCard>
          <GlassCardHeader title="Marge par véhicule vendu" description="10 dernières ventes" />
          <MarginChart data={data.vehicleMargins} />
        </GlassCard>
        <GlassCard>
          <GlassCardHeader title="Top 5 clients" description="Chiffre d'affaires HT · 12 mois" />
          <TopClients data={data.topClients} />
        </GlassCard>
        <GlassCard className="lg:col-span-2 xl:col-span-1">
          <GlassCardHeader
            title="Activité en temps réel"
            action={
              <span className="inline-flex items-center gap-1.5 text-xs text-success">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-success" />
                </span>
                En direct
              </span>
            }
          />
          <div className="max-h-[320px] overflow-y-auto pr-1">
            <ActivityFeed initial={data.activity} demo={isDemoMode} />
          </div>
        </GlassCard>
      </section>
    </>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}
