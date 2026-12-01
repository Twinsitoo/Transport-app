/**
 * Équivalents JavaScript des vues SQL (v_vehicle_margins, v_alerts)
 * pour le mode démo. Même logique que supabase/migrations/…_views.sql.
 */
import type { Alert, VehicleMargin } from "../data/types";
import type { DemoDataset } from "./dataset";

const DAY = 86_400_000;
const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const daysBetween = (a: string, b: Date) =>
  Math.floor((b.getTime() - new Date(`${a}T00:00:00Z`).getTime()) / DAY);

export function vehicleMargins(ds: DemoDataset, today: Date): VehicleMargin[] {
  return ds.vehicles.map((v) => {
    const totalCosts = ds.vehicleCosts.filter((c) => c.vehicle_id === v.id).reduce((s, c) => s + c.amount_ht, 0);
    const costPrice = (v.purchase_price ?? 0) + totalCosts;
    const sale = v.sold_price ?? v.target_sale_price;
    const margin = sale !== null ? sale - costPrice : null;
    return {
      id: v.id,
      reference: v.reference,
      make: v.make,
      model: v.model,
      plate: v.plate,
      status: v.status,
      purchase_date: v.purchase_date,
      sold_at: v.sold_at,
      purchase_price: v.purchase_price,
      total_costs: totalCosts,
      cost_price: costPrice,
      sale_price: sale,
      margin,
      margin_pct: sale && margin !== null ? Math.round((1000 * margin) / sale) / 10 : null,
      days_in_stock: v.purchase_date
        ? daysBetween(v.purchase_date, v.sold_at ? new Date(`${v.sold_at}T00:00:00Z`) : today)
        : null,
    };
  });
}

export function alerts(ds: DemoDataset, today: Date): Alert[] {
  const out: Alert[] = [];
  const limit = isoDate(new Date(today.getTime() + 30 * DAY));
  const todayIso = isoDate(today);
  const sev = (due: string): Alert["severity"] => (due < todayIso ? "danger" : "warning");

  for (const d of ds.drivers.filter((x) => x.status === "actif")) {
    const items: [string, string | null][] = [
      ["Permis", d.license_expiry],
      ["FIMO / FCO", d.fimo_fco_expiry],
      ["Visite médicale", d.medical_expiry],
      ["Carte conducteur", d.driver_card_expiry],
    ];
    for (const [label, due] of items) {
      if (due && due <= limit)
        out.push({ type: "driver_document", entity_type: "driver", entity_id: d.id, title: `${d.full_name} — ${label}`, due_date: due, severity: sev(due) });
    }
  }
  for (const t of ds.trucks.filter((x) => x.status !== "hors_service")) {
    const items: [string, string | null][] = [
      ["Contrôle technique", t.ct_expiry],
      ["Assurance", t.insurance_expiry],
      ["Entretien", t.next_service_date],
      ["Chronotachygraphe", t.tachograph_expiry],
    ];
    for (const [label, due] of items) {
      if (due && due <= limit)
        out.push({ type: "truck_deadline", entity_type: "truck", entity_id: t.id, title: `${t.name} (${t.plate}) — ${label}`, due_date: due, severity: sev(due) });
    }
  }
  for (const v of ds.vehicles) {
    if (["achete", "en_preparation", "en_vente"].includes(v.status) && v.purchase_date) {
      const days = daysBetween(v.purchase_date, today);
      if (days > ds.company.dormant_stock_days)
        out.push({
          type: "stock_dormant", entity_type: "vehicle", entity_id: v.id,
          title: `${v.make} ${v.model} en stock depuis ${days} jours`,
          due_date: isoDate(new Date(new Date(`${v.purchase_date}T00:00:00Z`).getTime() + ds.company.dormant_stock_days * DAY)),
          severity: "warning",
        });
    }
  }
  for (const m of ds.missions) {
    if (["confirmee", "planifiee", "enlevee", "en_transit"].includes(m.status) && m.planned_delivery_at && new Date(m.planned_delivery_at) < today)
      out.push({ type: "mission_late", entity_type: "mission", entity_id: m.id, title: `Mission #${m.number} en retard (${m.delivery_city})`, due_date: m.planned_delivery_at.slice(0, 10), severity: "danger" });
  }
  for (const i of ds.invoices) {
    if ((i.status === "envoyee" || i.status === "en_retard") && i.due_date < todayIso)
      out.push({ type: "invoice_overdue", entity_type: "invoice", entity_id: i.id, title: `Facture ${i.number} impayée depuis ${daysBetween(i.due_date, today)} jours`, due_date: i.due_date, severity: "danger" });
  }
  return out;
}
