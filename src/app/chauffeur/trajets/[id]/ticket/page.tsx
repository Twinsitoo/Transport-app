import { ScanTicketScreen } from "@/components/trips/screens";

export const metadata = { title: "Scanner un ticket" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ScanTicketScreen variant="driver" id={id} />;
}
