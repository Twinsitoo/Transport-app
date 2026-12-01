import { Suspense } from "react";
import { CardSkeleton, PageHeader } from "@/components/glass";
import { BillingSettingsForm, CompanyForm } from "@/components/settings/company-forms";
import { PricingEditor } from "@/components/settings/pricing-editor";
import { UsersPanel } from "@/components/settings/users-panel";
import { WebhooksPanel } from "@/components/settings/webhooks-panel";
import { VehicleTabs } from "@/components/vo/vehicle-tabs";
import { requireRoute } from "@/lib/auth/session";
import { listAutomations } from "@/lib/data/automations";
import { getCompanyProfile } from "@/lib/data/billing";
import { companyLogoUrl, getPricingRules, listUsers } from "@/lib/data/settings";
import { isDemoMode } from "@/lib/demo/store";

export const metadata = { title: "Paramètres" };

async function Settings({ searchParams }: { searchParams: Promise<{ onglet?: string }> }) {
  await requireRoute("/parametres");
  const [{ onglet }, company, rules, automations, { users, drivers }] = await Promise.all([
    searchParams,
    getCompanyProfile(),
    getPricingRules(),
    listAutomations(),
    listUsers(),
  ]);

  return (
    <VehicleTabs
      initial={onglet}
      tabs={[
        { id: "entreprise", label: "Entreprise", content: <CompanyForm company={company} logoUrl={companyLogoUrl(company.logo_path)} demo={isDemoMode} /> },
        { id: "facturation", label: "Facturation", content: <BillingSettingsForm company={company} /> },
        { id: "tarifs", label: "Grille tarifaire", content: <PricingEditor rules={rules} /> },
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
      <PageHeader title="Paramètres" description="Entreprise, facturation, tarifs, webhooks et accès de l'équipe." />
      <Suspense fallback={<CardSkeleton className="min-h-[480px]" />}>
        <Settings searchParams={searchParams} />
      </Suspense>
    </>
  );
}
