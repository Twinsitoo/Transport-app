import { Banknote, FilePen, FileWarning, Plus, Receipt, Wallet } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { InvoicesTable, QuotesTable } from "@/components/billing/billing-lists";
import { CardSkeleton, GlassCard, KpiCard, KpiSkeleton, PageHeader } from "@/components/glass";
import { buttonVariants } from "@/components/ui/button";
import { VehicleTabs } from "@/components/vo/vehicle-tabs";
import { requireRoute } from "@/lib/auth/session";
import { billingKpis } from "@/lib/billing/kpis";
import { listInvoices, listQuotes } from "@/lib/data/billing";
import { cn } from "@/lib/utils";

export const metadata = { title: "Facturation" };

async function Billing({ searchParams }: { searchParams: Promise<{ onglet?: string }> }) {
  await requireRoute("/facturation");
  const [{ onglet }, invoices, quotes] = await Promise.all([searchParams, listInvoices(), listQuotes()]);
  const k = billingKpis(invoices, quotes);

  return (
    <>
      <section className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard label="Facturé (30 j)" value={k.billed30} format="currency" icon={Receipt} accent="violet" hint="TTC, factures émises" />
        <KpiCard label="Encaissé (30 j)" value={k.collected30} format="currency" icon={Banknote} accent="success" />
        <KpiCard label="Reste à encaisser" value={k.outstanding} format="currency" icon={Wallet} accent="transport" hint={`${k.outstandingCount} factures`} />
        <KpiCard
          label="En retard"
          value={k.lateAmount}
          format="currency"
          icon={FileWarning}
          accent={k.lateCount ? "danger" : "success"}
          hint={`${k.lateCount} facture${k.lateCount > 1 ? "s" : ""} échue${k.lateCount > 1 ? "s" : ""}`}
        />
        <KpiCard
          label="À émettre"
          value={k.drafts}
          icon={FilePen}
          accent="vo"
          hint={`${k.openQuotes} devis en attente de réponse`}
        />
      </section>
      <VehicleTabs
        initial={onglet === "devis" ? "devis" : "factures"}
        tabs={[
          {
            id: "factures",
            label: "Factures",
            count: invoices.length,
            content: (
              <GlassCard>
                <InvoicesTable rows={invoices} />
              </GlassCard>
            ),
          },
          {
            id: "devis",
            label: "Devis",
            count: quotes.length,
            content: (
              <GlassCard>
                <QuotesTable rows={quotes} />
              </GlassCard>
            ),
          },
        ]}
      />
    </>
  );
}

export default function BillingPage({ searchParams }: { searchParams: Promise<{ onglet?: string }> }) {
  return (
    <>
      <PageHeader
        title="Facturation"
        description="Devis, factures, encaissements. Numérotation continue attribuée à l'émission."
        actions={
          <>
            <Link href="/facturation/devis/nouveau" className={cn(buttonVariants({ variant: "outline" }), "h-9 rounded-xl")}>
              <Plus /> Nouveau devis
            </Link>
            <Link href="/facturation/factures/nouvelle" className={cn(buttonVariants(), "h-9 rounded-xl")}>
              <Plus /> Nouvelle facture
            </Link>
          </>
        }
      />
      <Suspense
        fallback={
          <>
            <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <KpiSkeleton key={i} />
              ))}
            </div>
            <CardSkeleton className="min-h-[420px]" />
          </>
        }
      >
        <Billing searchParams={searchParams} />
      </Suspense>
    </>
  );
}
