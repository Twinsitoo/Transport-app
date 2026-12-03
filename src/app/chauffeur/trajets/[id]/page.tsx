import { TripScreen } from "@/components/trips/screens";

export const metadata = { title: "Trajet" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TripScreen variant="driver" id={id} />;
}
