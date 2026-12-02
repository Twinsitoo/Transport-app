"use client";

import { Loader2, LocateFixed, Navigation } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { sharePosition, startTransit } from "@/lib/driver/actions";
import { cn } from "@/lib/utils";

/** Position actuelle (null si refusée ou indisponible, sans bloquer plus de 8 s). */
export function currentPosition(): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
    ),
  );
}

export function StartTransitButton({ missionId }: { missionId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      className="h-14 w-full rounded-2xl text-base"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await startTransit(missionId, await currentPosition());
          if (res.ok) toast.success("Bonne route ! Le client est prévenu.");
          else toast.error(res.error);
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <Navigation />} Je pars vers la livraison
    </Button>
  );
}

const SHARE_EVERY_MS = 2 * 60_000;

/** Partage de position pendant le transport (page de suivi du client), à l'initiative du chauffeur. */
export function PositionSharer({ missionId }: { missionId: string }) {
  const [on, setOn] = useState(false);
  const [last, setLast] = useState<string | null>(null);
  const lastSent = useRef(0);

  useEffect(() => {
    if (!on || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      async (p) => {
        if (Date.now() - lastSent.current < SHARE_EVERY_MS) return;
        lastSent.current = Date.now();
        const res = await sharePosition(missionId, { lat: p.coords.latitude, lng: p.coords.longitude });
        if (res.ok) setLast(new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }));
      },
      () => {
        setOn(false);
        toast.error("Position indisponible : autorisez la localisation dans le navigateur.");
      },
      { enableHighAccuracy: false, maximumAge: 60_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [on, missionId]);

  return (
    <button
      type="button"
      onClick={() => {
        lastSent.current = 0;
        setOn((v) => !v);
      }}
      className={cn(
        "flex w-full items-center gap-3 rounded-2xl border p-3 text-left text-sm transition-colors",
        on ? "border-transport/40 bg-transport/10" : "border-border bg-foreground/[0.03]",
      )}
      aria-pressed={on}
    >
      <LocateFixed className={cn("size-5 shrink-0", on ? "text-transport" : "text-muted-foreground")} />
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{on ? "Position partagée avec le client" : "Partager ma position"}</span>
        <span className="block text-xs text-muted-foreground">
          {on ? (last ? `Dernier envoi à ${last} · toutes les 2 min` : "Envoi en cours…") : "Mise à jour de la page de suivi pendant le trajet"}
        </span>
      </span>
      <span className={cn("h-6 w-10 shrink-0 rounded-full p-0.5 transition-colors", on ? "bg-transport" : "bg-foreground/15")}>
        <span className={cn("block size-5 rounded-full bg-white shadow transition-transform", on && "translate-x-4")} />
      </span>
    </button>
  );
}
