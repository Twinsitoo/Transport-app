"use client";

import { Check, ChevronRight, Loader2, XCircle } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MISSION_STATUS, type MissionStatus } from "@/lib/status";
import { updateMissionStatus } from "@/lib/transport/actions";
import { cn } from "@/lib/utils";
import { BOARD_COLUMNS } from "./mission-board";

/** Étapes de la mission + passage à l'étape suivante. */
export function StatusStepper({ missionId, status }: { missionId: string; status: MissionStatus }) {
  const [pending, start] = useTransition();
  const idx = BOARD_COLUMNS.indexOf(status);
  const next = idx >= 0 && idx < BOARD_COLUMNS.length - 2 ? BOARD_COLUMNS[idx + 1] : null; // « Facturée » est automatique
  const cancelled = status === "annulee";

  const go = (to: MissionStatus) =>
    start(async () => {
      const res = await updateMissionStatus(missionId, to);
      if (res.ok) toast.success(`Mission : ${MISSION_STATUS[to].label}`);
      else toast.error("Changement impossible", { description: res.error });
    });

  return (
    <div>
      <ol className="flex items-center gap-1 overflow-x-auto pb-1">
        {BOARD_COLUMNS.map((s, i) => {
          const done = !cancelled && i < idx;
          const current = !cancelled && i === idx;
          return (
            <li key={s} className="flex shrink-0 items-center gap-1">
              <span
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1",
                  done && "bg-success/12 text-success ring-success/30",
                  current && "bg-transport/15 text-transport ring-transport/40",
                  !done && !current && "text-muted-foreground ring-border",
                )}
              >
                {done ? <Check className="size-3.5" /> : <span className="tabular-nums">{i + 1}</span>}
                {MISSION_STATUS[s].label}
              </span>
              {i < BOARD_COLUMNS.length - 1 && <ChevronRight className="size-3.5 text-muted-foreground/50" />}
            </li>
          );
        })}
      </ol>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {cancelled ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-sm text-danger">
              <XCircle className="size-4" /> Mission annulée
            </span>
            <Button variant="outline" size="sm" className="rounded-lg" disabled={pending} onClick={() => go("confirmee")}>
              Réactiver
            </Button>
          </>
        ) : (
          <>
            {next && (
              <Button size="sm" className="rounded-lg" disabled={pending} onClick={() => go(next)}>
                {pending ? <Loader2 className="animate-spin" /> : <ChevronRight />}
                Passer à « {MISSION_STATUS[next].label} »
              </Button>
            )}
            {idx > 0 && idx < BOARD_COLUMNS.length - 1 && (
              <Button
                variant="ghost"
                size="sm"
                className="rounded-lg"
                disabled={pending}
                onClick={() => go(BOARD_COLUMNS[idx - 1])}
              >
                Revenir à « {MISSION_STATUS[BOARD_COLUMNS[idx - 1]].label} »
              </Button>
            )}
            {!["livree", "facturee"].includes(status) && (
              <Button
                variant="destructive"
                size="sm"
                className="ml-auto rounded-lg"
                disabled={pending}
                onClick={() => {
                  if (window.confirm("Annuler cette mission ? Le client sera notifié si l'automatisation est active.")) go("annulee");
                }}
              >
                Annuler la mission
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
