import "server-only";
import { cache } from "react";
import { requireUser } from "@/lib/auth/session";
import { computeTotals, lineTotal, type LineInput } from "@/lib/billing/totals";
import { demoId, getDemoDataset, isDemoMode, mutateDemo } from "@/lib/demo/store";
import { createClient } from "@/lib/supabase/server";
import type { Client, Company, Invoice, InvoiceLine, Payment, PaymentMethod, Quote, QuoteLine, QuoteStatusValue } from "./types";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type EffectiveInvoiceStatus = "brouillon" | "envoyee" | "payee" | "en_retard" | "annulee";

export type InvoiceRow = Invoice & {
  client_name: string | null;
  effective_status: EffectiveInvoiceStatus;
  balance: number;
  days_overdue: number;
  mission_number: number | null;
  vehicle_ref: string | null;
};

export type ClientDoc = Pick<
  Client,
  "id" | "display_name" | "type" | "company_name" | "first_name" | "last_name" | "email" | "phone" | "address" | "postal_code" | "city"
> & { siret?: string | null; vat_number?: string | null };

export type InvoiceDetail = InvoiceRow & { lines: InvoiceLine[]; payments: Payment[]; client: ClientDoc | null };

export type QuoteRow = Quote & { client_name: string | null; expired: boolean };
export type QuoteDetail = QuoteRow & { lines: QuoteLine[]; client: ClientDoc | null };

export type InvoiceInput = {
  kind: Invoice["kind"];
  vat_regime: Invoice["vat_regime"];
  client_id: string | null;
  mission_id: string | null;
  vehicle_id: string | null;
  quote_id?: string | null;
  issue_date: string;
  due_date: string;
  notes: string | null;
  lines: LineInput[];
};

export type QuoteInput = {
  client_id: string | null;
  request_id: string | null;
  mission_id: string | null;
  issue_date: string;
  valid_until: string;
  notes: string | null;
  lines: LineInput[];
};

const n = (v: unknown) => Number(v ?? 0);
const todayIso = () => new Date().toISOString().slice(0, 10);
const DAY = 86_400_000;

function decorateInvoice(
  inv: Invoice,
  ctx: { clients: Map<string, string>; missions: Map<string, number>; vehicles: Map<string, string> },
): InvoiceRow {
  const today = todayIso();
  const overdue = inv.status === "en_retard" || (inv.status === "envoyee" && inv.due_date < today);
  return {
    ...inv,
    client_name: inv.client_id ? (ctx.clients.get(inv.client_id) ?? null) : null,
    effective_status: overdue ? "en_retard" : inv.status,
    balance: Math.round((inv.total_ttc - inv.amount_paid) * 100) / 100,
    days_overdue: overdue ? Math.max(0, Math.floor((Date.parse(today) - Date.parse(inv.due_date)) / DAY)) : 0,
    mission_number: inv.mission_id ? (ctx.missions.get(inv.mission_id) ?? null) : null,
    vehicle_ref: inv.vehicle_id ? (ctx.vehicles.get(inv.vehicle_id) ?? null) : null,
  };
}

const numInvoice = (x: Record<string, unknown>) =>
  ({ ...x, total_ht: n(x.total_ht), total_vat: n(x.total_vat), total_ttc: n(x.total_ttc), amount_paid: n(x.amount_paid) }) as Invoice;
const numLine = <T extends Record<string, unknown>>(x: T) =>
  ({ ...x, quantity: n(x.quantity), unit_price_ht: n(x.unit_price_ht), vat_rate: n(x.vat_rate), total_ht: n(x.total_ht) });

// ---------------------------------------------------------------------------
// Entreprise (en-tête des documents)
// ---------------------------------------------------------------------------

export const getCompanyProfile = cache(async (): Promise<Company> => {
  const user = await requireUser();
  if (isDemoMode) return (await getDemoDataset()).company;
  const sb = await createClient();
  const { data } = await sb.from("companies").select("*").eq("id", user.companyId).single();
  return { ...data, share_capital: data?.share_capital === null ? null : n(data?.share_capital) } as Company;
});

