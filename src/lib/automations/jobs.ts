import "server-only";
import { getDemoDataset, isDemoMode, mutateDemo } from "@/lib/demo/store";
import { alerts as demoAlerts, vehicleMargins as demoMargins } from "@/lib/demo/views";
import type { Alert, VehicleMargin } from "@/lib/data/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { suggestPriceDrop } from "@/lib/vo/pricing";
import { triggerAutomation, type AutomationKey } from "./trigger";

/**
 * Tâches planifiées quotidiennes (Vercel Cron → /api/cron, ou bouton « Exécuter maintenant ») :
 *  - factures échues → statut « en retard » + relances J+7 / J+15 / J+30 ;
 *  - devis envoyés sans réponse → relances J+3 / J+7, devis périmés → « expiré » ;
 *  - échéances flotte / chauffeurs / documents à J-30 et J-7 (et le jour même) ;
 *  - stock dormant : au passage du seuil puis tous les 15 jours ;
 *  - rapport hebdomadaire le lundi.
 * Chaque relance n'est envoyée qu'une fois (compteur reminder_count).
 */

export type JobResult = { key: AutomationKey; label: string; triggered: number; details: string[] };

type InvoiceLite = {
  id: string;
  number: string | null;
  status: string;
  due_date: string;
  total_ttc: number;
  amount_paid: number;
  reminder_count: number;
  last_reminder_at?: string | null;
  client: { display_name: string; email: string | null } | null;
};
type QuoteLite = {
  id: string;
  number: string | null;
  sent_at: string | null;
  valid_until: string;
  total_ttc: number;
  reminder_count: number;
  last_reminder_at?: string | null;
  client: { display_name: string; email: string | null } | null;
};
type WeeklyStats = Record<string, number | string>;

type Adapter = {
  companies(): Promise<{ id: string; dormantDays: number }[]>;
  config(companyId: string, key: AutomationKey): Promise<Record<string, unknown>>;
  openInvoices(companyId: string): Promise<InvoiceLite[]>;
  sentQuotes(companyId: string): Promise<QuoteLite[]>;
  alerts(companyId: string): Promise<Alert[]>;
  stock(companyId: string): Promise<VehicleMargin[]>;
  weekly(companyId: string, since: string): Promise<WeeklyStats>;
  updateInvoice(id: string, patch: Record<string, unknown>): Promise<void>;
  updateQuote(id: string, patch: Record<string, unknown>): Promise<void>;
  /** Une exécution réussie de cette automatisation a déjà eu lieu ce jour (envois groupés). */
  ranToday(companyId: string, key: AutomationKey, today: string): Promise<boolean>;
};

const DAY = 86_400_000;
const parisDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from.slice(0, 10))) / DAY);
const appUrl = () => process.env.NEXT_PUBLIC_APP_URL ?? "";

function daysConfig(cfg: Record<string, unknown>, fallback: number[]): number[] {
  const d = cfg.days;
  if (Array.isArray(d)) return d.map(Number).filter((x) => x >= 0).sort((a, b) => a - b);
  if (typeof d === "number") return [d];
  return fallback;
}

// ---------------------------------------------------------------------------
// Adaptateurs
// ---------------------------------------------------------------------------

