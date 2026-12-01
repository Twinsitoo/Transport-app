import type { InvoiceRow, QuoteRow } from "@/lib/data/billing";

/** Indicateurs de la page Facturation (30 jours glissants). */
export function billingKpis(invoices: InvoiceRow[], quotes: QuoteRow[], now = new Date()) {
  const since = new Date(now.getTime() - 30 * 86_400_000).toISOString().slice(0, 10);
  const issued = invoices.filter((i) => i.status !== "brouillon" && i.status !== "annulee");
  const late = issued.filter((i) => i.effective_status === "en_retard");
  return {
    billed30: issued.filter((i) => i.issue_date >= since).reduce((s, i) => s + i.total_ttc, 0),
    collected30: issued.filter((i) => i.paid_at && i.paid_at >= since).reduce((s, i) => s + i.amount_paid, 0),
    outstanding: issued.filter((i) => i.effective_status !== "payee").reduce((s, i) => s + i.balance, 0),
    outstandingCount: issued.filter((i) => i.balance > 0).length,
    lateAmount: late.reduce((s, i) => s + i.balance, 0),
    lateCount: late.length,
    drafts: invoices.filter((i) => i.status === "brouillon").length,
    openQuotes: quotes.filter((q) => q.status === "envoye" && !q.expired).length,
  };
}
