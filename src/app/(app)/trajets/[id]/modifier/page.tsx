import { EditTripScreen } from "@/components/trips/screens";
import { requireRoute } from "@/lib/auth/session";
export const metadata = { title: "Modifier le trajet" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireRoute("/trajets");
  const { id } = await params;
  return <EditTripScreen variant="admin" id={id} />;
}
