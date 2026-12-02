import { notFound, redirect } from "next/navigation";
import { DriverHeader } from "@/components/driver/driver-header";
import { PvWizard } from "@/components/driver/pv-wizard";
import { getDriverContext, getDriverMission, listMissionReports } from "@/lib/data/driver";
import type { ReportKind } from "@/lib/data/types";
import { isDemoMode } from "@/lib/demo/store";
import { REPORT_KIND_LABELS } from "@/lib/driver/labels";

export const metadata = { title: "PV" };

const ALLOWED: Record<ReportKind, string[]> = {
  enlevement: ["confirmee", "planifiee"],
  livraison: ["enlevee", "en_transit"],
};

export default async function PvPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string; vehicule?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const kind: ReportKind = sp.type === "enlevement" ? "enlevement" : "livraison";
  const ctx = await getDriverContext();
  const m = await getDriverMission(id);
  if (!m) notFound();

  const back = `/chauffeur/missions/${m.id}`;
  const vehicle = sp.vehicule ? m.vehicles.find((v) => v.id === sp.vehicule) : null;
  if ((m.vehicles.length > 0 && !vehicle) || !ALLOWED[kind].includes(m.status)) redirect(back);
  const reports = await listMissionReports(m.id);
  if (reports.some((r) => r.kind === kind && r.mission_vehicle_id === (vehicle?.id ?? null))) redirect(back);

  const signer =
    kind === "livraison" ? (m.delivery_contact ?? m.client?.display_name ?? "") : (m.pickup_contact ?? "");

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-3 pb-6">
      <DriverHeader user={ctx.user} title={REPORT_KIND_LABELS[kind]} back={back} />
      <PvWizard
        missionId={m.id}
        missionNumber={m.number}
        kind={kind}
        vehicleId={vehicle?.id ?? null}
        vehicleLabel={vehicle ? `${vehicle.make} ${vehicle.model ?? ""} · ${vehicle.plate ?? "sans plaque"}` : "Véhicule"}
        companyId={ctx.user.companyId}
        demo={isDemoMode}
        defaultSigner={signer}
      />
    </div>
  );
}