function demoAdapter(): Adapter {
  return {
    async companies() {
      const ds = await getDemoDataset();
      return [{ id: ds.company.id, dormantDays: ds.company.dormant_stock_days }];
    },
    async config(_c, key) {
      return (await getDemoDataset()).automations.find((a) => a.key === key)?.config ?? {};
    },
    async openInvoices() {
      const ds = await getDemoDataset();
      return ds.invoices
        .filter((i) => i.status === "envoyee" || i.status === "en_retard")
        .map((i) => {
          const c = ds.clients.find((x) => x.id === i.client_id);
          return {
            ...i,
            reminder_count: (i as { reminder_count?: number }).reminder_count ?? 0,
            client: c ? { display_name: c.display_name, email: c.email } : null,
          };
        });
    },
    async sentQuotes() {
      const ds = await getDemoDataset();
      return ds.quotes
        .filter((q) => q.status === "envoye")
        .map((q) => {
          const c = ds.clients.find((x) => x.id === q.client_id);
          return {
            ...q,
            reminder_count: (q as { reminder_count?: number }).reminder_count ?? 0,
            client: c ? { display_name: c.display_name, email: c.email } : null,
          };
        });
    },
    async alerts() {
      return demoAlerts(await getDemoDataset(), new Date());
    },
    async stock() {
      return demoMargins(await getDemoDataset(), new Date()).filter((v) => ["achete", "en_preparation", "en_vente"].includes(v.status));
    },
    async weekly(_c, since) {
      const ds = await getDemoDataset();
      const issued = ds.invoices.filter((i) => i.status !== "brouillon" && i.issue_date >= since);
      return {
        revenue_ht: Math.round(issued.reduce((s, i) => s + i.total_ht, 0)),
        transport_ht: Math.round(issued.filter((i) => i.kind !== "vente_vo").reduce((s, i) => s + i.total_ht, 0)),
        vo_ht: Math.round(issued.filter((i) => i.kind === "vente_vo").reduce((s, i) => s + i.total_ht, 0)),
        missions_delivered: ds.missions.filter((m) => m.delivered_at && m.delivered_at.slice(0, 10) >= since).length,
        vehicles_sold: ds.vehicles.filter((v) => v.sold_at && v.sold_at >= since).length,
        unpaid_amount: Math.round(ds.invoices.filter((i) => i.status === "en_retard").reduce((s, i) => s + i.total_ttc - i.amount_paid, 0)),
      };
    },
    async updateInvoice(id, patch) {
      await mutateDemo((ds) => Object.assign(ds.invoices.find((i) => i.id === id) ?? {}, patch));
    },
    async updateQuote(id, patch) {
      await mutateDemo((ds) => Object.assign(ds.quotes.find((q) => q.id === id) ?? {}, patch));
    },
    async ranToday(_c, key, today) {
      const ds = await getDemoDataset();
      const a = ds.automations.find((x) => x.key === key);
      return ds.automationLogs.some(
        (l) => l.automation_id === a?.id && l.source === "cron" && l.status === "success" && parisDay(new Date(l.created_at)) === today,
      );
    },
  };
}

function supabaseAdapter(): Adapter {
  const db = createAdminClient();
  const num = (v: unknown) => Number(v ?? 0);
  return {
    async companies() {
      const { data } = await db.from("companies").select("id, dormant_stock_days");
      return (data ?? []).map((c) => ({ id: c.id, dormantDays: c.dormant_stock_days }));
    },
    async config(companyId, key) {
      const { data } = await db.from("automations").select("config").eq("company_id", companyId).eq("key", key).maybeSingle();
      return (data?.config as Record<string, unknown>) ?? {};
    },
    async openInvoices(companyId) {
      const { data } = await db
        .from("invoices")
        .select("id, number, status, due_date, total_ttc, amount_paid, reminder_count, last_reminder_at, clients(display_name, email)")
        .eq("company_id", companyId)
        .in("status", ["envoyee", "en_retard"]);
      return (data ?? []).map((i) => ({
        ...i,
        total_ttc: num(i.total_ttc),
        amount_paid: num(i.amount_paid),
        client: (i.clients as unknown as InvoiceLite["client"]) ?? null,
      }));
    },
    async sentQuotes(companyId) {
      const { data } = await db
        .from("quotes")
        .select("id, number, sent_at, valid_until, total_ttc, reminder_count, last_reminder_at, clients(display_name, email)")
        .eq("company_id", companyId)
        .eq("status", "envoye");
      return (data ?? []).map((q) => ({ ...q, total_ttc: num(q.total_ttc), client: (q.clients as unknown as QuoteLite["client"]) ?? null }));
    },
    async alerts(companyId) {
      const { data } = await db.from("v_alerts").select("*").eq("company_id", companyId);
      return (data ?? []) as Alert[];
    },
    async stock(companyId) {
      const { data } = await db
        .from("v_vehicle_margins")
        .select("*")
        .eq("company_id", companyId)
        .in("status", ["achete", "en_preparation", "en_vente"]);
      return (data ?? []).map((v) => ({ ...v, cost_price: num(v.cost_price), sale_price: v.sale_price === null ? null : num(v.sale_price) })) as VehicleMargin[];
    },
    async weekly(companyId, since) {
      const [inv, mis, veh, late] = await Promise.all([
        db.from("invoices").select("kind, total_ht").eq("company_id", companyId).neq("status", "brouillon").neq("status", "annulee").gte("issue_date", since),
        db.from("missions").select("id", { count: "exact", head: true }).eq("company_id", companyId).gte("delivered_at", since),
        db.from("vehicles_stock").select("id", { count: "exact", head: true }).eq("company_id", companyId).gte("sold_at", since),
        db.from("invoices").select("total_ttc, amount_paid").eq("company_id", companyId).eq("status", "en_retard"),
      ]);
      const rows = inv.data ?? [];
      const sum = (r: { total_ht: unknown }[]) => Math.round(r.reduce((s, x) => s + num(x.total_ht), 0));
      return {
        revenue_ht: sum(rows),
        transport_ht: sum(rows.filter((r) => r.kind !== "vente_vo")),
        vo_ht: sum(rows.filter((r) => r.kind === "vente_vo")),
        missions_delivered: mis.count ?? 0,
        vehicles_sold: veh.count ?? 0,
        unpaid_amount: Math.round((late.data ?? []).reduce((s, x) => s + num(x.total_ttc) - num(x.amount_paid), 0)),
      };
    },
    async updateInvoice(id, patch) {
      await db.from("invoices").update(patch).eq("id", id);
    },
    async updateQuote(id, patch) {
      await db.from("quotes").update(patch).eq("id", id);
    },
    async ranToday(companyId, key, today) {
      const { data: a } = await db.from("automations").select("id").eq("company_id", companyId).eq("key", key).maybeSingle();
      if (!a) return false;
      const { data } = await db
        .from("automation_logs")
        .select("created_at")
        .eq("automation_id", a.id)
        .eq("source", "cron")
        .eq("status", "success")
        .gte("created_at", new Date(Date.now() - 36 * 3_600_000).toISOString());
      return (data ?? []).some((l) => parisDay(new Date(l.created_at)) === today);
    },
  };
}

