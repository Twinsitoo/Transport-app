import { Suspense } from "react";
import { CardSkeleton, PageHeader } from "@/components/glass";
import { MissionForm } from "@/components/transport/mission-form";
import { requireRoute } from "@/lib/auth/session";
import { getTransportLookups } from "@/lib/data/transport";

export const metadata = { title: "Nouvelle mission" };

async function Form() {
  await requireRoute("/transport/missions");
  const { clients } = await getTransportLookups();
  return <MissionForm clients={clients} />;
}

export default function NewMissionPage() {
  return (
    <>
      <PageHeader title="Nouvelle mission" description="Créée au statut « Confirmée ». Affectez ensuite un chauffeur et un porteur." />
      <Suspense fallback={<CardSkeleton />}>
        <Form />
      </Suspense>
    </>
  );
}
