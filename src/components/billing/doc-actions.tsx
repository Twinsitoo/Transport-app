"use client";

import { Check, FileDown, Loader2, Receipt, Send, Trash2, X } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, inputClass } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import {
  addPayment,
  changeQuoteStatus,
  convertQuoteToInvoice,
  deleteInvoice,
  deletePayment,
  deleteQuote,
  issueInvoice,
} from "@/lib/billing/actions";
import type { Payment, PaymentMethod, QuoteStatusValue } from "@/lib/data/types";
import { formatDate, formatEuro } from "@/lib/format";

const isRedirect = (e: unknown) => e instanceof Error && (e.message === "NEXT_REDIRECT" || "digest" in e);

export function PdfButtons({ href }: { href: string }) {
  return (
    <div className="flex gap-2">
      <a href={href} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-xl border border-border px-3 text-sm hover:bg-accent">
        <FileDown className="size-4" /> Aperçu PDF
      </a>
      <a href={`${href}?download=1`} className="inline-flex h-9 items-center gap-2 rounded-xl border border-border px-3 text-sm hover:bg-accent">
        Télécharger
      </a>
    </div>
  );
}

/** Actions d'une facture brouillon : émettre (numéro définitif) ou supprimer. */
export function InvoiceDraftActions({ invoiceId }: { invoiceId: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        className="h-9 rounded-xl"
        disabled={pending}
        onClick={() => {
          if (!window.confirm("Émettre la facture ? Elle recevra un numéro définitif et ne sera plus modifiable.")) return;
          start(async () => {
            const res = await issueInvoice(invoiceId);
            if (res.ok) toast.success(`Facture ${res.data?.number} émise`, { description: "Envoi au client via l'automatisation si elle est active." });
            else toast.error("Émission impossible", { description: res.error });
          });
        }}
      >
        {pending ? <Loader2 className="animate-spin" /> : <Send />} Émettre la facture
      </Button>
      <Button
        variant="ghost"
        className="h-9 rounded-xl text-danger hover:bg-danger/10 hover:text-danger"
        disabled={pending}
        onClick={() => {
          if (!window.confirm("Supprimer ce brouillon ?")) return;
          start(async () => {
            try {
              await deleteInvoice(invoiceId);
            } catch (e) {
              if (isRedirect(e)) throw e;
              toast.error(e instanceof Error ? e.message : "Suppression impossible");
            }
          });
        }}
      >
        <Trash2 /> Supprimer
      </Button>
    </div>
  );
}

const METHODS: [PaymentMethod, string][] = [
  ["virement", "Virement"],
  ["carte", "Carte bancaire"],
  ["cheque", "Chèque"],
  ["especes", "Espèces"],
  ["prelevement", "Prélèvement"],
  ["autre", "Autre"],
];

/** Règlements d'une facture émise : liste + saisie d'un paiement (partiel ou total). */
export function PaymentsPanel({ invoiceId, payments, balance }: { invoiceId: string; payments: Payment[]; balance: number }) {
  const [amount, setAmount] = useState(balance > 0 ? String(balance) : "");
  const [method, setMethod] = useState<PaymentMethod>("virement");
  const [date, setDate] = useState("");
  const [reference, setReference] = useState("");
  const [pending, start] = useTransition();

  return (
    <div>
      <ul className="space-y-2">
        {payments.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl bg-success/[0.07] px-3 py-2 text-sm ring-1 ring-success/20">
            <span>
              <span className="font-semibold tabular-nums">{formatEuro(p.amount, true)}</span>
              <span className="text-muted-foreground">
                {" "}
                · {METHODS.find(([m]) => m === p.method)?.[1]} · {formatDate(p.paid_at)}
                {p.reference ? ` · ${p.reference}` : ""}
              </span>
            </span>
            <button
              type="button"
              aria-label="Supprimer le paiement"
              className="grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-danger/10 hover:text-danger"
              onClick={() => {
                if (!window.confirm("Supprimer ce paiement ?")) return;
                start(async () => {
                  const res = await deletePayment(invoiceId, p.id);
                  if (res.ok) toast.success("Paiement supprimé");
                  else toast.error(res.error);
                });
              }}
            >
              <X className="size-3.5" />
            </button>
          </li>
        ))}
        {!payments.length && <p className="text-sm text-muted-foreground">Aucun règlement reçu.</p>}
      </ul>

      {balance > 0 && (
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await addPayment(invoiceId, {
                amount: Number(amount.replace(/\s/g, "").replace(",", ".")),
                method,
                paid_at: date || new Date().toISOString().slice(0, 10),
                reference,
              });
              if (!res.ok) return void toast.error(res.error);
              toast.success("Paiement enregistré");
              setReference("");
            });
          }}
        >
          <Field label="Montant reçu (€)">
            <input inputMode="decimal" className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,\s]/g, ""))} />
          </Field>
          <Field label="Mode">
            <select className={inputClass} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {METHODS.map(([m, label]) => (
                <option key={m} value={m}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date">
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Référence">
            <input className={inputClass} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="N° de chèque, libellé…" />
          </Field>
          <Button type="submit" disabled={pending} className="h-10 rounded-xl sm:col-span-2">
            {pending ? <Loader2 className="animate-spin" /> : <Check />} Enregistrer le paiement
          </Button>
        </form>
      )}
    </div>
  );
}

/** Actions d'un devis selon son statut. */
export function QuoteActions({ quoteId, status }: { quoteId: string; status: QuoteStatusValue }) {
  const [pending, start] = useTransition();
  const set = (s: QuoteStatusValue, msg: string) =>
    start(async () => {
      const res = await changeQuoteStatus(quoteId, s);
      if (res.ok) toast.success(msg, { description: res.data?.number ? `Devis ${res.data.number}` : undefined });
      else toast.error(res.error);
    });

  return (
    <div className="flex flex-wrap gap-2">
      {status === "brouillon" && (
        <>
          <Button className="h-9 rounded-xl" disabled={pending} onClick={() => set("envoye", "Devis envoyé")}>
            {pending ? <Loader2 className="animate-spin" /> : <Send />} Envoyer le devis
          </Button>
          <Button
            variant="ghost"
            className="h-9 rounded-xl text-danger hover:bg-danger/10 hover:text-danger"
            disabled={pending}
            onClick={() => {
              if (!window.confirm("Supprimer ce brouillon ?")) return;
              start(async () => {
                try {
                  await deleteQuote(quoteId);
                } catch (e) {
                  if (isRedirect(e)) throw e;
                  toast.error(e instanceof Error ? e.message : "Suppression impossible");
                }
              });
            }}
          >
            <Trash2 /> Supprimer
          </Button>
        </>
      )}
      {(status === "envoye" || status === "expire") && (
        <>
          <Button className="h-9 rounded-xl bg-success text-white hover:bg-success/90" disabled={pending} onClick={() => set("accepte", "Devis accepté")}>
            <Check /> Marquer accepté
          </Button>
          <Button variant="outline" className="h-9 rounded-xl" disabled={pending} onClick={() => set("refuse", "Devis refusé")}>
            <X /> Refusé
          </Button>
        </>
      )}
      {status === "accepte" && (
        <Button className="h-9 rounded-xl" disabled={pending} onClick={() => start(() => convertQuoteToInvoice(quoteId))}>
          {pending ? <Loader2 className="animate-spin" /> : <Receipt />} Créer la facture
        </Button>
      )}
    </div>
  );
}
