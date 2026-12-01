"use client";

import { GripVertical, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, FormMessage, inputClass, textareaClass } from "@/components/forms/field";
import { GlassCard, GlassCardHeader } from "@/components/glass";
import { Button } from "@/components/ui/button";
import { saveInvoiceDraft, saveQuoteDraft } from "@/lib/billing/actions";
import { computeTotals, lineTotal, VAT_RATES, type LineInput } from "@/lib/billing/totals";
import type { Invoice } from "@/lib/data/types";
import { formatEuro } from "@/lib/format";
import { cn } from "@/lib/utils";

type EditorLine = { key: number; label: string; description: string; quantity: string; unit_price_ht: string; vat_rate: number };

export type DocEditorInitial = {
  id: string | null;
  client_id: string | null;
  issue_date: string;
  /** Échéance (facture) ou validité (devis). */
  end_date: string;
  notes: string | null;
  lines: LineInput[];
  // Facture uniquement
  kind?: Invoice["kind"];
  vat_regime?: Invoice["vat_regime"];
  mission_id?: string | null;
  vehicle_id?: string | null;
  quote_id?: string | null;
  // Devis uniquement
  request_id?: string | null;
};

let seq = 0;
const toEditor = (l: LineInput): EditorLine => ({
  key: ++seq,
  label: l.label,
  description: l.description ?? "",
  quantity: String(l.quantity),
  unit_price_ht: String(l.unit_price_ht),
  vat_rate: l.vat_rate,
});
const num = (v: string) => Number(v.replace(/\s/g, "").replace(",", "."));

/**
 * Éditeur de devis / facture brouillon : en-tête, lignes, totaux en direct.
 * Le numéro définitif est attribué à l'émission (séquence sans trou).
 */
