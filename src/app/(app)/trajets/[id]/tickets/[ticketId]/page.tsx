import { EditTicketScreen } from "@/components/trips/screens";
import { requireRoute } from "@/lib/auth/session";
export const metadata = { title: "Modifier le ticket" };

export default async function Page({ params }: { params: Promise<{ id: string; ticketId: string }> }) {
  await requireRoute("/trajets");
  const { id, ticketId } = await params;
  return <EditTicketScreen variant="admin" id={id} ticketId={ticketId} />;
}
