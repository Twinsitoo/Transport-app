"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole, type SessionUser } from "@/lib/auth/session";
import { triggerAutomation } from "@/lib/automations/trigger";
import {
  deleteInvoiceDraft,
  deleteQuoteDraft,
  getInvoice,
  getQuote,
  insertInvoice,
  insertPayment,
  insertQuote,
  issueInvoiceRecord,
  removePayment,
  replaceInvoiceDraft,
  replaceQuoteDraft,
  setQuoteStatusRecord,
  type InvoiceInput,
  type QuoteInput,
} from "@/lib/data/billing";
import { getMission, patchMission } from "@/lib/data/transport";
import type { Invoice, PaymentMethod, QuoteStatusValue } from "@/lib/data/types";
import { getVehicle } from "@/lib/data/vo";
import { VAT_RATES, type LineInput } from "./totals";

const BILLING_ROLES = ["exploitant", "commercial_vo"] as const;

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

/** Exploitant : factures transport / autres · Commercial VO : factures VO (comme la RLS). */
function canHandle(user: SessionUser, kind: Invoice["kind"]) {
  if (user.role === "admin") return true;
  if (user.role === "exploitant") return kind === "transport" || kind === "autre";
  if (user.role === "commercial_vo") return kind === "vente_vo";
  return false;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validateLines(lines: LineInput[]): string | null {
  if (!lines.length) return "Ajoutez au moins une ligne.";
  for (const [i, l] of lines.entries()) {
    if (!l.label.trim()) return `Ligne ${i + 1} : libellé manquant.`;
    if (!Number.isFinite(l.quantity) || l.quantity <= 0) return `Ligne ${i + 1} : quantité invalide.`;
    if (!Number.isFinite(l.unit_price_ht)) return `Ligne ${i + 1} : prix invalide.`;
    if (!(VAT_RATES as readonly number[]).includes(l.vat_rate)) return `Ligne ${i + 1} : taux de TVA invalide.`;
  }
  return null;
}

function cleanLines(lines: LineInput[]): LineInput[] {
  return lines.map((l) => ({
    label: l.label.trim(),
    description: l.description?.trim() || null,
    quantity: Math.round(l.quantity * 100) / 100,
    unit_price_ht: Math.round(l.unit_price_ht * 100) / 100,
    vat_rate: l.vat_rate,
  }));
}

function validateInvoice(input: InvoiceInput): string | null {
  if (!DATE_RE.test(input.issue_date) || !DATE_RE.test(input.due_date)) return "Dates invalides.";
  if (input.due_date < input.issue_date) return "L'échéance doit suivre la date de facture.";
  if (!input.client_id) return "Choisissez le client facturé.";
  // TVA sur marge : aucune TVA ne doit apparaître sur la facture (art. 297 E du CGI)
  if (input.vat_regime === "marge" && input.lines.some((l) => l.vat_rate !== 0))
    return "Régime de la marge : les lignes doivent être à 0 % (la TVA n'apparaît pas sur la facture).";
  return validateLines(input.lines);
}

// ---------------------------------------------------------------------------
// Factures
// ---------------------------------------------------------------------------

export async function saveInvoiceDraft(id: string | null, input: InvoiceInput): Promise<ActionResult<{ id: string }>> {
  const user = await requireRole(BILLING_ROLES);
  if (!canHandle(user, input.kind)) return { ok: false, error: "Votre rôle ne permet pas ce type de facture." };
  const err = validateInvoice(input);
  if (err) return { ok: false, error: err };
  const data = { ...input, lines: cleanLines(input.lines), notes: input.notes?.trim() || null };
  if (id) {
    const current = await getInvoice(id);
    if (!current || current.status !== "brouillon") return { ok: false, error: "Seul un brouillon peut être modifié." };
    await replaceInvoiceDraft(id, data, user.companyId);
    refresh();
    return { ok: true, data: { id } };
  }
  const newId = await insertInvoice(data, user.companyId, user.id);
  refresh();
  return { ok: true, data: { id: newId } };
}

export async function deleteInvoice(id: string) {
  const user = await requireRole(BILLING_ROLES);
  const inv = await getInvoice(id);
  if (!inv || !canHandle(user, inv.kind)) throw new Error("Facture introuvable.");
  if (inv.status !== "brouillon") throw new Error("Une facture émise ne peut pas être supprimée (établir un avoir).");
  await deleteInvoiceDraft(id);
  redirect("/facturation");
}

/**
 * Émet la facture (numéro définitif) puis déclenche l'envoi par n8n.
 * Une facture de transport passe sa mission au statut « Facturée ».
 */
export async function issueInvoice(id: string): Promise<ActionResult<{ number: string }>> {
  const user = await requireRole(BILLING_ROLES);
  const inv = await getInvoice(id);
  if (!inv || !canHandle(user, inv.kind)) return { ok: false, error: "Facture introuvable." };
  if (inv.status !== "brouillon") return { ok: false, error: "Facture déjà émise." };
  if (!inv.client_id) return { ok: false, error: "Choisissez le client facturé avant l'émission." };
  if (!inv.lines.length || inv.total_ttc <= 0) return { ok: false, error: "La facture est vide." };

  const number = await issueInvoiceRecord(id);

  if (inv.mission_id) {
    const mission = await getMission(inv.mission_id).catch(() => null);
    if (mission && mission.status === "livree") await patchMission(inv.mission_id, { status: "facturee" });
  }

  await triggerAutomation(
    "mission_delivered",
    {
      invoice_id: id,
      number,
      kind: inv.kind,
      client: inv.client,
      total_ttc: inv.total_ttc,
      due_date: inv.due_date,
      pdf_url: `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/api/pdf/facture/${id}`,
    },
    { companyId: user.companyId, entity: { type: "invoice", id } },
  );
  refresh();
  return { ok: true, data: { number } };
}

const METHODS: PaymentMethod[] = ["virement", "carte", "cheque", "especes", "prelevement", "autre"];

export async function addPayment(
  invoiceId: string,
  p: { amount: number; method: PaymentMethod; paid_at: string; reference: string },
): Promise<ActionResult> {
  const user = await requireRole(BILLING_ROLES);
  const inv = await getInvoice(invoiceId);
  if (!inv || !canHandle(user, inv.kind)) return { ok: false, error: "Facture introuvable." };
  if (inv.status === "brouillon") return { ok: false, error: "Émettez la facture avant d'enregistrer un paiement." };
  if (!METHODS.includes(p.method)) return { ok: false, error: "Mode de paiement inconnu." };
  if (!Number.isFinite(p.amount) || p.amount <= 0) return { ok: false, error: "Montant invalide." };
  if (p.amount > inv.balance + 0.01) return { ok: false, error: `Le montant dépasse le reste à payer.` };
  if (!DATE_RE.test(p.paid_at)) return { ok: false, error: "Date invalide." };
  await insertPayment(
    invoiceId,
    { amount: Math.round(p.amount * 100) / 100, method: p.method, paid_at: p.paid_at, reference: p.reference.trim() || null },
    user.companyId,
  );
  refresh();
  return { ok: true };
}

export async function deletePayment(invoiceId: string, paymentId: string): Promise<ActionResult> {
  const user = await requireRole(BILLING_ROLES);
  const inv = await getInvoice(invoiceId);
  if (!inv || !canHandle(user, inv.kind)) return { ok: false, error: "Facture introuvable." };
  await removePayment(paymentId);
  refresh();
  return { ok: true };
}

/** Prépare la facture de vente d'un véhicule (TVA sur marge ou régime normal). */
export async function createVehicleSaleInvoice(vehicleId: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireRole(["commercial_vo"]);
  const v = await getVehicle(vehicleId);
  if (!v) return { ok: false, error: "Véhicule introuvable." };
  if (!v.sold_price) return { ok: false, error: "Enregistrez d'abord la vente." };
  const marge = v.vat_regime === "marge";
  const today = new Date().toISOString().slice(0, 10);
  const label = `Véhicule d'occasion ${v.make} ${v.model}${v.version ? ` ${v.version}` : ""}`;
  const description = [v.plate && `Immatriculation ${v.plate}`, v.vin && `VIN ${v.vin}`, v.mileage !== null && `${v.mileage.toLocaleString("fr-FR")} km`, v.first_registration && `1re MEC ${v.first_registration.split("-").reverse().join("/")}`]
    .filter(Boolean)
    .join(" · ");
  const id = await insertInvoice(
    {
      kind: "vente_vo",
      vat_regime: v.vat_regime,
      client_id: v.buyer_client_id,
      mission_id: null,
      vehicle_id: v.id,
      issue_date: today,
      due_date: today, // vente VO : paiement à la livraison
      notes: null,
      lines: [
        {
          label,
          description: description || null,
          quantity: 1,
          // Régime normal : prix TTC → HT ; régime de la marge : prix total, sans TVA apparente
          unit_price_ht: marge ? v.sold_price : Math.round((v.sold_price / 1.2) * 100) / 100,
          vat_rate: marge ? 0 : 20,
        },
      ],
    },
    user.companyId,
    user.id,
  );
  refresh();
  return { ok: true, data: { id } };
}

// ---------------------------------------------------------------------------
// Devis
// ---------------------------------------------------------------------------

function validateQuote(input: QuoteInput): string | null {
  if (!DATE_RE.test(input.issue_date) || !DATE_RE.test(input.valid_until)) return "Dates invalides.";
  if (input.valid_until < input.issue_date) return "La validité doit suivre la date du devis.";
  return validateLines(input.lines);
}

export async function saveQuoteDraft(id: string | null, input: QuoteInput): Promise<ActionResult<{ id: string }>> {
  const user = await requireRole(BILLING_ROLES);
  const err = validateQuote(input);
  if (err) return { ok: false, error: err };
  const data = { ...input, lines: cleanLines(input.lines), notes: input.notes?.trim() || null };
  if (id) {
    const q = await getQuote(id);
    if (!q || q.status !== "brouillon") return { ok: false, error: "Seul un brouillon peut être modifié." };
    await replaceQuoteDraft(id, data, user.companyId);
    refresh();
    return { ok: true, data: { id } };
  }
  const newId = await insertQuote(data, user.companyId, user.id);
  refresh();
  return { ok: true, data: { id: newId } };
}

export async function deleteQuote(id: string) {
  await requireRole(BILLING_ROLES);
  const q = await getQuote(id);
  if (!q || q.status !== "brouillon") throw new Error("Seul un brouillon peut être supprimé.");
  await deleteQuoteDraft(id);
  redirect("/facturation?onglet=devis");
}

export async function changeQuoteStatus(id: string, status: QuoteStatusValue): Promise<ActionResult<{ number: string | null }>> {
  const user = await requireRole(BILLING_ROLES);
  const q = await getQuote(id);
  if (!q) return { ok: false, error: "Devis introuvable." };
  if (status === "envoye" && !q.lines.length) return { ok: false, error: "Le devis est vide." };
  const number = await setQuoteStatusRecord(id, status);
  if (status === "envoye" && q.status === "brouillon") {
    await triggerAutomation(
      "quote_created",
      { quote_id: id, number, client: q.client, total_ht: q.total_ht, total_ttc: q.total_ttc, pdf_url: `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/api/pdf/devis/${id}` },
      { companyId: user.companyId, entity: { type: "quote", id } },
    );
  }
  refresh();
  return { ok: true, data: { number } };
}

/** Devis accepté → facture brouillon reprenant ses lignes. */
export async function convertQuoteToInvoice(id: string) {
  const user = await requireRole(BILLING_ROLES);
  const q = await getQuote(id);
  if (!q) throw new Error("Devis introuvable.");
  if (q.status !== "accepte") throw new Error("Seul un devis accepté peut être facturé.");
  const today = new Date().toISOString().slice(0, 10);
  const invoiceId = await insertInvoice(
    {
      kind: "transport",
      vat_regime: "normal",
      client_id: q.client_id,
      mission_id: q.mission_id,
      vehicle_id: null,
      quote_id: q.id,
      issue_date: today,
      due_date: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
      notes: q.number ? `Selon devis ${q.number}.` : null,
      lines: q.lines.map(({ label, description, quantity, unit_price_ht, vat_rate }) => ({ label, description, quantity, unit_price_ht, vat_rate })),
    },
    user.companyId,
    user.id,
  );
  redirect(`/facturation/factures/${invoiceId}`);
}
