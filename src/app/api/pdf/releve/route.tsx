import { renderToBuffer } from "@react-pdf/renderer";
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getCompanyProfile } from "@/lib/data/billing";
import { getLogContext, listTrips, loadTicketImage, ticketTranscriptImage, type TicketImage } from "@/lib/data/trips";
import { MonthlyFuelReport } from "@/lib/pdf/fuel-report";
import { isMonthKey, monthKey, monthLabel } from "@/lib/trips/format";

/**
 * Relevé mensuel d'UN conducteur : /api/pdf/releve?conducteur=<id>&mois=AAAA-MM.
 * Un conducteur n'obtient que le sien ; le patron choisit le conducteur
 * (un relevé par personne, pour ne pas mélanger les tickets).
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return new Response("Non autorisé", { status: 401 });
  const ctx = await getLogContext();
  const sp = request.nextUrl.searchParams;
  const month = isMonthKey(sp.get("mois")) ? (sp.get("mois") as string) : monthKey(new Date());
  const driverId = ctx.isBoss ? sp.get("conducteur") : ctx.myDriverId;
  const driver = ctx.drivers.find((d) => d.id === driverId);
  if (!driver) return new Response("Conducteur introuvable", { status: 404 });

  const trips = await listTrips({ month, driverId: driver.id });
  const images = new Map<string, TicketImage | null>();
  const originals = new Map<string, TicketImage | null>();
  const tickets = trips.flatMap((t) => t.tickets);
  for (let i = 0; i < tickets.length; i += 6) {
    const chunk = tickets.slice(i, i + 6);
    const loaded = await Promise.all(chunk.map((t) => loadTicketImage(t)));
    chunk.forEach((t, j) => {
      // Ticket retranscrit au propre ; la photo suit en justificatif.
      const clean = ticketTranscriptImage(t);
      images.set(t.id, clean ?? loaded[j]);
      originals.set(t.id, clean ? loaded[j] : null);
    });
  }
  const company = await getCompanyProfile();
  const label = monthLabel(month);
  const buffer = await renderToBuffer(
    <MonthlyFuelReport company={company} driverName={driver.name} month={label} trips={trips} images={images} originals={originals} />,
  );
  const name = `releve-carburant-${driver.name}-${month}`.replace(/[^\w-]+/g, "-");
  const disposition = sp.get("download") ? "attachment" : "inline";
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${name}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
