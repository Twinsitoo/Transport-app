import { CalendarClock, CarFront, TriangleAlert, UserRound, Zap } from "lucide-react";
import type { MissionRow } from "@/lib/data/transport";
import { formatEuro, formatTime, formatWeekday } from "@/lib/format";
import { cn } from "@/lib/utils";

const ACTIVE = new Set(["confirmee", "planifiee", "enlevee", "en_transit"]);

export function isLate(m: Pick<MissionRow, "status" | "planned_delivery_at">, now = Date.now()) {
  return ACTIVE.has(m.status) && !!m.planned_delivery_at && new Date(m.planned_delivery_at).getTime() < now;
}

/** Carte de mission (kanban, calendrier). */
export function MissionCard({ m, compact = false, dragging = false }: { m: MissionRow; compact?: boolean; dragging?: boolean }) {
  const late = isLate(m);
  return (
    <div
      className={cn(
        "glass rounded-xl p-3 text-left transition-shadow",
        dragging && "rotate-1 shadow-2xl ring-2 ring-transport/50",
        late && "ring-1 ring-danger/40",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold text-muted-foreground tabular-nums">#{m.number}</p>
        <div className="flex gap-1">
          {m.is_urgent && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-vo/15 px-1.5 py-0.5 text-[10px] font-semibold text-vo">
              <Zap className="size-3" /> Urgent
            </span>
          )}
          {late && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-danger/15 px-1.5 py-0.5 text-[10px] font-semibold text-danger">
              <TriangleAlert className="size-3" /> Retard
            </span>
          )}
        </div>
      </div>
      <p className="mt-1 text-sm leading-snug font-semibold">
        {m.pickup_city ?? "—"} <span className="text-muted-foreground">→</span> {m.delivery_city ?? "—"}
      </p>
      {m.client_name && <p className="truncate text-xs text-muted-foreground">{m.client_name}</p>}
      {!compact && (
        <div className="mt-2.5 space-y-1 text-xs text-muted-foreground">
          <p className="flex items-center gap-1.5">
            <CalendarClock className="size-3.5 shrink-0" />
            {m.planned_pickup_at ? `${formatWeekday(m.planned_pickup_at)} · ${formatTime(m.planned_pickup_at)}` : "Date à fixer"}
          </p>
          <p className="flex items-center gap-1.5 truncate">
            <CarFront className="size-3.5 shrink-0" />
            <span className="truncate">{m.vehicles_label}</span>
          </p>
        </div>
      )}
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/60 pt-2">
        <span className="flex min-w-0 items-center gap-1.5 text-xs">
          {m.driver_name ? (
            <>
              <span className="size-2 shrink-0 rounded-full" style={{ background: m.driver_color ?? "var(--transport)" }} />
              <span className="truncate">{m.driver_name}</span>
            </>
          ) : (
            <span className="flex items-center gap-1 text-muted-foreground">
              <UserRound className="size-3.5" /> Non affectée
            </span>
          )}
        </span>
        <span className="shrink-0 text-xs font-semibold tabular-nums">{formatEuro(m.price_ht)}</span>
      </div>
    </div>
  );
}
