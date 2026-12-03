import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/glass";
import { DriverHeader } from "@/components/driver/driver-header";
import { getLogContext, getTicket, getTrip, vehicleHistory } from "@/lib/data/trips";
import { isDemoMode } from "@/lib/demo/store";
import { shortDate, todayKey } from "@/lib/trips/format";
import { TicketScanner } from "./ticket-scanner";
import { TicketEditForm } from "./trip-actions";
import { TripDetail } from "./trip-detail";
import { TripForm } from "./trip-form";

/**
 * Écrans du journal, communs au patron (bureau, /trajets) et aux conducteurs
 * (mobile, /chauffeur/trajets). Seul le cadre change.
 */
export type Variant = "admin" | "driver";

export const tripBase = (v: Variant) => (v === "admin" ? "/trajets" : "/chauffeur/trajets");
const listHref = (v: Variant, month?: string) =>
  v === "admin" ? `/trajets${month ? `?mois=${month}` : ""}` : `/chauffeur${month ? `?mois=${month}` : ""}`;

async function Frame({
  variant,
  title,
  back,
  backLabel,
  children,
}: {
  variant: Variant;
  title: string;
  back: string;
  backLabel: string;
  children: React.ReactNode;
}) {
  if (variant === "driver") {
    const ctx = await getLogContext();
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-3 pb-10">
        <DriverHeader user={ctx.user} title={title} back={back} />
        {children}
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-4xl">
      <Link href={back} className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> {backLabel}
      </Link>
      <PageHeader title={title} />
      {children}
    </div>
  );
}

export async function NewTripScreen({ variant, driverId }: { variant: Variant; driverId?: string }) {
  await connection();
  const [ctx, vehicles] = await Promise.all([getLogContext(), vehicleHistory()]);
  return (
    <Frame
      variant={variant}
      title="Nouveau trajet"
      back={variant === "admin" && driverId ? `/trajets?conducteur=${driverId}` : listHref(variant)}
      backLabel="Journal des trajets"
    >
      <TripForm
        drivers={ctx.drivers}
        isBoss={ctx.isBoss}
        defaultDriverId={
          ctx.isBoss
            ? (ctx.drivers.find((d) => d.id === driverId)?.id ?? (ctx.drivers.length === 1 ? ctx.drivers[0].id : null))
            : ctx.myDriverId
        }
        vehicles={vehicles}
        today={todayKey(new Date())}
        base={tripBase(variant)}
      />
    </Frame>
  );
}

export async function TripScreen({ variant, id }: { variant: Variant; id: string }) {
  const trip = await getTrip(id);
  if (!trip) notFound();
  const back =
    variant === "admin"
      ? `/trajets?conducteur=${trip.driver_id}&mois=${trip.start_date.slice(0, 7)}`
      : listHref(variant, trip.start_date.slice(0, 7));
  return (
    <Frame variant={variant} title={`Trajet du ${shortDate(trip.start_date)}`} back={back} backLabel="Journal des trajets">
      <TripDetail trip={trip} base={tripBase(variant)} back={back} />
    </Frame>
  );
}

export async function EditTripScreen({ variant, id }: { variant: Variant; id: string }) {
  await connection();
  const [ctx, trip, vehicles] = await Promise.all([getLogContext(), getTrip(id), vehicleHistory()]);
  if (!trip) notFound();
  const back = `${tripBase(variant)}/${id}`;
  return (
    <Frame
      variant={variant}
      title={trip.completed_at === null ? "Compléter le trajet" : "Modifier le trajet"}
      back={back}
      backLabel="Retour au trajet"
    >
      <TripForm
        drivers={ctx.drivers}
        isBoss={ctx.isBoss}
        defaultDriverId={trip.driver_id}
        vehicles={vehicles}
        today={todayKey(new Date())}
        trip={trip}
        base={tripBase(variant)}
      />
    </Frame>
  );
}

export async function ScanTicketScreen({ variant, id }: { variant: Variant; id: string }) {
  const [ctx, trip] = await Promise.all([getLogContext(), getTrip(id)]);
  if (!trip) notFound();
  const back = `${tripBase(variant)}/${id}`;
  return (
    <Frame variant={variant} title="Scanner un ticket" back={back} backLabel="Retour au trajet">
      <div className="mx-auto w-full max-w-xl">
        <TicketScanner
          trip={{
            id: trip.id,
            driver_id: trip.driver_id,
            driver_name: trip.driver_name,
            start_date: trip.start_date,
            label: `${shortDate(trip.start_date)} · ${trip.departure} → ${trip.destination} · ${trip.vehicle_plate}`,
          }}
          companyId={ctx.user.companyId}
          demo={isDemoMode}
          back={back}
        />
      </div>
    </Frame>
  );
}

export async function EditTicketScreen({ variant, id, ticketId }: { variant: Variant; id: string; ticketId: string }) {
  const found = await getTicket(ticketId);
  if (!found || found.trip.id !== id) notFound();
  const back = `${tripBase(variant)}/${id}`;
  return (
    <Frame variant={variant} title="Modifier le ticket" back={back} backLabel="Retour au trajet">
      <div className="mx-auto grid w-full max-w-3xl gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <a href={`/api/pdf/ticket/${ticketId}`} target="_blank" rel="noreferrer" className="block rounded-2xl bg-white p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- image protégée servie par l'API */}
          <img src={`/api/tickets/${ticketId}/image`} alt="Scan du ticket" className="mx-auto max-h-[60dvh] w-auto" />
        </a>
        <TicketEditForm ticket={found.ticket} back={back} />
      </div>
    </Frame>
  );
}
