import { Activity, CircleAlert, CircleCheck, Workflow } from "lucide-react";
import { Suspense } from "react";
import { AutomationCenter } from "@/components/automations/automation-center";
import { CardSkeleton, GlassCard, KpiCard, KpiSkeleton, PageHeader } from "@/components/glass";
import { requireRoute } from "@/lib/auth/session";
import { listAutomationLogs, listAutomations } from "@/lib/data/automations";
import { isDemoMode } from "@/lib/demo/store";

export const metadata = { title: "Automatisations" };

async function Center() {
  await requireRoute("/automatisations");
  const automations = await listAutomations();
  const logs = await Promise.all(automations.map((a) => listAutomationLogs(a.id, 30)));
  const logsById = Object.fromEntries(automations.map((a, i) => [a.id, logs[i]]));

  const active = automations.filter((a) => a.is_active).length;
  const runs = automations.reduce((s, a) => s + a.runs_7d, 0);
  const errors = automations.reduce((s, a) => s + a.errors_7d, 0);
  const rate = runs ? Math.round(((runs - errors) / runs) * 1000) / 10 : 100;
  const secretSet = !!process.env.N8N_WEBHOOK_SECRET;

  return (
    <>
      <section className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Actives" value={active} icon={Workflow} accent="success" hint={`sur ${automations.length} automatisations`} />
        <KpiCard label="Exécutions (7 j)" value={runs} icon={Activity} accent="violet" />
        <KpiCard label="Taux de succès" value={rate} format="percent" icon={CircleCheck} accent={rate >= 95 ? "success" : "vo"} hint="7 derniers jours" />
        <KpiCard label="Erreurs (7 j)" value={errors} icon={CircleAlert} accent={errors ? "danger" : "success"} hint={errors ? "voir le journal" : "aucune"} />
      </section>

      {isDemoMode ? (
        <GlassCard className="mb-6 text-sm">
          <p className="font-medium text-vo">Mode démo</p>
          <p className="mt-1 text-muted-foreground">
            Aucun webhook n&apos;est appelé : les exécutions sont simulées et inscrites au journal. Les URL n8n se renseignent par
            automatisation ou via les variables d&apos;environnement <code>N8N_WEBHOOK_…</code>.
          </p>
        </GlassCard>
      ) : (
        !secretSet && (
          <GlassCard className="mb-6 text-sm">
            <p className="font-medium text-danger">Secret des webhooks manquant</p>
            <p className="mt-1 text-muted-foreground">
              Définissez <code>N8N_WEBHOOK_SECRET</code> : il est envoyé à n8n (en-tête <code>X-Webhook-Secret</code>) et exigé sur les retours{" "}
              <code>/api/webhooks/n8n/…</code>.
            </p>
          </GlassCard>
        )
      )}

      <AutomationCenter automations={automations} logsById={logsById} demo={isDemoMode} />
    </>
  );
}

export default function AutomationsPage() {
  return (
    <>
      <PageHeader title="Centre d'automatisations" description="Déclencheurs n8n : activation, réglages, tests et journal des exécutions." />
      <Suspense
        fallback={
          <>
            <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <KpiSkeleton key={i} />
              ))}
            </div>
            <CardSkeleton className="min-h-[420px]" />
          </>
        }
      >
        <Center />
      </Suspense>
    </>
  );
}
