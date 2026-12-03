import { EditTripScreen } from "@/components/trips/screens";

export const metadata = { title: "Modifier le trajet" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditTripScreen variant="driver" id={id} />;
}
