import { CarFront, CheckCircle2, Clock, FileText, MapPin, Navigation, Phone, UserRound, Zap } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GlassCard, StatusBadge } from "@/components/glass";
import { DriverHeader } from "@/components/driver/driver-header";
import { PositionSharer, StartTransitButton } from "@/components/driver/transit-actions";
import { buttonVariants } from "@/components/ui/button";
import { getDriverContext, getDriverMission, listMissionReports } from "@/lib/data/driver";
import type { MissionDetail } from "@/lib/data/transport";
import type { DeliveryReport, ReportKind } from "@/lib/data/types";
import { REPORT_KIND_LABELS } from "@/lib/driver/labels";
import { formatDateTime, formatTime } from "@/lib/format";
import { TRANSPORT_TYPE_LABELS } from "@/lib/pricing";
import { MISSION_STATUS } from "@/lib/status";
import { cn } from "@/lib/utils";

export const metadata = { title: "Mission" };

const STEPS = [
  { label: "Enlèvement", done: ["enlevee", "en_transit", "livree", "facturee"] },
  { label: "Transport", done: ["en_transit", "livree", "facturee"] },
  { label: "Livraison", done: ["livree", "facturee"] },
];

function Progress({ status }: { status: MissionDetail["status"] }) {
  const current = STEPS.findIndex((s) => !s.done.includes(status));
  return (
    <ol className="grid grid-cols-3 gap-1.5">
      {STEPS.map((s, i) => {
        const done = s.done.includes(status);
        return (
          <li key={s.label}>
            <span
              className={cn(
                "block h-1.5 rounded-full",
                done ? "bg-success" : i === current ? "bg-transport animate-pulse" : "bg-foreground/10",
              )}
            />
            <span className={cn("mt-1.5 block text-[11px] font-medium", done ? "text-success" : i === current ? "text-foreground" : "text-muted-foreground")}>
              {s.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function navLinks(address: string, lat: number | null, lng: number | null) {
  const dest = lat !== null && lng !== null ? `${lat},${lng}` : address;
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}&travelmode=driving`,
    waze:
      lat !== null && lng !== null
        ? `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`
        : `https://waze.com/ul?q=${encodeURIComponent(address)}&navigate=yes`,
  };
}

function StopCard({
  kind,
  address,
  lat,
  lng,
  contact,
  phone,
  planned,
  actual,
  active,
}: {
  kind: ReportKind;
  address: string;
  lat: number | null;
  lng: number | null;
  contact: string | null;
  phone: string | null;
  planned: string | null;
  actual: string | null;
  active: boolean;
}) {
  const links = navLinks(address, lat, lng);
  const pickup = kind === "enlevement";
  return (
    <GlassCard className={cn("p-4", active && (pickup ? "ring-1 ring-transport/40" : "ring-1 ring-success/40"))}>
      <div className="flex gap-3">
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-full ring-1",
            pickup ? "bg-transport/15 text-transport ring-transport/30" : "bg-success/15 text-success ring-success/30",
          )}
        >
          <MapPin className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{pickup ? "Enlèvement" : "Livraison"}</p>
          <p className="mt-0.5 font-medium">{address}</p>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
            <Clock className="size-3.5" />
            {actual ? (
              <span className="text-success">Fait le {formatDateTime(actual)}</span>
            ) : (
              <>Prévu à {formatTime(planned)}</>
            )}
          </p>
          {contact && (
            <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
              <UserRound className="size-3.5" /> {contact}
            </p>
          )}
        </div>
      </div>
      {active && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          <a href={links.google} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-xl")}>
            <Navigation /> Maps
          </a>
          <a href={links.waze} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-xl")}>
            <Navigation /> Waze
          </a>
          {phone ? (
            <a href={`tel:${phone.replace(/\s/g, "")}`} className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-xl")}>
              <Phone /> Appeler
            </a>
          ) : (
            <span className={cn(buttonVariants({ variant: "outline" }), "pointer-events-none h-11 rounded-xl opacity-40")}>
              <Phone /> Appeler
            </span>
          )}
        </div>
      )}
    </GlassCard>
  );
}

function VehiclePvList({
  mission,
  reports,
  kind,
  enabled,
}: {
  mission: MissionDetail;
  reports: DeliveryReport[];
  kind: ReportKind;
  enabled: boolean;
}) {
  const vehicles = mission.vehicles.length ? mission.vehicles : [null];
  return (
    <ul className="space-y-2">
      {vehicles.map((v) => {
        const report = reports.find((r) => r.kind === kind && r.mission_vehicle_id === (v?.id ?? null));
        return (
          <li key={v?.id ?? "single"} className="flex items-center gap-3 rounded-xl bg-foreground/[0.04] p-3">
            <CarFront className="size-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{v ? `${v.make} ${v.model ?? ""}` : "Véhicule"}</p>
              <p className="font-mono text-xs text-muted-foreground">
                {v?.plate ?? "—"}
                {v && !v.is_rolling && <span className="ml-1.5 font-sans text-vo">non roulant</span>}
              </p>
            </div>
            {report ? (
              <a
                href={`/api/pdf/pv/${report.id}`}
                target="_blank"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-success hover:bg-success/10"
              >
                <CheckCircle2 className="size-4" /> PV
              </a>
            ) : enabled ? (
              <Link
                href={`/chauffeur/missions/${mission.id}/pv?type=${kind}${v ? `&vehicule=${v.id}` : ""}`}
                className={cn(buttonVariants(), "h-10 rounded-xl px-3.5")}
              >
                Faire le PV
              </Link>
            ) : (
              <span className="text-xs text-muted-foreground">À faire</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default async function DriverMissionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getDriverContext();
  const m = await getDriverMission(id);
  if (!m) notFound();
  const reports = await listMissionReports(m.id);

  const beforePickup = m.status === "confirmee" || m.status === "planifiee";
  const moving = m.status === "enlevee" || m.status === "en_transit";
  const done = m.status === "livree" || m.status === "facturee";

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-3 pb-10">
      <DriverHeader user={ctx.user} title={`Mission #${m.number}`} back="/chauffeur" />

      <GlassCard className="p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <StatusBadge map={MISSION_STATUS} status={m.status} pulse={m.status === "en_transit"} />
          {m.is_urgent && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-vo/15 px-1.5 py-0.5 text-[11px] font-semibold text-vo">
              <Zap className="size-3" /> Urgent
            </span>
          )}
          <span className="ml-auto text-xs text-muted-foreground">
            {TRANSPORT_TYPE_LABELS[m.transport_type]}
            {m.distance_km ? ` · ${Math.round(m.distance_km)} km` : ""}
          </span>
        </div>
        <Progress status={m.status} />
      </GlassCard>

      {m.status === "devis" || m.status === "annulee" ? (
        <GlassCard className="text-sm text-muted-foreground">Cette mission n&apos;est pas active.</GlassCard>
      ) : null}

      <StopCard
        kind="enlevement"
        address={m.pickup_address}
        lat={m.pickup_lat}
        lng={m.pickup_lng}
        contact={m.pickup_contact}
        phone={m.pickup_phone}
        planned={m.planned_pickup_at}
        actual={m.picked_up_at}
        active={beforePickup}
      />
      {(beforePickup || reports.some((r) => r.kind === "enlevement")) && (
        <div>
          <p className="mb-2 px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {REPORT_KIND_LABELS.enlevement}
          </p>
          <VehiclePvList mission={m} reports={reports} kind="enlevement" enabled={beforePickup} />
        </div>
      )}

      {m.status === "enlevee" && <StartTransitButton missionId={m.id} />}
      {moving && <PositionSharer missionId={m.id} />}

      <StopCard
        kind="livraison"
        address={m.delivery_address}
        lat={m.delivery_lat}
        lng={m.delivery_lng}
        contact={m.delivery_contact ?? m.client?.display_name ?? null}
        phone={m.delivery_phone ?? m.client?.phone ?? null}
        planned={m.planned_delivery_at}
        actual={m.delivered_at}
        active={moving}
      />
      {(moving || done) && (
        <div>
          <p className="mb-2 px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {REPORT_KIND_LABELS.livraison}
          </p>
          <VehiclePvList mission={m} reports={reports} kind="livraison" enabled={moving} />
        </div>
      )}

      {done && (
        <GlassCard className="flex items-center gap-3 p-4 text-sm">
          <CheckCircle2 className="size-6 shrink-0 text-success" />
          <p>Mission livrée. Les PV sont transmis à l&apos;exploitation et la facture est préparée automatiquement.</p>
        </GlassCard>
      )}

      {reports.length > 0 && (
        <GlassCard className="p-4">
          <p className="mb-2 text-sm font-semibold">Documents</p>
          <ul className="space-y-1">
            {reports.map((r) => {
              const v = m.vehicles.find((x) => x.id === r.mission_vehicle_id);
              return (
                <li key={r.id}>
                  <a
                    href={`/api/pdf/pv/${r.id}`}
                    target="_blank"
                    className="flex items-center gap-2 rounded-lg p-2 text-sm hover:bg-accent"
                  >
                    <FileText className="size-4 text-transport" />
                    <span className="min-w-0 flex-1 truncate">
                      {REPORT_KIND_LABELS[r.kind]}
                      {v ? ` · ${v.make} ${v.plate ?? ""}` : ""}
                    </span>
                    <span className="text-xs text-muted-foreground">{formatTime(r.signed_at)}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </GlassCard>
      )}

      {ctx.overview && m.driver_name && (
        <p className="text-center text-xs text-muted-foreground">Chauffeur affecté : {m.driver_name}</p>
      )}
    </div>
  );
}
