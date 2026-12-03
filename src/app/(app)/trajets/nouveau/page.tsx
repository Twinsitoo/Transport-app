import { NewTripScreen } from "@/components/trips/screens";
import { requireRoute } from "@/lib/auth/session";
export const metadata = { title: "Nouveau trajet" };

export default async function Page() {
  await requireRoute("/trajets");
  return <NewTripScreen variant="admin" />;
}