// ---------------------------------------------------------------------------
// Factures
// ---------------------------------------------------------------------------

export const listInvoices = cache(async (): Promise<InvoiceRow[]> => {
  await requireUser();
  if (isDemoMode) {
    const ds = await getDemoDataset();
    const ctx = {
      clients: new Map(ds.clients.map((c) => [c.id, c.display_name])),
      missions: new Map(ds.missions.map((m) => [m.id, m.number])),
      vehicles: new Map(ds.vehicles.map((v) => [v.id, v.reference])),
    };
    return ds.invoices.map((i) => decorateInvoice(i, ctx)).sort((a, b) => (b.issue_date + (b.number ?? "~")).localeCompare(a.issue_date + (a.number ?? "~")));
  }
  const sb = await createClient();
  const [inv, c, m, v] = await Promise.all([
    sb.from("invoices").select("*").order("issue_date", { ascending: false }).limit(1000),
    sb.from("clients").select("id, display_name"),
    sb.from("missions").select("id, number"),
    sb.from("vehicles_stock").select("id, reference"),
  ]);
  const ctx = {
    clients: new Map((c.data ?? []).map((x) => [x.id, x.display_name])),
    missions: new Map((m.data ?? []).map((x) => [x.id, x.number])),
    vehicles: new Map((v.data ?? []).map((x) => [x.id, x.reference])),
  };
  return (inv.data ?? []).map((x) => decorateInvoice(numInvoice(x), ctx));
});

async function loadClient(id: string | null): Promise<ClientDoc | null> {
  if (!id) return null;
  if (isDemoMode) return (await getDemoDataset()).clients.find((c) => c.id === id) ?? null;
  const sb = await createClient();
  const { data } = await sb
    .from("clients")
    .select("id, display_name, type, company_name, first_name, last_name, email, phone, address, postal_code, city, siret, vat_number")
    .eq("id", id)
    .maybeSingle();
  return data as ClientDoc | null;
}

export async function getInvoice(id: string): Promise<InvoiceDetail | null> {
  const row = (await listInvoices()).find((i) => i.id === id);
  if (!row) return null;
  let lines: InvoiceLine[];
  let payments: Payment[];
  if (isDemoMode) {
    const ds = await getDemoDataset();
    lines = ds.invoiceLines.filter((l) => l.invoice_id === id).sort((a, b) => a.position - b.position);
    payments = ds.payments.filter((p) => p.invoice_id === id).sort((a, b) => a.paid_at.localeCompare(b.paid_at));
  } else {
    const sb = await createClient();
    const [l, p] = await Promise.all([
      sb.from("invoice_lines").select("*").eq("invoice_id", id).order("position"),
      sb.from("payments").select("*").eq("invoice_id", id).order("paid_at"),
    ]);
    lines = (l.data ?? []).map(numLine) as InvoiceLine[];
    payments = (p.data ?? []).map((x) => ({ ...x, amount: n(x.amount) })) as Payment[];
  }
  return { ...row, lines, payments, client: await loadClient(row.client_id) };
}

function demoLines<T extends "invoice_id" | "quote_id">(key: T, docId: string, lines: LineInput[]) {
  return lines.map((l, position) => ({
    ...l,
    id: demoId(),
    [key]: docId,
    position,
    total_ht: lineTotal(l),
  })) as (T extends "invoice_id" ? InvoiceLine : QuoteLine)[];
}

/** Nouveau numéro de démo (F-AAAA-0001), suite de la séquence existante. */
function nextDemoNumber(existing: (string | null)[], prefix: string, year: string) {
  const max = Math.max(0, ...existing.filter((x) => x?.startsWith(`${prefix}-${year}-`)).map((x) => Number(x!.slice(-4))));
  return `${prefix}-${year}-${String(max + 1).padStart(4, "0")}`;
}

