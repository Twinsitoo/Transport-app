import { CarFront, ChevronRight, Clock, Zap } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/glass";
import type { MissionRow } from "@/lib/data/transport";
import { formatTime, formatWeekday } from "@/lib/format";
import { MISSION_STATUS } from "@/lib/status";
import { cn } from "@/lib/utils";

const NEXT_STEP: Partial<Record<MissionRow["status"], string>> = {
  confirmee: "Enlèvement à faire",
  planifiee: "Enlèvement à faire",
  enlevee: "Départ vers la livraison",
  en_transit: "Livraison à faire",
  livree: "Livrée",
  facturee: "Livrée",
};

/** Carte de mission tactile (grande zone cliquable). */
export function DriverMissionCard({ m, showDay, showDriver }: { m: MissionRow; showDay?: boolean; showDriver?: boolean }) {
  const started = m.status === "enlevee" || m.status === "en_transit";
  const done = m.status === "livree" || m.status === "facturee";
  return (
    <Link
      href={`/chauffeur/missions/${m.id}`}
      className={cn(
        "glass glass-highlight block rounded-2xl p-4 transition-transform active:scale-[0.99]",
        started && "ring-1 ring-transport/40",
        done && "opacity-80",
      )}
    >
      <div className="flex items-center gap-2">
        <span className="font-mono text-xs text-muted-foreground">#{m.number}</span>
        <StatusBadge map={MISSION_STATUS} status={m.status} pulse={m.status === "en_transit"} />
        {m.is_urgent && (
          <span className="inline-flex items-center gap-0.5 rounded-full bg-vo/15 px-1.5 py-0.5 text-[11px] font-semibold text-vo">
            <Zap className="size-3" /> Urgent
          </span>
        )}
        <ChevronRight className="ml-auto size-4 text-muted-foreground" />
      </div>

      <div className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
        <span className="mt-1.5 size-2.5 rounded-full bg-transport ring-4 ring-transport/15" />
        <div className="min-w-0">
          <p className="truncate font-medium">{m.pickup_city ?? m.pickup_address}</p>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="size-3" />
            {showDay && `${formatWeekday(m.planned_pickup_at)} · `}
            {formatTime(m.planned_pickup_at)}
          </p>
        </div>
        <span className="mt-1.5 size-2.5 rounded-full bg-success ring-4 ring-success/15" />
        <div className="min-w-0">
          <p className="truncate font-medium">{m.delivery_city ?? m.delivery_address}</p>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="size-3" />
            {showDay && `${formatWeekday(m.planned_delivery_at)} · `}
            {formatTime(m.planned_delivery_at)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3 text-xs">
        <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
          <CarFront className="size-3.5 shrink-0" />
          <span className="truncate">
            {m.vehicles_count} véh. · {m.vehicles_label}
            {showDriver && m.driver_name && ` · ${m.driver_name}`}
          </span>
        </span>
        <span className={cn("shrink-0 font-semibold", done ? "text-success" : "text-transport")}>{NEXT_STEP[m.status]}</span>
      </div>
    </Link>
  );
}
