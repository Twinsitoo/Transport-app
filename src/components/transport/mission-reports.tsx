import { FileText, Smartphone, TriangleAlert } from "lucide-react";
import { reportAssetUrls } from "@/lib/data/driver";
import type { MissionDetail } from "@/lib/data/transport";
import type { DeliveryReport } from "@/lib/data/types";
import { PHOTO_SLOTS, REPORT_KIND_LABELS } from "@/lib/driver/labels";
import { formatDateTime, formatNumber } from "@/lib/format";

/** PV réalisés par le chauffeur (vignettes, dommages, lien PDF). */
export async function MissionReports({ mission, reports }: { mission: MissionDetail; reports: DeliveryReport[] }) {
  if (reports.length === 0) {
    return (
      <div className="flex gap-3 text-sm text-muted-foreground">
        <Smartphone className="size-5 shrink-0" />
        <p>
          Le chauffeur réalise les PV depuis son espace mobile (photos des 4 faces, compteur, dommages, signature). Ils
          apparaîtront ici avec leur PDF.
        </p>
      </div>
    );
  }
  const urls = await reportAssetUrls(reports.flatMap((r) => PHOTO_SLOTS.slice(0, 4).map((s) => r.photos[s.id])));
  return (
    <ul className="space-y-3">
      {reports.map((r) => {
        const v = mission.vehicles.find((x) => x.id === r.mission_vehicle_id);
        const serious = r.damages.filter((d) => d.severity === "importante").length;
        return (
          <li key={r.id} className="rounded-xl bg-foreground/[0.04] p-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="font-medium">{REPORT_KIND_LABELS[r.kind]}</span>
              {v && (
                <span className="text-muted-foreground">
                  {v.make} {v.model} · <span className="font-mono text-xs">{v.plate ?? "—"}</span>
                </span>
              )}
              <a
                href={`/api/pdf/pv/${r.id}`}
                target="_blank"
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-transport hover:bg-transport/10"
              >
                <FileText className="size-4" /> PDF
              </a>
            </div>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {PHOTO_SLOTS.slice(0, 4).map((s) => {
                const src = r.photos[s.id] ? urls.get(r.photos[s.id]!) : null;
                return src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={s.id} src={src} alt={s.label} className="aspect-[4/3] w-full rounded-md object-cover" />
                ) : (
                  <span key={s.id} className="aspect-[4/3] rounded-md bg-foreground/10" />
                );
              })}
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
              <span>Signé par {r.signer_name ?? "—"} le {formatDateTime(r.signed_at)}</span>
              <span>{formatNumber(r.odometer)} km</span>
              {r.damages.length === 0 ? (
                <span className="text-success">Aucun dommage</span>
              ) : (
                <span className={serious ? "inline-flex items-center gap-1 text-danger" : "text-vo"}>
                  {serious > 0 && <TriangleAlert className="size-3.5" />}
                  {r.damages.length} dommage{r.damages.length > 1 ? "s" : ""}
                </span>
              )}
              {r.remarks && <span className="text-vo">Réserves : {r.remarks}</span>}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