// ---------------------------------------------------------------------------
// Tâches
// ---------------------------------------------------------------------------

export async function runDailyJobs(now = new Date()): Promise<JobResult[]> {
  const a = isDemoMode ? demoAdapter() : supabaseAdapter();
  const today = parisDay(now);
  const remindedToday = (at?: string | null) => !!at && parisDay(new Date(at)) === today;
  const isMonday = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Paris", weekday: "short" }).format(now) === "Mon";
  const results: JobResult[] = [];
  const result = (key: AutomationKey, label: string) => {
    const r: JobResult = { key, label, triggered: 0, details: [] };
    results.push(r);
    return r;
  };

  for (const company of await a.companies()) {
    const opts = (entity?: { type: string; id: string }) => ({ companyId: company.id, source: "cron" as const, entity });

    // 1. Factures échues : statut + relances
    const inv = result("invoice_reminder", "Relances des impayés");
    const invDays = daysConfig(await a.config(company.id, "invoice_reminder"), [7, 15, 30]);
    for (const i of await a.openInvoices(company.id)) {
      if (i.due_date >= today) continue;
      if (i.status === "envoyee") {
        await a.updateInvoice(i.id, { status: "en_retard" });
        inv.details.push(`${i.number} passée en retard`);
      }
      const overdue = daysBetween(i.due_date, today);
      // Étape atteinte selon l'ancienneté (rattrapage direct, une seule relance par jour)
      const reached = invDays.filter((d) => overdue >= d).length;
      if (reached > i.reminder_count && !remindedToday(i.last_reminder_at)) {
        const res = await triggerAutomation(
          "invoice_reminder",
          {
            invoice_id: i.id,
            number: i.number,
            client: i.client,
            days_overdue: overdue,
            reminder: reached,
            balance: Math.round((i.total_ttc - i.amount_paid) * 100) / 100,
            pdf_url: `${appUrl()}/api/pdf/facture/${i.id}`,
          },
          opts({ type: "invoice", id: i.id }),
        );
        if (res.status === "success") {
          await a.updateInvoice(i.id, { reminder_count: reached, last_reminder_at: now.toISOString() });
          inv.triggered += 1;
          inv.details.push(`${i.number} : relance n° ${reached} (J+${overdue})`);
        }
      }
    }

    // 2. Devis : relances et expiration
    const qr = result("quote_reminder", "Relances des devis");
    const qDays = daysConfig(await a.config(company.id, "quote_reminder"), [3, 7]);
    for (const q of await a.sentQuotes(company.id)) {
      if (q.valid_until < today) {
        await a.updateQuote(q.id, { status: "expire" });
        qr.details.push(`${q.number} expiré`);
        continue;
      }
      if (!q.sent_at) continue;
      const since = daysBetween(q.sent_at, today);
      const reached = qDays.filter((d) => since >= d).length;
      if (reached > q.reminder_count && !remindedToday(q.last_reminder_at)) {
        const res = await triggerAutomation(
          "quote_reminder",
          { quote_id: q.id, number: q.number, client: q.client, days_since_sent: since, reminder: reached, total_ttc: q.total_ttc, pdf_url: `${appUrl()}/api/pdf/devis/${q.id}` },
          opts({ type: "quote", id: q.id }),
        );
        if (res.status === "success") {
          await a.updateQuote(q.id, { reminder_count: reached, last_reminder_at: now.toISOString() });
          qr.triggered += 1;
          qr.details.push(`${q.number} : relance n° ${reached} (J+${since})`);
        }
      }
    }

    // 3. Échéances flotte / chauffeurs / documents (un seul message groupé)
    const de = result("document_expiring", "Alertes documents");
    const dDays = daysConfig(await a.config(company.id, "document_expiring"), [30, 7]);
    const due = (await a.alerts(company.id))
      .filter((x) => ["driver_document", "truck_deadline", "document_expiring"].includes(x.type) && x.due_date)
      .map((x) => ({ ...x, days_left: daysBetween(today, x.due_date!) }))
      .filter((x) => x.days_left === 0 || dDays.includes(x.days_left));
    if (due.length && (await a.ranToday(company.id, "document_expiring", today))) {
      de.details.push("Déjà envoyé aujourd'hui");
    } else if (due.length) {
      const res = await triggerAutomation("document_expiring", { items: due }, opts());
      if (res.status === "success") de.triggered = 1;
      de.details.push(...due.map((x) => `${x.title} (J${x.days_left >= 0 ? "-" : "+"}${Math.abs(x.days_left)})`));
    }

    // 4. Stock dormant : au franchissement du seuil puis tous les 15 jours
    const sd = result("stock_dormant", "Stock dormant");
    const threshold = Number((await a.config(company.id, "stock_dormant")).days ?? company.dormantDays) || 60;
    const dormant = (await a.stock(company.id))
      .filter((v) => (v.days_in_stock ?? 0) > threshold && ((v.days_in_stock ?? 0) - threshold - 1) % 15 === 0)
      .map((v) => ({
        vehicle_id: v.id,
        reference: v.reference,
        title: `${v.make} ${v.model}`,
        days_in_stock: v.days_in_stock,
        price: v.sale_price,
        suggested_price:
          suggestPriceDrop({ currentPrice: v.sale_price, costPrice: v.cost_price, daysInStock: v.days_in_stock ?? 0, thresholdDays: threshold })?.suggested ?? null,
      }));
    if (dormant.length && (await a.ranToday(company.id, "stock_dormant", today))) {
      sd.details.push("Déjà envoyé aujourd'hui");
    } else if (dormant.length) {
      const res = await triggerAutomation("stock_dormant", { vehicles: dormant, url: `${appUrl()}/vehicules` }, opts());
      if (res.status === "success") sd.triggered = 1;
      sd.details.push(...dormant.map((v) => `${v.reference} ${v.title} : ${v.days_in_stock} j`));
    }

    // 5. Rapport hebdomadaire (lundi)
    const wr = result("weekly_report", "Rapport hebdomadaire");
    if (isMonday && (await a.ranToday(company.id, "weekly_report", today))) {
      wr.details.push("Déjà envoyé aujourd'hui");
    } else if (isMonday) {
      const since = parisDay(new Date(now.getTime() - 7 * DAY));
      const stats = await a.weekly(company.id, since);
      const alerts = (await a.alerts(company.id)).length;
      const res = await triggerAutomation("weekly_report", { period: { from: since, to: today }, ...stats, alerts, url: `${appUrl()}/dashboard` }, opts());
      if (res.status === "success") wr.triggered = 1;
      wr.details.push(`Semaine du ${since} au ${today}`);
    } else {
      wr.details.push("Envoyé uniquement le lundi");
    }
  }
  return results;
}
