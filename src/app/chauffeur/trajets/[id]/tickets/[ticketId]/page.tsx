import { EditTicketScreen } from "@/components/trips/screens";

export const metadata = { title: "Modifier le ticket" };

export default async function Page({ params }: { params: Promise<{ id: string; ticketId: string }> }) {
  const { id, ticketId } = await params;
  return <EditTicketScreen variant="driver" id={id} ticketId={ticketId} />;
}
