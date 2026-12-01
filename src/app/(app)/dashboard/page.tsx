import {
  AlertTriangle,
  CarFront,
  Clock,
  Euro,
  FileWarning,
  Package,
  Route,
  Timer,
  TrendingUp,
} from "lucide-react";
import { GlassCard, GlassCardHeader, KpiCard, PageHeader, StatusBadge } from "@/components/glass";
import { Button } from "@/components/ui/button";
import { requireRoute } from "@/lib/auth/session";
import { formatEuro } from "@/lib/format";
import { INVOICE_STATUS, MISSION_STATUS, VEHICLE_STATUS } from "@/lib/status";

export const metadata = { title: "Tableau de bord" };

// Valeurs d'exemple : branchées sur Supabase au module « Dashboard ».
const SAMPLE = {
  caTransport: 48_250,
  caVo: 86_400,
  margeBrute: 21_830,
  missionsJour: 7,
  missionsRetard: 2,
  stockCount: 15,
  stockValue: 212_600,
  stockDays: 38,
  impayes: 9_480,
};

const recent = [
  { id: "#124", route: "Lyon → Marseille", client: "Garage Durand", status: "en_transit" as const },
  { id: "#123", route: "Paris → Lille", client: "LocAuto Nord", status: "livree" as const },
  { id: "#122", route: "Nantes → Rennes", client: "Concession Ouest", status: "planifiee" as const },
  { id: "#121", route: "Bordeaux → Toulouse", client: "M. Petit", status: "enlevee" as const },
];

export default async function DashboardPage() {
  const user = await requireRoute("/dashboard");
  const firstName = user.fullName.split(" ")[0];
  return (
    <>
      <PageHeader
        title={
          <>
            Bonjour, <span className="text-gradient">{firstName}</span>
          </>
        }
        description="Vue d'ensemble de l'activité transport et véhicules d'occasion."
        actions={
          <>
            <Button variant="outline" className="rounded-xl">
              Exporter
            </Button>
            <Button className="rounded-xl">Nouvelle mission</Button>
          </>
        }
      />

      <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-vo/10 px-3 py-1 text-xs font-medium text-vo ring-1 ring-vo/25">
        Aperçu du design system · données d&apos;exemple
      </p>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="CA du mois" value={SAMPLE.caTransport + SAMPLE.caVo} format="currency" icon={Euro} accent="violet" trend={12.4} hint={`Transport ${formatEuro(SAMPLE.caTransport)} · VO ${formatEuro(SAMPLE.caVo)}`} />
        <KpiCard label="Marge brute" value={SAMPLE.margeBrute} format="currency" icon={TrendingUp} accent="success" trend={8.1} hint="vs mois dernier" />
        <KpiCard label="Missions du jour" value={SAMPLE.missionsJour} icon={Route} accent="transport" hint="3 en transit" />
        <KpiCard label="Missions en retard" value={SAMPLE.missionsRetard} icon={Clock} accent="danger" trend={-33.3} trendPositiveIsGood={false} hint="vs semaine dernière" />
        <KpiCard label="Véhicules en stock" value={SAMPLE.stockCount} icon={CarFront} accent="vo" hint="4 en préparation" />
        <KpiCard label="Valeur du stock" value={SAMPLE.stockValue} format="currency" icon={Package} accent="vo" hint="prix de revient" />
        <KpiCard label="Durée moyenne de stock" value={SAMPLE.stockDays} format="days" icon={Timer} accent="vo" trend={-5.2} trendPositiveIsGood={false} />
        <KpiCard label="Factures impayées" value={SAMPLE.impayes} format="currency" icon={FileWarning} accent="danger" hint="4 factures" />
      </section>

      <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <GlassCard className="lg:col-span-2">
          <GlassCardHeader title="Dernières missions" description="Mises à jour en temps réel au module Dashboard" />
          <ul className="divide-y divide-border">
            {recent.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    <span className="text-muted-foreground">{m.id}</span> {m.route}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{m.client}</p>
                </div>
                <StatusBadge map={MISSION_STATUS} status={m.status} pulse={m.status === "en_transit"} />
              </li>
            ))}
          </ul>
        </GlassCard>

        <GlassCard>
          <GlassCardHeader
            title="Alertes"
            action={<AlertTriangle className="size-4 text-danger" />}
          />
          <ul className="space-y-2.5 text-sm">
            <li className="rounded-xl bg-danger/10 p-3 ring-1 ring-danger/20">CT du porteur FG-482-KL expiré</li>
            <li className="rounded-xl bg-vo/10 p-3 ring-1 ring-vo/20">Peugeot 308 en stock depuis 74 jours</li>
            <li className="rounded-xl bg-danger/10 p-3 ring-1 ring-danger/20">Facture F-2026-0087 impayée depuis 32 jours</li>
          </ul>
        </GlassCard>
      </section>

      <GlassCard className="mt-4">
        <GlassCardHeader title="Badges de statut" description="Cycles mission, véhicule et facture" />
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(MISSION_STATUS) as (keyof typeof MISSION_STATUS)[]).map((s) => (
              <StatusBadge key={s} map={MISSION_STATUS} status={s} />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(VEHICLE_STATUS) as (keyof typeof VEHICLE_STATUS)[]).map((s) => (
              <StatusBadge key={s} map={VEHICLE_STATUS} status={s} />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(INVOICE_STATUS) as (keyof typeof INVOICE_STATUS)[]).map((s) => (
              <StatusBadge key={s} map={INVOICE_STATUS} status={s} />
            ))}
          </div>
        </div>
      </GlassCard>
    </>
  );
}
