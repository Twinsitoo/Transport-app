"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { MissionRow } from "@/lib/data/transport";
import { formatTime, formatWeekday, parisDayKey } from "@/lib/format";
import { MISSION_STATUS } from "@/lib/status";
import { cn } from "@/lib/utils";
import { isLate } from "./mission-card";

const DAY = 86_400_000;

/** Lundi (00:00 UTC) de la semaine contenant la date. */
function mondayOf(d: Date) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const wd = (x.getUTCDay() + 6) % 7;
  return new Date(x.getTime() - wd * DAY);
}

/** Calendrier hebdomadaire : missions positionnées sur leur jour d'enlèvement. */
export function MissionCalendar({ missions }: { missions: MissionRow[] }) {
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const todayKey = parisDayKey(new Date());

  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = new Date(weekStart.getTime() + i * DAY + 12 * 3_600_000); // midi : évite les bascules de fuseau
        return { key: parisDayKey(d)!, date: d };
      }),
    [weekStart],
  );

  const byDay = useMemo(() => {
    const map = new Map<string, MissionRow[]>();
    for (const m of missions) {
      if (!m.planned_pickup_at || m.status === "annulee") continue;
      const k = parisDayKey(m.planned_pickup_at)!;
      map.set(k, [...(map.get(k) ?? []), m]);
    }
    for (const list of map.values()) list.sort((a, b) => a.planned_pickup_at!.localeCompare(b.planned_pickup_at!));
    return map;
  }, [missions]);

  const unscheduled = missions.filter((m) => !m.planned_pickup_at && !["annulee", "facturee", "livree"].includes(m.status));
  const end = new Date(weekStart.getTime() + 6 * DAY);
  const label = `${formatWeekday(weekStart)} – ${formatWeekday(end)}`;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Semaine précédente"
            onClick={() => setWeekStart((w) => new Date(w.getTime() - 7 * DAY))}
            className="grid size-9 place-items-center rounded-xl border border-border hover:bg-accent"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setWeekStart(mondayOf(new Date()))}
            className="h-9 rounded-xl border border-border px-3 text-sm font-medium hover:bg-accent"
          >
            Cette semaine
          </button>
          <button
            type="button"
            aria-label="Semaine suivante"
            onClick={() => setWeekStart((w) => new Date(w.getTime() + 7 * DAY))}
            className="grid size-9 place-items-center rounded-xl border border-border hover:bg-accent"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
        <p className="text-sm font-semibold capitalize">{label}</p>
      </div>

      <div className="grid gap-2 md:grid-cols-7">
        {days.map(({ key, date }) => {
          const list = byDay.get(key) ?? [];
          const isToday = key === todayKey;
          return (
            <section
              key={key}
              className={cn(
                "flex min-h-28 flex-col rounded-xl bg-foreground/[0.025] p-2 ring-1 ring-border/60 md:min-h-[420px]",
                isToday && "bg-transport/[0.06] ring-transport/40",
              )}
            >
              <h3 className={cn("mb-2 px-1 text-xs font-semibold capitalize", isToday ? "text-transport" : "text-muted-foreground")}>
                {formatWeekday(date)}
                {list.length > 0 && <span className="ml-1 font-normal">· {list.length}</span>}
              </h3>
              <ul className="flex flex-col gap-1.5">
                {list.map((m) => (
                  <li key={m.id}>
                    <Link
                      href={`/transport/missions/${m.id}`}
                      className={cn(
                        "block rounded-lg border-l-[3px] bg-background/40 px-2 py-1.5 text-xs transition-colors hover:bg-accent",
                        isLate(m) && "ring-1 ring-danger/40",
                      )}
                      style={{ borderLeftColor: m.driver_color ?? "var(--muted-foreground)" }}
                      title={`${MISSION_STATUS[m.status].label} · ${m.driver_name ?? "non affectée"}`}
                    >
                      <span className="font-semibold tabular-nums">{formatTime(m.planned_pickup_at)}</span>
                      <span className="text-muted-foreground"> · #{m.number}</span>
                      <span className="block truncate">
                        {m.pickup_city} → {m.delivery_city}
                      </span>
                      <span className="block truncate text-muted-foreground">{m.driver_name ?? "Non affectée"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {unscheduled.length > 0 && (
        <div className="mt-4 rounded-xl bg-vo/[0.07] p-3 ring-1 ring-vo/20">
          <p className="mb-2 text-xs font-semibold text-vo">Sans date d&apos;enlèvement ({unscheduled.length})</p>
          <div className="flex flex-wrap gap-2">
            {unscheduled.map((m) => (
              <Link
                key={m.id}
                href={`/transport/missions/${m.id}`}
                className="rounded-lg bg-background/40 px-2 py-1 text-xs hover:bg-accent"
              >
                #{m.number} {m.pickup_city} → {m.delivery_city}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