export function DocEditor({
  type,
  initial,
  clients,
  allowedKinds,
}: {
  type: "facture" | "devis";
  initial: DocEditorInitial;
  clients: { id: string; display_name: string }[];
  allowedKinds: Invoice["kind"][];
}) {
  const router = useRouter();
  const isInvoice = type === "facture";
  const [clientId, setClientId] = useState(initial.client_id ?? "");
  const [kind, setKind] = useState<Invoice["kind"]>(initial.kind ?? allowedKinds[0] ?? "transport");
  const [vatRegime, setVatRegime] = useState<Invoice["vat_regime"]>(initial.vat_regime ?? "normal");
  const [issueDate, setIssueDate] = useState(initial.issue_date);
  const [endDate, setEndDate] = useState(initial.end_date);
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [lines, setLines] = useState<EditorLine[]>(() =>
    initial.lines.length ? initial.lines.map(toEditor) : [toEditor({ label: "", description: null, quantity: 1, unit_price_ht: 0, vat_rate: 20 })],
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const marge = isInvoice && vatRegime === "marge";
  const parsed: LineInput[] = lines.map((l) => ({
    label: l.label,
    description: l.description || null,
    quantity: num(l.quantity) || 0,
    unit_price_ht: num(l.unit_price_ht) || 0,
    vat_rate: marge ? 0 : l.vat_rate,
  }));
  const totals = computeTotals(parsed);
  const setLine = (key: number, patch: Partial<EditorLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  function move(key: number, dir: -1 | 1) {
    setLines((ls) => {
      const i = ls.findIndex((l) => l.key === key);
      const j = i + dir;
      if (j < 0 || j >= ls.length) return ls;
      const next = [...ls];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  function save() {
    setError(null);
    start(async () => {
      const res = isInvoice
        ? await saveInvoiceDraft(initial.id, {
            kind,
            vat_regime: vatRegime,
            client_id: clientId || null,
            mission_id: initial.mission_id ?? null,
            vehicle_id: initial.vehicle_id ?? null,
            quote_id: initial.quote_id ?? null,
            issue_date: issueDate,
            due_date: endDate,
            notes: notes || null,
            lines: parsed,
          })
        : await saveQuoteDraft(initial.id, {
            client_id: clientId || null,
            request_id: initial.request_id ?? null,
            mission_id: initial.mission_id ?? null,
            issue_date: issueDate,
            valid_until: endDate,
            notes: notes || null,
            lines: parsed,
          });
      if (!res.ok) return setError(res.error);
      toast.success("Brouillon enregistré");
      if (!initial.id) router.push(`/facturation/${isInvoice ? "factures" : "devis"}/${res.data?.id}`);
    });
  }

  return (
    <div className="space-y-4">
      <GlassCard>
        <GlassCardHeader title={isInvoice ? "Facture" : "Devis"} description="Brouillon modifiable jusqu'à l'émission" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="Client" required={isInvoice} className="sm:col-span-2">
            <select className={inputClass} value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">{isInvoice ? "— Choisir un client —" : "— Prospect (voir informations) —"}</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.display_name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={isInvoice ? "Date de facture" : "Date du devis"}>
            <input type="date" className={inputClass} value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
          </Field>
          <Field label={isInvoice ? "Échéance" : "Valable jusqu'au"}>
            <input type="date" className={inputClass} value={endDate} min={issueDate} onChange={(e) => setEndDate(e.target.value)} />
          </Field>
          {isInvoice && (
            <>
              <Field label="Type">
                <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as Invoice["kind"])} disabled={allowedKinds.length < 2}>
                  {allowedKinds.map((k) => (
                    <option key={k} value={k}>
                      {k === "transport" ? "Transport" : k === "vente_vo" ? "Vente de véhicule" : "Autre"}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Régime de TVA" className="sm:col-span-2 xl:col-span-3">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["normal", "TVA normale"],
                      ["marge", "TVA sur marge (biens d'occasion)"],
                    ] as const
                  ).map(([v, label]) => (
                    <label
                      key={v}
                      className={cn(
                        "flex h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm",
                        vatRegime === v ? "border-primary/60 bg-primary/10" : "border-border bg-foreground/[0.03]",
                      )}
                    >
                      <input type="radio" name="vat" checked={vatRegime === v} onChange={() => setVatRegime(v)} className="accent-[var(--primary)]" />
                      {label}
                    </label>
                  ))}
                </div>
              </Field>
            </>
          )}
        </div>
        {marge && (
          <p className="mt-3 rounded-xl bg-vo/10 p-3 text-xs text-vo ring-1 ring-vo/25">
            Régime de la marge : saisissez le prix de vente total ; la TVA n&apos;apparaît pas sur la facture (art. 297 E du CGI). La mention légale est ajoutée au PDF.
          </p>
        )}
      </GlassCard>

      <GlassCard>
        <GlassCardHeader
          title="Lignes"
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-lg"
              onClick={() => setLines((ls) => [...ls, toEditor({ label: "", description: null, quantity: 1, unit_price_ht: 0, vat_rate: 20 })])}
            >
              <Plus /> Ajouter une ligne
            </Button>
          }
        />
        <div className="space-y-2">
          <div className="hidden grid-cols-[24px_1fr_80px_120px_90px_110px_36px] gap-2 px-1 text-xs text-muted-foreground lg:grid">
            <span />
            <span>Désignation</span>
            <span className="text-right">Qté</span>
            <span className="text-right">{marge ? "Prix" : "P.U. HT"}</span>
            <span>TVA</span>
            <span className="text-right">{marge ? "Montant" : "Total HT"}</span>
            <span />
          </div>
          {lines.map((l, i) => (
            <div key={l.key} className="grid gap-2 rounded-xl bg-foreground/[0.03] p-2 ring-1 ring-border lg:grid-cols-[24px_1fr_80px_120px_90px_110px_36px] lg:items-start lg:bg-transparent lg:p-1 lg:ring-0">
              <div className="hidden flex-col items-center pt-2 text-muted-foreground lg:flex">
                <button type="button" aria-label="Monter la ligne" disabled={i === 0} onClick={() => move(l.key, -1)} className="disabled:opacity-20">
                  <GripVertical className="size-4" />
                </button>
              </div>
              <div className="space-y-1">
                <input aria-label="Désignation" className={inputClass} placeholder="Désignation" value={l.label} onChange={(e) => setLine(l.key, { label: e.target.value })} />
                <input
                  aria-label="Description"
                  className={cn(inputClass, "h-8 text-xs")}
                  placeholder="Détail (optionnel)"
                  value={l.description}
                  onChange={(e) => setLine(l.key, { description: e.target.value })}
                />
              </div>
              <input aria-label="Quantité" inputMode="decimal" className={cn(inputClass, "text-right")} value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value.replace(/[^\d.,]/g, "") })} />
              <input aria-label="Prix unitaire" inputMode="decimal" className={cn(inputClass, "text-right")} value={l.unit_price_ht} onChange={(e) => setLine(l.key, { unit_price_ht: e.target.value.replace(/[^\d.,-]/g, "") })} />
              <select aria-label="Taux de TVA" className={inputClass} value={marge ? 0 : l.vat_rate} disabled={marge} onChange={(e) => setLine(l.key, { vat_rate: Number(e.target.value) })}>
                {VAT_RATES.map((r) => (
                  <option key={r} value={r}>
                    {r.toLocaleString("fr-FR")} %
                  </option>
                ))}
              </select>
              <p className="flex h-10 items-center justify-end font-medium tabular-nums">{formatEuro(lineTotal(parsed[i]), true)}</p>
              <button
                type="button"
                aria-label="Supprimer la ligne"
                disabled={lines.length === 1}
                onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                className="grid size-10 place-items-center rounded-xl text-muted-foreground hover:bg-danger/10 hover:text-danger disabled:opacity-30"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="mt-4 ml-auto w-full max-w-xs space-y-1 text-sm">
          {marge ? (
            <div className="flex justify-between border-t border-border pt-2 text-base font-bold">
              <span>Total à payer</span>
              <span className="tabular-nums">{formatEuro(totals.total_ttc, true)}</span>
            </div>
          ) : (
            <>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total HT</span>
                <span className="tabular-nums">{formatEuro(totals.total_ht, true)}</span>
              </div>
              {totals.byRate.map((r) => (
                <div key={r.rate} className="flex justify-between">
                  <span className="text-muted-foreground">TVA {r.rate.toLocaleString("fr-FR")} %</span>
                  <span className="tabular-nums">{formatEuro(r.vat, true)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-border pt-2 text-base font-bold">
                <span>Total TTC</span>
                <span className="tabular-nums">{formatEuro(totals.total_ttc, true)}</span>
              </div>
            </>
          )}
        </div>

        <Field label="Informations (affichées sur le document)" className="mt-4">
          <textarea className={textareaClass} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Référence de commande, conditions particulières…" />
        </Field>
      </GlassCard>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {error && <FormMessage type="error">{error}</FormMessage>}
        <Button onClick={save} disabled={pending} className="h-10 rounded-xl px-5">
          {pending ? <Loader2 className="animate-spin" /> : <Save />}
          Enregistrer le brouillon
        </Button>
      </div>
    </div>
  );
}
