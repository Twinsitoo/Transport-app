import { TripScreen } from "@/components/trips/screens";
import { requireRoute } from "@/lib/auth/session";
export const metadata = { title: "Trajet" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireRoute("/trajets");
  const { id } = await params;
  return <TripScreen variant="admin" id={id} />;
}
