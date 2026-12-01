import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PdfButtons, QuoteActions } from "@/components/billing/doc-actions";
import { DocEditor } from "@/components/billing/doc-editor";
import { ClientCard, DocSummary } from "@/components/billing/doc-summary";
import { CardSkeleton, GlassCard, PageHeader, StatusBadge } from "@/components/glass";
import { requireRoute } from "@/lib/auth/session";
import { getQuote } from "@/lib/data/billing";
import { getTransportLookups } from "@/lib/data/transport";
import { formatDate, formatDateTime } from "@/lib/format";
import { QUOTE_STATUS } from "@/lib/status";

export const metadata = { title: "Devis" };

async function QuoteView({ params }: { params: Promise<{ id: string }> }) {
  await requireRoute("/facturation");
  const { id } = await params;
  const [q, { clients }] = await Promise.all([getQuote(id), getTransportLookups()]);
  if (!q) notFound();
  const status = q.expired ? "expire" : q.status;

  return (
    <>
      <Link href="/facturation?onglet=devis" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Devis
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {q.number ? `Devis ${q.number}` : "Devis (brouillon)"}
            <StatusBadge map={QUOTE_STATUS} status={status} className="text-sm" />
          </span>
        }
        description={q.client_name ?? q.notes?.split(" · ")[0] ?? "Prospect"}
        actions={<PdfButtons href={`/api/pdf/devis/${q.id}`} />}
      />
      <GlassCard className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Émis le {formatDate(q.issue_date)} · valable jusqu&apos;au {formatDate(q.valid_until)}
          {q.sent_at && ` · envoyé le ${formatDateTime(q.sent_at)}`}
          {q.accepted_at && ` · accepté le ${formatDateTime(q.accepted_at)}`}
        </p>
        <QuoteActions quoteId={q.id} status={status} />
      </GlassCard>
      {q.status === "brouillon" ? (
        <DocEditor
          type="devis"
          clients={clients}
          allowedKinds={[]}
          initial={{
            id: q.id,
            client_id: q.client_id,
            issue_date: q.issue_date,
            end_date: q.valid_until,
            notes: q.notes,
            request_id: q.request_id,
            mission_id: q.mission_id,
            lines: q.lines,
          }}
        />
      ) : (
        <GlassCard>
          <div className="mb-4">
            <p className="text-xs text-muted-foreground">Client</p>
            <ClientCard client={q.client} fallback={q.notes} />
          </div>
          <DocSummary lines={q.lines} />
          {q.client && q.notes && <p className="mt-4 rounded-xl bg-foreground/[0.04] p-3 text-sm">{q.notes}</p>}
        </GlassCard>
      )}
    </>
  );
}

export default function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<CardSkeleton className="min-h-[480px]" />}>
      <QuoteView params={params} />
    </Suspense>
  );
}
