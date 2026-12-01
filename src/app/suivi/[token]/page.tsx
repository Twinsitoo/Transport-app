import { Check, CircleDot, Phone, Truck } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GlassCard, Shimmer } from "@/components/glass";
import { Brand } from "@/components/layout/brand";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { MissionsMapLazy } from "@/components/map/missions-map-lazy";
import { AutoRefresh } from "@/components/transport/auto-refresh";
import { getTrackingView } from "@/lib/data/transport";
import { formatDateTime } from "@/lib/format";
import type { MissionStatus } from "@/lib/status";
import { cn } from "@/lib/utils";

export const metadata = { title: "Suivi de votre transport", robots: { index: false } };

const STEPS: { key: MissionStatus[]; label: string }[] = [
  { key: ["confirmee"], label: "Commande confirmée" },
  { key: ["planifiee"], label: "Transport planifié" },
  { key: ["enlevee"], label: "Véhicule pris en charge" },
  { key: ["en_transit"], label: "En route" },
  { key: ["livree", "facturee"], label: "Livré" },
];

async function Tracking({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = await getTrackingView(token);
  if (!t) notFound();

  const current = STEPS.findIndex((s) => s.key.includes(t.status));
  const cancelled = t.status === "annulee";
  const delivered = t.status === "livree" || t.status === "facturee";
  const map =
    t.pickup_lat !== null && t.delivery_lat !== null
      ? [
          {
            id: "suivi",
            number: t.number,
            status: t.status,
            from: { city: t.pickup_city ?? "", lat: t.pickup_lat, lng: t.pickup_lng! },
            to: { city: t.delivery_city ?? "", lat: t.delivery_lat, lng: t.delivery_lng! },
            position:
              t.status === "en_transit" || t.status === "enlevee"
                ? t.current_lat !== null && t.current_lng !== null
                  ? { lat: t.current_lat, lng: t.current_lng }
                  : null
                : null,
            driver: null,
            client: null,
            eta: t.planned_delivery_at,
            late: false,
          },
        ]
      : [];

  return (
    <>
      {!delivered && !cancelled && <AutoRefresh seconds={30} />}
      <GlassCard className="p-6">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Transport n° {t.number}</p>
        <h1 className="mt-1 text-2xl font-bold">
          {t.pickup_city} <span className="text-muted-foreground">→</span> {t.delivery_city}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t.vehicles.map((v) => `${v.make} ${v.model ?? ""}`.trim()).join(", ")}
        </p>

        {cancelled ? (
          <p className="mt-6 rounded-xl bg-danger/10 p-4 text-sm text-danger ring-1 ring-danger/25">
            Ce transport a été annulé. Contactez-nous pour plus d&apos;informations.
          </p>
        ) : (
          <ol className="mt-6 space-y-0">
            {STEPS.map((s, i) => {
              const done = i < current || (i === current && delivered);
              const active = i === current && !delivered;
              return (
                <li key={s.label} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < STEPS.length - 1 && (
                    <span className={cn("absolute top-7 left-[13px] h-[calc(100%-20px)] w-0.5", done ? "bg-success" : "bg-border")} />
                  )}
                  <span
                    className={cn(
                      "relative grid size-7 shrink-0 place-items-center rounded-full ring-1",
                      done && "bg-success text-white ring-success",
                      active && "bg-transport/20 text-transport ring-transport",
                      !done && !active && "bg-foreground/5 text-muted-foreground ring-border",
                    )}
                  >
                    {done ? <Check className="size-4" /> : active ? <CircleDot className="size-4 animate-pulse" /> : null}
                  </span>
                  <div className="pt-0.5">
                    <p className={cn("text-sm font-medium", !done && !active && "text-muted-foreground")}>{s.label}</p>
                    {active && <p className="text-xs text-transport">Étape en cours · mise à jour {formatDateTime(t.status_changed_at)}</p>}
                    {s.key.includes("enlevee") && t.picked_up_at && <p className="text-xs text-muted-foreground">{formatDateTime(t.picked_up_at)}</p>}
                    {s.key.includes("livree") && t.delivered_at && <p className="text-xs text-muted-foreground">{formatDateTime(t.delivered_at)}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {!delivered && !cancelled && t.planned_delivery_at && (
          <div className="mt-6 flex items-center gap-3 rounded-xl bg-transport/10 p-4 ring-1 ring-transport/25">
            <Truck className="size-5 text-transport" />
            <div className="text-sm">
              <p className="text-muted-foreground">Livraison prévue</p>
              <p className="font-semibold">{formatDateTime(t.planned_delivery_at)}</p>
            </div>
          </div>
        )}
      </GlassCard>

      {map.length > 0 && (
        <GlassCard className="mt-4 p-3">
          <div className="h-72">
            <MissionsMapLazy missions={map} />
          </div>
        </GlassCard>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Une question ? {t.company_name}
        {t.company_phone && (
          <>
            {" · "}
            <a href={`tel:${t.company_phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 font-medium text-foreground hover:underline">
              <Phone className="size-3.5" /> {t.company_phone}
            </a>
          </>
        )}
      </p>
    </>
  );
}

/** Page publique de suivi (lien envoyé au client, sans connexion). */
export default function TrackingPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-6 sm:py-10">
      <header className="mb-6 flex items-center justify-between">
        <Brand />
        <ThemeToggle />
      </header>
      <Suspense
        fallback={
          <GlassCard className="p-6">
            <Shimmer className="h-4 w-32" />
            <Shimmer className="mt-3 h-7 w-64" />
            <Shimmer className="mt-8 h-48 w-full" />
          </GlassCard>
        }
      >
        <Tracking params={params} />
      </Suspense>
    </div>
  );
}
