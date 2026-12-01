import { Suspense } from "react";
import { CardSkeleton, PageHeader } from "@/components/glass";
import { RequestForm } from "@/components/transport/request-form";
import { requireRoute } from "@/lib/auth/session";
import { getTransportLookups } from "@/lib/data/transport";

export const metadata = { title: "Nouvelle demande" };

async function Form() {
  await requireRoute("/transport/demandes");
  const { clients } = await getTransportLookups();
  return <RequestForm mode="interne" clients={clients} />;
}

export default function NewRequestPage() {
  return (
    <>
      <PageHeader
        title="Nouvelle demande de transport"
        description="Le prix est calculé en direct à partir de la distance et de la grille tarifaire."
      />
      <Suspense fallback={<CardSkeleton />}>
        <Form />
      </Suspense>
    </>
  );
}
