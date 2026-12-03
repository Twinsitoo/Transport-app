import { ScanTicketScreen } from "@/components/trips/screens";
import { requireRoute } from "@/lib/auth/session";
export const metadata = { title: "Scanner un ticket" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireRoute("/trajets");
  const { id } = await params;
  return <ScanTicketScreen variant="admin" id={id} />;
}
