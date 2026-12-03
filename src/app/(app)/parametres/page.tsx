import { Suspense } from "react";
import { CardSkeleton, PageHeader } from "@/components/glass";
import { CompanyForm } from "@/components/settings/company-forms";
import { UsersPanel } from "@/components/settings/users-panel";
import { WebhooksPanel } from "@/components/settings/webhooks-panel";
import { VehicleTabs } from "@/components/vo/vehicle-tabs";
import { requireRoute } from "@/lib/auth/session";
import { listAutomations } from "@/lib/data/automations";
import { getCompanyProfile } from "@/lib/data/billing";
import { companyLogoUrl, listUsers } from "@/lib/data/settings";
import { isDemoMode } from "@/lib/demo/store";

export const metadata = { title: "Paramètres" };

async function Settings({ searchParams }: { searchParams: Promise<{ onglet?: string }> }) {
  await requireRoute("/parametres");
  const [{ onglet }, company, automations, { users, drivers }] = await Promise.all([
    searchParams,
    getCompanyProfile(),
    listAutomations(),
    listUsers(),
  ]);

  return (
    <VehicleTabs
      initial={onglet}
      tabs={[
        { id: "entreprise", label: "Entreprise", content: <CompanyForm company={company} logoUrl={companyLogoUrl(company.logo_path)} demo={isDemoMode} /> },
        {
          id: "webhooks",
          label: "Webhooks n8n",
          content: (
            <WebhooksPanel
              automations={automations}
              secretSet={!!process.env.N8N_WEBHOOK_SECRET}
              cronSecretSet={!!process.env.CRON_SECRET}
              demo={isDemoMode}
            />
          ),
        },
        { id: "utilisateurs", label: "Utilisateurs", count: users.length, content: <UsersPanel users={users} drivers={drivers} demo={isDemoMode} /> },
      ]}
    />
  );
}

export default function SettingsPage({ searchParams }: { searchParams: Promise<{ onglet?: string }> }) {
  return (
    <>
      <PageHeader title="Paramètres" description="Entreprise, lecture automatique des tickets (n8n) et accès de l'équipe." />
      <Suspense fallback={<CardSkeleton className="min-h-[480px]" />}>
        <Settings searchParams={searchParams} />
      </Suspense>
    </>
  );
}
