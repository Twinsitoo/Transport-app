import { renderToBuffer } from "@react-pdf/renderer";
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getCompanyProfile } from "@/lib/data/billing";
import { getReport, reportAssetUrls } from "@/lib/data/driver";
import { getMission } from "@/lib/data/transport";
import { DeliveryReportDocument } from "@/lib/pdf/delivery-report";

/**
 * PDF d'un PV d'enlèvement ou de livraison : /api/pdf/pv/<id>.
 * Lecture filtrée par la RLS (chauffeur : ses missions ; équipe : toute l'entreprise).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Non autorisé", { status: 401 });
  const { id } = await params;
  const report = await getReport(id);
  if (!report) return new Response("PV introuvable", { status: 404 });
  const [mission, company] = await Promise.all([getMission(report.mission_id), getCompanyProfile()]);
  if (!mission) return new Response("Mission introuvable", { status: 404 });

  const urls = await reportAssetUrls([
    ...Object.values(report.photos),
    report.signature_path,
    ...report.damages.map((d) => d.photo_path),
  ]);
  const vehicle = mission.vehicles.find((v) => v.id === report.mission_vehicle_id) ?? null;
  const buffer = await renderToBuffer(
    <DeliveryReportDocument company={company} report={report} mission={mission} vehicle={vehicle} urls={urls} />,
  );
  const fileName = `pv-${report.kind}-mission-${mission.number}${vehicle?.plate ? `-${vehicle.plate}` : ""}`.replace(/[^\w-]+/g, "-");
  const disposition = request.nextUrl.searchParams.get("download") ? "attachment" : "inline";
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${fileName}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
