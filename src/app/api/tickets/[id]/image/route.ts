import { getCurrentUser } from "@/lib/auth/session";
import { getTicket, loadTicketImage } from "@/lib/data/trips";

/**
 * Scan d'un ticket carburant : /api/tickets/<id>/image.
 * Visible par le patron et par le conducteur du trajet uniquement.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Non autorisé", { status: 401 });
  const { id } = await params;
  const found = await getTicket(id);
  if (!found) return new Response("Ticket introuvable", { status: 404 });
  const img = await loadTicketImage(found.ticket);
  if (!img) return new Response("Scan indisponible", { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.contentType,
      "Cache-Control": "private, max-age=300",
    },
  });
}
