import { NewTripScreen } from "@/components/trips/screens";
import { requireRoute } from "@/lib/auth/session";

export const metadata = { title: "Nouveau trajet" };

export default async function Page({ searchParams }: { searchParams: Promise<{ conducteur?: string }> }) {
  await requireRoute("/trajets");
  const { conducteur } = await searchParams;
  return <NewTripScreen variant="admin" driverId={conducteur} />;
}
