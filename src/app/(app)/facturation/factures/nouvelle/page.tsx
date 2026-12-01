import { Suspense } from "react";
import { DocEditor } from "@/components/billing/doc-editor";
import { CardSkeleton, PageHeader } from "@/components/glass";
import { defaultDocDates } from "@/lib/billing/dates";
import { allowedInvoiceKinds } from "@/lib/billing/roles";
import { requireRoute } from "@/lib/auth/session";
import { getCompanyProfile } from "@/lib/data/billing";
import { getTransportLookups } from "@/lib/data/transport";

export const metadata = { title: "Nouvelle facture" };

async function Editor() {
  const user = await requireRoute("/facturation");
  const [{ clients }, company] = await Promise.all([getTransportLookups(), getCompanyProfile()]);
  const kinds = allowedInvoiceKinds(user.role);
  const dates = defaultDocDates(company.payment_terms_days ?? 30);
  return (
    <DocEditor
      type="facture"
      clients={clients}
      allowedKinds={kinds}
      initial={{
        id: null,
        client_id: null,
        issue_date: dates.issue,
        end_date: dates.end,
        notes: null,
        kind: kinds[0],
        vat_regime: kinds[0] === "vente_vo" ? "marge" : "normal",
        lines: [],
      }}
    />
  );
}

export default function NewInvoicePage() {
  return (
    <>
      <PageHeader title="Nouvelle facture" description="Créée en brouillon ; le numéro définitif est attribué à l'émission." />
      <Suspense fallback={<CardSkeleton />}>
        <Editor />
      </Suspense>
    </>
  );
}