export async function insertInvoice(input: InvoiceInput, companyId: string, userId: string): Promise<string> {
  const { lines, ...header } = input;
  const totals = computeTotals(lines);
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const id = demoId();
      ds.invoices.push({
        ...header,
        quote_id: header.quote_id ?? null,
        id,
        company_id: ds.company.id,
        number: null,
        status: "brouillon",
        total_ht: totals.total_ht,
        total_vat: totals.total_vat,
        total_ttc: totals.total_ttc,
        amount_paid: 0,
        paid_at: null,
        sent_at: null,
        created_at: new Date().toISOString(),
      });
      ds.invoiceLines.push(...demoLines("invoice_id", id, lines));
      return id;
    });
  }
  const sb = await createClient();
  const { data, error } = await sb
    .from("invoices")
    .insert({ ...header, company_id: companyId, created_by: userId, status: "brouillon" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  if (lines.length) {
    const { error: lErr } = await sb
      .from("invoice_lines")
      .insert(lines.map((l, position) => ({ ...l, position, invoice_id: data.id, company_id: companyId })));
    if (lErr) throw new Error(lErr.message);
  }
  return data.id;
}

/** Remplace l'en-tête et les lignes d'une facture brouillon. */
export async function replaceInvoiceDraft(id: string, input: InvoiceInput, companyId: string) {
  const { lines, ...header } = input;
  const totals = computeTotals(lines);
  if (isDemoMode) {
    await mutateDemo((ds) => {
      const inv = ds.invoices.find((i) => i.id === id && i.status === "brouillon");
      if (!inv) throw new Error("Seul un brouillon peut être modifié.");
      Object.assign(inv, header, totals);
      ds.invoiceLines = ds.invoiceLines.filter((l) => l.invoice_id !== id).concat(demoLines("invoice_id", id, lines));
    });
    return;
  }
  const sb = await createClient();
  const { error } = await sb.from("invoices").update(header).eq("id", id).eq("status", "brouillon");
  if (error) throw new Error(error.message);
  await sb.from("invoice_lines").delete().eq("invoice_id", id);
  if (lines.length) {
    const { error: lErr } = await sb
      .from("invoice_lines")
      .insert(lines.map((l, position) => ({ ...l, position, invoice_id: id, company_id: companyId })));
    if (lErr) throw new Error(lErr.message);
  }
}

export async function deleteInvoiceDraft(id: string) {
  if (isDemoMode) {
    await mutateDemo((ds) => {
      ds.invoices = ds.invoices.filter((i) => !(i.id === id && i.status === "brouillon"));
      ds.invoiceLines = ds.invoiceLines.filter((l) => ds.invoices.some((i) => i.id === l.invoice_id));
    });
    return;
  }
  const sb = await createClient();
  const { error } = await sb.from("invoices").delete().eq("id", id).eq("status", "brouillon");
  if (error) throw new Error(error.message);
}

/** Émet la facture : numéro définitif (séquence sans trou), statut « envoyée ». */
export async function issueInvoiceRecord(id: string): Promise<string> {
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const inv = ds.invoices.find((i) => i.id === id);
      if (!inv || inv.status !== "brouillon") throw new Error("Facture déjà émise.");
      inv.issue_date = todayIso();
      inv.number = nextDemoNumber(ds.invoices.map((i) => i.number), ds.company.invoice_prefix ?? "F", inv.issue_date.slice(0, 4));
      inv.status = "envoyee";
      inv.sent_at = new Date().toISOString();
      return inv.number;
    });
  }
  const sb = await createClient();
  const { data, error } = await sb
    .from("invoices")
    .update({ status: "envoyee", issue_date: todayIso(), sent_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "brouillon")
    .select("number")
    .single();
  if (error) throw new Error(error.message);
  return data.number as string;
}

