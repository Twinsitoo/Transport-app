import { ArrowLeft, CarFront, ExternalLink, MapPin, Phone, UserRound, Zap } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CopyLinkButton } from "@/components/data/copy-button";
import { CardSkeleton, GlassCard, GlassCardHeader, PageHeader, StatusBadge } from "@/components/glass";
import { MissionsMapLazy } from "@/components/map/missions-map-lazy";
import { AssignPanel } from "@/components/transport/assign-panel";
import { isLate } from "@/components/transport/mission-card";
import { MissionReports } from "@/components/transport/mission-reports";
import { StatusStepper } from "@/components/transport/status-stepper";
import { LinkedInvoices } from "@/components/billing/linked-invoice";
import { requireRoute } from "@/lib/auth/session";
import { listInvoices } from "@/lib/data/billing";
import { listMissionReports } from "@/lib/data/driver";
import { getMission, getTransportLookups } from "@/lib/data/transport";
import { formatDateTime, formatEuro } from "@/lib/format";
import { TRANSPORT_TYPE_LABELS } from "@/lib/pricing";
import { MISSION_STATUS } from "@/lib/status";

export const metadata = { title: "Mission" };

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

function Stop({
  kind,
  address,
  contact,
  phone,
  planned,
  actual,
}: {
  kind: "Enlèvement" | "Livraison";
  address: string;
  contact?: string | null;
  phone?: string | null;
  planned: string | null;
  actual: string | null;
}) {
  return (
    <div className="flex gap-3">
      <span
        className={
          kind === "Enlèvement"
            ? "mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-transport/15 text-transport ring-1 ring-transport/30"
            : "mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-success/15 text-success ring-1 ring-success/30"
        }
      >
        <MapPin className="size-4" />
      </span>
      <div className="min-w-0 text-sm">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{kind}</p>
        <p className="mt-0.5 font-medium">{address}</p>
        <p className="mt-1 text-muted-foreground">
          Prévu : {formatDateTime(planned)}
          {actual && <span className="text-success"> · réalisé {formatDateTime(actual)}</span>}
        </p>
        {(contact || phone) && (
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-muted-foreground">
            {contact && (
              <span className="inline-flex items-center gap-1">
                <UserRound className="size-3.5" /> {contact}
              </span>
            )}
            {phone && (
              <a href={`tel:${phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 hover:text-foreground">
                <Phone className="size-3.5" /> {phone}
              </a>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

async function MissionDetailView({ params }: { params: Promise<{ id: string }> }) {
  await requireRoute("/transport/missions");
  const { id } = await params;
  const [m, lookups, allInvoices, reports] = await Promise.all([
    getMission(id),
    getTransportLookups(),
    listInvoices(),
    listMissionReports(id),
  ]);
  if (!m) notFound();

  const late = isLate(m);
  const mapMission =
    m.pickup_lat !== null && m.delivery_lat !== null
      ? [
          {
            id: m.id,
            number: m.number,
            status: m.status,
            from: { city: m.pickup_city ?? "", lat: m.pickup_lat, lng: m.pickup_lng! },
            to: { city: m.delivery_city ?? "", lat: m.delivery_lat, lng: m.delivery_lng! },
            position: m.current_lat !== null && m.current_lng !== null ? { lat: m.current_lat, lng: m.current_lng } : null,
            driver: m.driver_name,
            client: m.client_name,
            eta: m.planned_delivery_at,
            late,
          },
        ]
      : [];

  return (
    <>
      <Link href="/transport/missions" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Missions
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            Mission #{m.number}
            <StatusBadge map={MISSION_STATUS} status={m.status} pulse={m.status === "en_transit"} className="text-sm" />
            {m.is_urgent && (
              <span className="inline-flex items-center gap-1 rounded-full bg-vo/15 px-2 py-0.5 text-xs font-semibold text-vo">
                <Zap className="size-3.5" /> Urgent
              </span>
            )}
            {late && <span className="rounded-full bg-danger/15 px-2 py-0.5 text-xs font-semibold text-danger">En retard</span>}
          </span>
        }
        description={`${m.pickup_city ?? "—"} → ${m.delivery_city ?? "—"} · ${m.client_name ?? "sans client"}`}
        actions={
          <>
            <CopyLinkButton path={`/suivi/${m.tracking_token}`} label="Lien de suivi client" />
            <Link
              href={`/suivi/${m.tracking_token}`}
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <ExternalLink className="size-4" /> Aperçu
            </Link>
          </>
        }
      />

      <GlassCard className="mb-4">
        <StatusStepper missionId={m.id} status={m.status} />
      </GlassCard>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <GlassCard>
            <GlassCardHeader title="Trajet" description={m.distance_km ? `${Math.round(m.distance_km)} km` : undefined} />
            <div className="space-y-4">
              <Stop
                kind="Enlèvement"
                address={m.pickup_address}
                contact={m.pickup_contact}
                phone={m.pickup_phone}
                planned={m.planned_pickup_at}
                actual={m.picked_up_at}
              />
              <Stop
                kind="Livraison"
                address={m.delivery_address}
                contact={m.delivery_contact}
                phone={m.delivery_phone}
                planned={m.planned_delivery_at}
                actual={m.delivered_at}
              />
            </div>
            {mapMission.length > 0 && (
              <div className="mt-4 h-64">
                <MissionsMapLazy missions={mapMission} />
              </div>
            )}
          </GlassCard>

          <GlassCard>
            <GlassCardHeader title={`Véhicules transportés (${m.vehicles.length})`} />
            <ul className="divide-y divide-border">
              {m.vehicles.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="flex items-center gap-2.5">
                    <CarFront className="size-4 text-muted-foreground" />
                    <span className="font-medium">
                      {v.make} {v.model}
                    </span>
                    {!v.is_rolling && <span className="rounded-full bg-vo/15 px-1.5 text-[11px] text-vo">non roulant</span>}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">{v.plate ?? "—"}</span>
                </li>
              ))}
            </ul>
          </GlassCard>

          <GlassCard>
            <GlassCardHeader title={`PV d’enlèvement et de livraison (${reports.length})`} description="État des lieux, photos et signature du client" />
            <MissionReports mission={m} reports={reports} />
          </GlassCard>
        </div>

        <div className="space-y-4">
          <GlassCard accent="transport">
            <GlassCardHeader title="Affectation" description="Chauffeur, porteur et créneau" />
            <AssignPanel
              missionId={m.id}
              transportType={m.transport_type}
              vehiclesCount={m.vehicles.length}
              initial={{
                driverId: m.driver_id,
                truckId: m.truck_id,
                pickupAt: m.planned_pickup_at,
                deliveryAt: m.planned_delivery_at,
              }}
              drivers={lookups.drivers.filter((d) => d.status === "actif").map((d) => ({ id: d.id, label: d.full_name }))}
              trucks={lookups.trucks.map((t) => ({ id: t.id, label: t.name, sub: t.plate, capacity: t.capacity }))}
            />
          </GlassCard>

          <GlassCard>
            <GlassCardHeader title="Facturation" description="Facture créée automatiquement à la livraison" />
            <LinkedInvoices invoices={allInvoices.filter((i) => i.mission_id === m.id)} />
          </GlassCard>

          <GlassCard>
            <GlassCardHeader title="Informations" />
            <dl className="divide-y divide-border">
              <Info label="Client">{m.client?.display_name ?? "—"}</Info>
              {m.client?.phone && (
                <Info label="Téléphone client">
                  <a href={`tel:${m.client.phone.replace(/\s/g, "")}`} className="hover:underline">
                    {m.client.phone}
                  </a>
                </Info>
              )}
              <Info label="Type">{TRANSPORT_TYPE_LABELS[m.transport_type]}</Info>
              <Info label="Prix HT">{formatEuro(m.price_ht, true)}</Info>
              <Info label="Prix TTC">{m.price_ht !== null ? formatEuro(m.price_ht * 1.2, true) : "—"}</Info>
              <Info label="Créée le">{formatDateTime(m.created_at)}</Info>
            </dl>
          </GlassCard>
        </div>
      </div>
    </>
  );
}

export default function MissionPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<CardSkeleton className="min-h-[480px]" />}>
      <MissionDetailView params={params} />
    </Suspense>
  );
}
