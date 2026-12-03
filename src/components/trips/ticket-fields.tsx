"use client";

import { Field, inputClass } from "@/components/forms/field";
import type { TicketInput } from "@/lib/trips/actions";
import { FUEL_TYPES } from "@/lib/trips/format";
import { cn } from "@/lib/utils";

export type TicketValues = {
  date: string;
  amount: string;
  liters: string;
  station: string;
  fuel: string;
};

export const emptyTicketValues = (date: string): TicketValues => ({
  date,
  amount: "",
  liters: "",
  station: "",
  fuel: "Gazole",
});

const num = (v: string) => Number(v.replace(/\s/g, "").replace(",", "."));

export function ticketInput(v: TicketValues): Omit<TicketInput, "tripId" | "imagePath"> {
  return {
    ticketDate: v.date,
    amount: num(v.amount),
    liters: v.liters.trim() ? num(v.liters) : null,
    station: v.station,
    fuelType: v.fuel,
  };
}

/** Vérification avant envoi (évite d'envoyer un scan pour rien). */
export function ticketError(v: TicketValues): string | null {
  if (!v.date) return "Indiquez la date du ticket.";
  const a = num(v.amount);
  if (!v.amount.trim() || !Number.isFinite(a) || a <= 0) return "Indiquez le montant TTC du ticket.";
  if (v.liters.trim() && !Number.isFinite(num(v.liters))) return "Nombre de litres invalide.";
  return null;
}

/** Champs d'un ticket : date, montant TTC, litres, station, carburant. */
export function TicketFields({ values, onChange }: { values: TicketValues; onChange: (v: TicketValues) => void }) {
  const set = (k: keyof TicketValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...values, [k]: e.target.value });
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Montant TTC (€)" required>
          <input
            className={cn(inputClass, "h-12 text-lg font-semibold tabular-nums")}
            inputMode="decimal"
            value={values.amount}
            onChange={set("amount")}
            placeholder="0,00"
            autoFocus
          />
        </Field>
        <Field label="Litres">
          <input
            className={cn(inputClass, "h-12 tabular-nums")}
            inputMode="decimal"
            value={values.liters}
            onChange={set("liters")}
            placeholder="0,00"
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date du ticket" required>
          <input type="date" className={inputClass} value={values.date} onChange={set("date")} />
        </Field>
        <Field label="Carburant">
          <select className={inputClass} value={values.fuel} onChange={set("fuel")}>
            {FUEL_TYPES.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Station (facultatif)">
        <input className={inputClass} value={values.station} onChange={set("station")} placeholder="TotalEnergies - Valence" />
      </Field>
      <p className="text-xs text-muted-foreground">
        La lecture automatique du ticket vérifie ensuite le montant saisi et complète les champs vides.
      </p>
    </>
  );
}