/** Ajoute un paiement ; le statut « payée » est posé quand le solde est nul. */
export async function insertPayment(
  invoiceId: string,
  p: { amount: number; method: PaymentMethod; paid_at: string; reference: string | null },
  companyId: string,
) {
  if (isDemoMode) {
    await mutateDemo((ds) => {
      const inv = ds.invoices.find((i) => i.id === invoiceId);
      if (!inv) throw new Error("Facture introuvable.");
      ds.payments.push({ ...p, id: demoId(), invoice_id: invoiceId });
      recomputeDemoPaid(ds, inv);
    });
    return;
  }
  const sb = await createClient();
  const { error } = await sb.from("payments").insert({ ...p, invoice_id: invoiceId, company_id: companyId });
  if (error) throw new Error(error.message);
}

export async function removePayment(paymentId: string) {
  if (isDemoMode) {
    await mutateDemo((ds) => {
      const p = ds.payments.find((x) => x.id === paymentId);
      if (!p) return;
      ds.payments = ds.payments.filter((x) => x.id !== paymentId);
      const inv = ds.invoices.find((i) => i.id === p.invoice_id);
      if (inv) recomputeDemoPaid(ds, inv);
    });
    return;
  }
  const sb = await createClient();
  const { error } = await sb.from("payments").delete().eq("id", paymentId);
  if (error) throw new Error(error.message);
}

/** Équivalent du trigger SQL recompute_invoice_paid (mode démo). */
function recomputeDemoPaid(ds: Awaited<ReturnType<typeof getDemoDataset>>, inv: Invoice) {
  const list = ds.payments.filter((x) => x.invoice_id === inv.id);
  const paid = Math.round(list.reduce((s, x) => s + x.amount, 0) * 100) / 100;
  inv.amount_paid = paid;
  if (paid >= inv.total_ttc && inv.total_ttc > 0) {
    inv.status = "payee";
    inv.paid_at = list.map((x) => x.paid_at).sort().at(-1) ?? todayIso();
    ds.activity.unshift({
      id: demoId(),
      type: "invoice_paid",
      entity_type: "invoice",
      entity_id: inv.id,
      title: `Facture ${inv.number ?? ""} réglée`,
      amount: inv.total_ttc,
      tone: "success",
      created_at: new Date().toISOString(),
    });
  } else {
    inv.paid_at = null;
    if (inv.status === "payee") inv.status = inv.due_date < todayIso() ? "en_retard" : "envoyee";
  }
}

// ---------------------------------------------------------------------------
// Devis
// ---------------------------------------------------------------------------

function decorateQuote(q: Quote, clients: Map<string, string>): QuoteRow {
  const expired = (q.status === "envoye" || q.status === "brouillon") && q.valid_until < todayIso();
  return { ...q, client_name: q.client_id ? (clients.get(q.client_id) ?? null) : null, expired };
}

