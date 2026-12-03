import { NewTripScreen } from "@/components/trips/screens";

export const metadata = { title: "Nouveau trajet" };

export default async function Page() {
  return <NewTripScreen variant="driver" />;
}
