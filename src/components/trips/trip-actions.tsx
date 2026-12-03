"use client";

import { CheckCircle2, Loader2, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { FormMessage } from "@/components/forms/field";
import { GlassCard } from "@/components/glass";
import { Button } from "@/components/ui/button";
import type { FuelTicket } from "@/lib/data/types";
import { completeTrip, deleteTicket, deleteTrip, editTicket } from "@/lib/trips/actions";
import { TicketFields, ticketError, ticketInput, type TicketValues } from "./ticket-fields";

export function DeleteTripButton({ id, back, tickets }: { id: string; back: string; tickets: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      className="h-9 rounded-xl text-danger hover:bg-danger/10 hover:text-danger"
      disabled={pending}
      onClick={() => {
        const msg = tickets
          ? `Supprimer ce trajet et ses ${tickets} ticket${tickets > 1 ? "s" : ""} ? Cette action est définitive.`
          : "Supprimer ce trajet ? Cette action est définitive.";
        if (!window.confirm(msg)) return;
        start(async () => {
          const res = await deleteTrip(id);
          if (!res.ok) return void toast.error(res.error);
          toast.success("Trajet supprimé.");
          router.push(back);
        });
      }}
    >
      {pending ? <Loader2 className="animate-spin" /> : <Trash2 />} Supprimer
    </Button>
  );
}

/** Correction d'un ticket (le scan reste le même). */
export function TicketEditForm({ ticket, back }: { ticket: FuelTicket; back: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<TicketValues>({
    date: ticket.ticket_date,
    amount: String(ticket.amount_ttc).replace(".", ","),
    liters: ticket.liters !== null ? String(ticket.liters).replace(".", ",") : "",
    station: ticket.station ?? "",
    fuel: ticket.fuel_type ?? "Gazole",
  });

  const save = () => {
    const invalid = ticketError(values);
    if (invalid) return setError(invalid);
    setError(null);
    start(async () => {
      const res = await editTicket(ticket.id, {
        ...ticketInput(values),
        tripId: ticket.trip_id,
      });
      if (!res.ok) return setError(res.error);
      toast.success("Ticket modifié.");
      router.push(back);
    });
  };

  const remove = () => {
    if (!window.confirm("Supprimer ce ticket et son scan ? Cette action est définitive.")) return;
    start(async () => {
      const res = await deleteTicket(ticket.id);
      if (!res.ok) return setError(res.error);
      toast.success("Ticket supprimé.");
      router.push(back);
    });
  };

  return (
    <div className="space-y-4">
      <GlassCard className="space-y-4">
        <TicketFields values={values} onChange={setValues} />
      </GlassCard>
      {error && <FormMessage type="error">{error}</FormMessage>}
      <div className="flex flex-wrap justify-between gap-2">
        <Button
          variant="ghost"
          className="h-10 rounded-xl text-danger hover:bg-danger/10 hover:text-danger"
          disabled={pending}
          onClick={remove}
        >
          <Trash2 /> Supprimer le ticket
        </Button>
        <Button className="h-10 rounded-xl px-5" disabled={pending} onClick={save}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />} Enregistrer
        </Button>
      </div>
    </div>
  );
}

/** Le conducteur valide un trajet prévu par le patron, une fois complété. */
export function CompleteTripButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      className="h-10 rounded-xl"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await completeTrip(id);
          if (!res.ok) return void toast.error(res.error);
          toast.success("Trajet validé.");
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Valider le trajet
    </Button>
  );
}