export const listQuotes = cache(async (): Promise<QuoteRow[]> => {
  await requireUser();
  if (isDemoMode) {
    const ds = await getDemoDataset();
    const clients = new Map(ds.clients.map((c) => [c.id, c.display_name]));
    return ds.quotes.map((q) => decorateQuote(q, clients)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  const sb = await createClient();
  const [q, c] = await Promise.all([
    sb.from("quotes").select("*").order("created_at", { ascending: false }).limit(500),
    sb.from("clients").select("id, display_name"),
  ]);
  const clients = new Map((c.data ?? []).map((x) => [x.id, x.display_name]));
  return (q.data ?? []).map((x) =>
    decorateQuote({ ...x, total_ht: n(x.total_ht), total_vat: n(x.total_vat), total_ttc: n(x.total_ttc) } as Quote, clients),
  );
});

export async function getQuote(id: string): Promise<QuoteDetail | null> {
  const row = (await listQuotes()).find((q) => q.id === id);
  if (!row) return null;
  let lines: QuoteLine[];
  if (isDemoMode) {
    lines = (await getDemoDataset()).quoteLines.filter((l) => l.quote_id === id).sort((a, b) => a.position - b.position);
  } else {
    const { data } = await (await createClient()).from("quote_lines").select("*").eq("quote_id", id).order("position");
    lines = (data ?? []).map(numLine) as QuoteLine[];
  }
  return { ...row, lines, client: await loadClient(row.client_id) };
}

export async function insertQuote(input: QuoteInput, companyId: string, userId: string): Promise<string> {
  const { lines, ...header } = input;
  const totals = computeTotals(lines);
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const id = demoId();
      ds.quotes.push({
        ...header,
        id,
        company_id: ds.company.id,
        number: null,
        status: "brouillon",
        total_ht: totals.total_ht,
        total_vat: totals.total_vat,
        total_ttc: totals.total_ttc,
        sent_at: null,
        accepted_at: null,
        created_at: new Date().toISOString(),
      });
      ds.quoteLines.push(...demoLines("quote_id", id, lines));
      return id;
    });
  }
  const sb = await createClient();
  const { data, error } = await sb
    .from("quotes")
    .insert({ ...header, company_id: companyId, created_by: userId, status: "brouillon" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  if (lines.length) {
    const { error: lErr } = await sb
      .from("quote_lines")
      .insert(lines.map((l, position) => ({ ...l, position, quote_id: data.id, company_id: companyId })));
    if (lErr) throw new Error(lErr.message);
  }
  return data.id;
}

export async function replaceQuoteDraft(id: string, input: QuoteInput, companyId: string) {
  const { lines, ...header } = input;
  const totals = computeTotals(lines);
  if (isDemoMode) {
    await mutateDemo((ds) => {
      const q = ds.quotes.find((x) => x.id === id && x.status === "brouillon");
      if (!q) throw new Error("Seul un brouillon peut être modifié.");
      Object.assign(q, header, totals);
      ds.quoteLines = ds.quoteLines.filter((l) => l.quote_id !== id).concat(demoLines("quote_id", id, lines));
    });
    return;
  }
  const sb = await createClient();
  const { error } = await sb.from("quotes").update(header).eq("id", id).eq("status", "brouillon");
  if (error) throw new Error(error.message);
  await sb.from("quote_lines").delete().eq("quote_id", id);
  if (lines.length) {
    const { error: lErr } = await sb
      .from("quote_lines")
      .insert(lines.map((l, position) => ({ ...l, position, quote_id: id, company_id: companyId })));
    if (lErr) throw new Error(lErr.message);
  }
}

export async function deleteQuoteDraft(id: string) {
  if (isDemoMode) {
    await mutateDemo((ds) => {
      ds.quotes = ds.quotes.filter((q) => !(q.id === id && q.status === "brouillon"));
    });
    return;
  }
  const { error } = await (await createClient()).from("quotes").delete().eq("id", id).eq("status", "brouillon");
  if (error) throw new Error(error.message);
}

/** Change le statut d'un devis ; l'envoi attribue le numéro définitif. */
export async function setQuoteStatusRecord(id: string, status: QuoteStatusValue): Promise<string | null> {
  const now = new Date().toISOString();
  if (isDemoMode) {
    return mutateDemo((ds) => {
      const q = ds.quotes.find((x) => x.id === id);
      if (!q) throw new Error("Devis introuvable.");
      if (status !== "brouillon" && !q.number) {
        q.number = nextDemoNumber(ds.quotes.map((x) => x.number), ds.company.quote_prefix ?? "D", q.issue_date.slice(0, 4));
      }
      q.status = status;
      if (status === "envoye" && !q.sent_at) q.sent_at = now;
      if (status === "accepte") q.accepted_at = now;
      return q.number;
    });
  }
  const sb = await createClient();
  const patch: Partial<Quote> = { status };
  if (status === "envoye") patch.sent_at = now;
  if (status === "accepte") patch.accepted_at = now;
  const { data, error } = await sb.from("quotes").update(patch).eq("id", id).select("number").single();
  if (error) throw new Error(error.message);
  return data.number;
}
