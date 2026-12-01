"use client";

import { Loader2, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { inputClass } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { VehicleCost } from "@/lib/data/types";
import { formatDate, formatEuro } from "@/lib/format";
import { cn } from "@/lib/utils";
import { addVehicleCost, deleteVehicleCost } from "@/lib/vo/actions";
import { COST_CATEGORY_LABELS } from "@/lib/vo/labels";

type Category = VehicleCost["category"];

/** Frais de remise en état, ligne par ligne, avec sous-totaux par catégorie. */
export function CostsPanel({
  vehicleId,
  costs,
  suppliers,
}: {
  vehicleId: string;
  costs: VehicleCost[];
  suppliers: { id: string; name: string }[];
}) {
  const [category, setCategory] = useState<Category>("reparation");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [date, setDate] = useState("");
  const [pending, start] = useTransition();
  const [deleting, startDelete] = useTransition();

  const total = costs.reduce((s, c) => s + c.amount_ht, 0);
  const byCategory = Object.entries(
    costs.reduce<Record<string, number>>((acc, c) => ({ ...acc, [c.category]: (acc[c.category] ?? 0) + c.amount_ht }), {}),
  ).sort((a, b) => b[1] - a[1]);
  const supplierName = (id: string | null) => suppliers.find((s) => s.id === id)?.name ?? null;

  function add(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await addVehicleCost(vehicleId, {
        category,
        label,
        amount_ht: Number(amount.replace(",", ".")),
        supplier_id: supplierId || null,
        cost_date: date || new Date().toISOString().slice(0, 10),
      });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Frais ajouté");
      setLabel("");
      setAmount("");
    });
  }

  return (
    <div>
      {byCategory.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {byCategory.map(([cat, sum]) => (
            <span key={cat} className="rounded-full bg-foreground/[0.05] px-2.5 py-1 text-xs ring-1 ring-border">
              {COST_CATEGORY_LABELS[cat as Category]} <span className="font-semibold tabular-nums">{formatEuro(sum)}</span>
            </span>
          ))}
        </div>
      )}

      <div className="-mx-5 overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="py-2 pl-5 font-medium">Date</th>
              <th className="py-2 font-medium">Libellé</th>
              <th className="py-2 font-medium">Catégorie</th>
              <th className="py-2 text-right font-medium">Montant HT</th>
              <th className="w-10 py-2 pr-5" />
            </tr>
          </thead>
          <tbody>
            {costs.map((c) => (
              <tr key={c.id} className="border-b border-border/60">
                <td className="py-2.5 pl-5 tabular-nums text-muted-foreground">{formatDate(c.cost_date)}</td>
                <td className="py-2.5">
                  {c.label}
                  {supplierName(c.supplier_id) && <span className="block text-xs text-muted-foreground">{supplierName(c.supplier_id)}</span>}
                </td>
                <td className="py-2.5 text-muted-foreground">{COST_CATEGORY_LABELS[c.category]}</td>
                <td className="py-2.5 text-right font-medium tabular-nums">{formatEuro(c.amount_ht, true)}</td>
                <td className="py-2.5 pr-5 text-right">
                  <button
                    type="button"
                    disabled={deleting}
                    aria-label={`Supprimer ${c.label}`}
                    onClick={() => {
                      if (!window.confirm(`Supprimer « ${c.label} » ?`)) return;
                      startDelete(async () => {
                        const res = await deleteVehicleCost(c.id);
                        if (res.ok) toast.success("Frais supprimé");
                        else toast.error(res.error);
                      });
                    }}
                    className="grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-danger/10 hover:text-danger"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </td>
              </tr>
            ))}
            {!costs.length && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                  Aucun frais pour l&apos;instant.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3} className="pt-3 pl-5 text-sm font-semibold">
                Total des frais
              </td>
              <td className="pt-3 text-right text-base font-bold tabular-nums">{formatEuro(total, true)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      <form onSubmit={add} className="mt-5 grid gap-2 rounded-xl bg-foreground/[0.03] p-3 ring-1 ring-border sm:grid-cols-2 lg:grid-cols-[150px_1fr_110px_160px_140px_auto]">
        <select aria-label="Catégorie" className={inputClass} value={category} onChange={(e) => setCategory(e.target.value as Category)}>
          {(Object.keys(COST_CATEGORY_LABELS) as Category[]).map((k) => (
            <option key={k} value={k}>
              {COST_CATEGORY_LABELS[k]}
            </option>
          ))}
        </select>
        <input aria-label="Libellé" required className={inputClass} placeholder="Ex. Plaquettes avant" value={label} onChange={(e) => setLabel(e.target.value)} />
        <input
          aria-label="Montant HT"
          required
          inputMode="decimal"
          className={cn(inputClass, "text-right")}
          placeholder="€ HT"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))}
        />
        <select aria-label="Fournisseur" className={inputClass} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
          <option value="">Fournisseur —</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <input aria-label="Date" type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
        <Button type="submit" disabled={pending} className="h-10 rounded-xl">
          {pending ? <Loader2 className="animate-spin" /> : <Plus />} Ajouter
        </Button>
      </form>
    </div>
  );
}
