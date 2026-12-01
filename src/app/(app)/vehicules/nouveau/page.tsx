import { Suspense } from "react";
import { CardSkeleton, PageHeader } from "@/components/glass";
import { VehicleForm } from "@/components/vo/vehicle-form";
import { requireRoute } from "@/lib/auth/session";
import { getVoLookups } from "@/lib/data/vo";

export const metadata = { title: "Nouveau véhicule" };

async function Form() {
  await requireRoute("/vehicules");
  const lookups = await getVoLookups();
  return <VehicleForm lookups={lookups} />;
}

export default function NewVehiclePage() {
  return (
    <>
      <PageHeader title="Ajouter un véhicule" description="Photos, frais, documents et annonce se gèrent ensuite depuis la fiche." />
      <Suspense fallback={<CardSkeleton />}>
        <Form />
      </Suspense>
    </>
  );
}
