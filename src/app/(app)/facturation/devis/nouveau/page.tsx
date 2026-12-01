import { Suspense } from "react";
import { DocEditor } from "@/components/billing/doc-editor";
import { CardSkeleton, PageHeader } from "@/components/glass";
import { defaultDocDates } from "@/lib/billing/dates";
import { requireRoute } from "@/lib/auth/session";
import { getTransportLookups } from "@/lib/data/transport";

export const metadata = { title: "Nouveau devis" };

async function Editor() {
  await requireRoute("/facturation");
  const { clients } = await getTransportLookups();
  const dates = defaultDocDates(30);
  return (
    <DocEditor
      type="devis"
      clients={clients}
      allowedKinds={[]}
      initial={{ id: null, client_id: null, issue_date: dates.issue, end_date: dates.end, notes: null, lines: [] }}
    />
  );
}

export default function NewQuotePage() {
  return (
    <>
      <PageHeader title="Nouveau devis" description="Validité de 30 jours par défaut. Numéroté à l'envoi." />
      <Suspense fallback={<CardSkeleton />}>
        <Editor />
      </Suspense>
    </>
  );
}
