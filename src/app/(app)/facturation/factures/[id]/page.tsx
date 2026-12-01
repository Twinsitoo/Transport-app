import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { InvoiceDraftActions, PaymentsPanel, PdfButtons } from "@/components/billing/doc-actions";
import { DocEditor } from "@/components/billing/doc-editor";
import { ClientCard, DocSummary } from "@/components/billing/doc-summary";
import { CardSkeleton, GlassCard, GlassCardHeader, PageHeader, StatusBadge } from "@/components/glass";
import { hasRole } from "@/lib/auth/roles";
import { requireRoute } from "@/lib/auth/session";
import { allowedInvoiceKinds } from "@/lib/billing/roles";
import { getInvoice } from "@/lib/data/billing";
import { getTransportLookups } from "@/lib/data/transport";
import { formatDate, formatDateTime, formatEuro } from "@/lib/format";
import { INVOICE_STATUS } from "@/lib/status";

export const metadata = { title: "Facture" };

const KIND_LABELS = { transport: "Transport", vente_vo: "Vente de véhicule", autre: "Autre" } as const;

async function InvoiceView({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRoute("/facturation");
  const { id } = await params;
  const inv = await getInvoice(id);
  if (!inv) notFound();
  const draft = inv.status === "brouillon";
  const pdf = `/api/pdf/facture/${inv.id}`;

  const links = (
    <p className="text-sm text-muted-foreground">
      {KIND_LABELS[inv.kind]}
      {inv.mission_number && (
        <>
          {" · "}
          {hasRole(user.role, ["exploitant"]) ? (
            <Link href={`/transport/missions/${inv.mission_id}`} className="underline-offset-2 hover:underline">
              mission #{inv.mission_number}
            </Link>
          ) : (
            `mission #${inv.mission_number}`
          )}
        </>
      )}
      {inv.vehicle_ref && (
        <>
          {" · "}
          <Link href={`/vehicules/${inv.vehicle_id}`} className="underline-offset-2 hover:underline">
            {inv.vehicle_ref}
          </Link>
        </>
      )}
    </p>
  );

  return (
    <>
      <Link href="/facturation" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Facturation
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {inv.number ? `Facture ${inv.number}` : "Facture (brouillon)"}
            <StatusBadge map={INVOICE_STATUS} status={inv.effective_status} className="text-sm" />
          </span>
        }
        description={inv.client_name ?? "Client à choisir"}
        actions={<PdfButtons href={pdf} />}
      />

      {draft ? (
        <div className="space-y-4">
          <GlassCard className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              {links}
              {inv.notes?.includes("automatiquement") && (
                <p className="mt-1 text-xs text-transport">Créée automatiquement à la livraison de la mission. Vérifiez puis émettez.</p>
              )}
            </div>
            <InvoiceDraftActions invoiceId={inv.id} />
          </GlassCard>
          <EditorWithLookups
            initial={{
              id: inv.id,
              client_id: inv.client_id,
              issue_date: inv.issue_date,
              end_date: inv.due_date,
              notes: inv.notes ?? null,
              kind: inv.kind,
              vat_regime: inv.vat_regime,
              mission_id: inv.mission_id,
              vehicle_id: inv.vehicle_id,
              quote_id: inv.quote_id ?? null,
              lines: inv.lines,
            }}
            kinds={allowedInvoiceKinds(user.role)}
          />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
          <div className="space-y-4">
            <GlassCard>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Facturé à</p>
                  <ClientCard client={inv.client} />
                </div>
                <div className="text-right text-sm">
                  <p>
                    <span className="text-muted-foreground">Émise le </span>
                    {formatDate(inv.issue_date)}
                  </p>
                  <p>
                    <span className="text-muted-foreground">Échéance </span>
                    <span className={inv.effective_status === "en_retard" ? "font-semibold text-danger" : ""}>{formatDate(inv.due_date)}</span>
                  </p>
                  {inv.sent_at && <p className="text-xs text-muted-foreground">Envoyée le {formatDateTime(inv.sent_at)}</p>}
                </div>
              </div>
              {links}
              <div className="mt-4">
                <DocSummary lines={inv.lines} marge={inv.vat_regime === "marge"} />
              </div>
              {inv.notes && <p className="mt-4 rounded-xl bg-foreground/[0.04] p-3 text-sm">{inv.notes}</p>}
            </GlassCard>
          </div>
          <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <GlassCard accent={inv.balance > 0 ? "transport" : "success"}>
              <GlassCardHeader title="Règlements" />
              <div className="mb-4 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-foreground/[0.04] p-3">
                  <p className="text-xs text-muted-foreground">Total TTC</p>
                  <p className="text-lg font-bold tabular-nums">{formatEuro(inv.total_ttc, true)}</p>
                </div>
                <div className={inv.balance > 0 ? "rounded-xl bg-danger/10 p-3" : "rounded-xl bg-success/10 p-3"}>
                  <p className="text-xs text-muted-foreground">Reste dû</p>
                  <p className={inv.balance > 0 ? "text-lg font-bold text-danger tabular-nums" : "text-lg font-bold text-success tabular-nums"}>
                    {formatEuro(inv.balance, true)}
                  </p>
                </div>
              </div>
              {inv.days_overdue > 0 && (
                <p className="mb-3 text-xs text-danger">
                  Échue depuis {inv.days_overdue} jours — relances automatiques à J+7, J+15 et J+30 (module Automatisations).
                </p>
              )}
              <PaymentsPanel invoiceId={inv.id} payments={inv.payments} balance={inv.balance} />
            </GlassCard>
            <p className="px-1 text-xs text-muted-foreground">
              Une facture émise ne se modifie pas et ne se supprime pas : en cas d&apos;erreur, établir une facture d&apos;avoir.
            </p>
          </div>
        </div>
      )}
    </>
  );
}

async function EditorWithLookups({ initial, kinds }: { initial: Parameters<typeof DocEditor>[0]["initial"]; kinds: ReturnType<typeof allowedInvoiceKinds> }) {
  const { clients } = await getTransportLookups();
  return <DocEditor type="facture" initial={initial} clients={clients} allowedKinds={kinds} />;
}

export default function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<CardSkeleton className="min-h-[480px]" />}>
      <InvoiceView params={params} />
    </Suspense>
  );
}
