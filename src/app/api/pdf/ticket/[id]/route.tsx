import { renderToBuffer } from "@react-pdf/renderer";
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getCompanyProfile } from "@/lib/data/billing";
import { getTicket, loadTicketImage, ticketTranscriptImage } from "@/lib/data/trips";
import { FuelTicketDocument } from "@/lib/pdf/fuel-report";

/** Ticket carburant rendu en A4 : /api/pdf/ticket/<id> (patron ou conducteur du trajet). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Non autorisé", { status: 401 });
  const { id } = await params;
  const found = await getTicket(id);
  if (!found) return new Response("Ticket introuvable", { status: 404 });
  const [company, image] = await Promise.all([getCompanyProfile(), loadTicketImage(found.ticket)]);
  const buffer = await renderToBuffer(
    <FuelTicketDocument
      company={company}
      trip={found.trip}
      ticket={found.ticket}
      image={ticketTranscriptImage(found.ticket) ?? image}
      original={ticketTranscriptImage(found.ticket) ? image : null}
    />,
  );
  const name = `ticket-${found.trip.driver_name}-${found.ticket.ticket_date}`.replace(/[^\w-]+/g, "-");
  const disposition = request.nextUrl.searchParams.get("download") ? "attachment" : "inline";
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${name}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
