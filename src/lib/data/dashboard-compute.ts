/**
 * Calcul des indicateurs du tableau de bord à partir des lignes brutes.
 * Fonction pure : mêmes résultats en mode démo et avec Supabase.
 */
import type { MissionStatus } from "@/lib/status";
import type { ActivityItem, Alert, Client, Driver, Invoice, Mission, VehicleMargin } from "./types";

export type DashboardSource = {
  missions: Mission[];
  vehicleMargins: VehicleMargin[];
  invoices: Invoice[];
  clients: Pick<Client, "id" | "display_name">[];
  drivers: Pick<Driver, "id" | "full_name">[];
  activity: ActivityItem[];
  alerts: Alert[];
};

export type MonthRevenue = { key: string; label: string; transport: number; vo: number };
export type VehicleMarginPoint = { id: string; label: string; margin: number; pct: number | null; soldAt: string };
export type StatusSlice = { key: string; label: string; value: number; statuses: MissionStatus[] };
export type ClientRevenue = { id: string; name: string; revenue: number };
export type MapMission = {
  id: string;
  number: number;
  status: MissionStatus;
  from: { city: string; lat: number; lng: number };
  to: { city: string; lat: number; lng: number };
  position: { lat: number; lng: number } | null;
  driver: string | null;
  client: string | null;
  eta: string | null;
  late: boolean;
};

export type DashboardData = {
  kpis: {
    revenueMonth: number;
    revenueTransport: number;
    revenueVo: number;
    revenueTrend: number | null;
    marginVoMonth: number;
    soldCountMonth: number;
    marginTrend: number | null;
    missionsToday: number;
    missionsInProgress: number;
    missionsLate: number;
    stockCount: number;
    stockInPreparation: number;
    stockValue: number;
    stockAvgDays: number;
    unpaidAmount: number;
    unpaidCount: number;
  };
  monthlyRevenue: MonthRevenue[];
  vehicleMargins: VehicleMarginPoint[];
  missionStatus: StatusSlice[];
  topClients: ClientRevenue[];
  mapMissions: MapMission[];
  activity: ActivityItem[];
  alerts: Alert[];
};

const IN_STOCK = new Set(["achete", "en_preparation", "en_vente", "reserve"]);
const ACTIVE = new Set<MissionStatus>(["confirmee", "planifiee", "enlevee", "en_transit"]);
const BILLED = (i: Invoice) => i.status !== "brouillon" && i.status !== "annulee";

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** Date du jour à Paris au format AAAA-MM-JJ. */
function parisDay(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
}

function trend(current: number, previous: number): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export function computeDashboard(src: DashboardSource, now: Date): DashboardData {
  const today = parisDay(now);
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;

  const billed = src.invoices.filter(BILLED);
  const clientName = new Map(src.clients.map((c) => [c.id, c.display_name]));
  const driverName = new Map(src.drivers.map((d) => [d.id, d.full_name]));

  // --- Chiffre d'affaires HT sur 30 jours glissants (vs les 30 jours précédents)
  // Plus parlant qu'un « mois en cours » qui repart de zéro le 1er.
  const d30 = parisDay(new Date(now.getTime() - 30 * 86_400_000));
  const d60 = parisDay(new Date(now.getTime() - 60 * 86_400_000));
  const inPeriod = (date: string) => date > d30 && date <= today;
  const inPrevPeriod = (date: string) => date > d60 && date <= d30;
  const sumHt = (rows: Invoice[]) => rows.reduce((s, i) => s + i.total_ht, 0);
  const thisPeriod = billed.filter((i) => inPeriod(i.issue_date));
  const prevPeriod = billed.filter((i) => inPrevPeriod(i.issue_date));
  const revenueTransport = sumHt(thisPeriod.filter((i) => i.kind !== "vente_vo"));
  const revenueVo = sumHt(thisPeriod.filter((i) => i.kind === "vente_vo"));

  // --- Marge VO sur 30 jours --------------------------------------------------
  const sold = src.vehicleMargins.filter((v) => v.sold_at && v.margin !== null);
  const soldThisMonth = sold.filter((v) => inPeriod(v.sold_at!));
  const soldPrevPeriod = sold.filter((v) => inPrevPeriod(v.sold_at!));
  const sumMargin = (rows: VehicleMargin[]) => rows.reduce((s, v) => s + (v.margin ?? 0), 0);

  // --- Missions ---------------------------------------------------------------
  const missions = src.missions.filter((x) => x.status !== "annulee");
  const isLate = (x: Mission) =>
    ACTIVE.has(x.status) && !!x.planned_delivery_at && new Date(x.planned_delivery_at) < now;
  const missionsToday = missions.filter(
    (x) =>
      (x.planned_pickup_at && parisDay(new Date(x.planned_pickup_at)) === today) ||
      (x.planned_delivery_at && parisDay(new Date(x.planned_delivery_at)) === today && ACTIVE.has(x.status)),
  );
  const inProgress = missions.filter((x) => x.status === "enlevee" || x.status === "en_transit");

  // --- Stock ------------------------------------------------------------------
  const stock = src.vehicleMargins.filter((v) => IN_STOCK.has(v.status));
  const stockDays = stock.map((v) => v.days_in_stock ?? 0);

  // --- Impayés ----------------------------------------------------------------
  const unpaid = billed.filter(
    (i) => (i.status === "envoyee" || i.status === "en_retard") && i.due_date < today,
  );

  // --- CA mensuel sur 12 mois -------------------------------------------------
  const monthlyRevenue: MonthRevenue[] = [];
  for (let k = 11; k >= 0; k--) {
    const d = new Date(Date.UTC(y, m - k, 1));
    const key = d.toISOString().slice(0, 7);
    const rows = billed.filter((i) => i.issue_date.startsWith(key));
    monthlyRevenue.push({
      key,
      label: `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`,
      transport: Math.round(sumHt(rows.filter((i) => i.kind !== "vente_vo"))),
      vo: Math.round(sumHt(rows.filter((i) => i.kind === "vente_vo"))),
    });
  }

  // --- Marge par véhicule vendu (10 dernières ventes) ------------------------
  const vehicleMargins: VehicleMarginPoint[] = [...sold]
    .sort((a, b) => b.sold_at!.localeCompare(a.sold_at!))
    .slice(0, 10)
    .reverse()
    .map((v) => ({ id: v.id, label: v.model, margin: Math.round(v.margin ?? 0), pct: v.margin_pct, soldAt: v.sold_at! }));

  // --- Répartition des missions (5 groupes lisibles) -------------------------
  const groups: Omit<StatusSlice, "value">[] = [
    { key: "a_planifier", label: "À planifier", statuses: ["devis", "confirmee"] },
    { key: "planifiees", label: "Planifiées", statuses: ["planifiee"] },
    { key: "en_cours", label: "En cours", statuses: ["enlevee", "en_transit"] },
    { key: "livrees", label: "Livrées", statuses: ["livree"] },
    { key: "facturees", label: "Facturées", statuses: ["facturee"] },
  ];
  const missionStatus = groups.map((g) => ({
    ...g,
    value: missions.filter((x) => g.statuses.includes(x.status)).length,
  }));

  // --- Top 5 clients (CA HT 12 mois) ------------------------------------------
  const since = new Date(Date.UTC(y, m - 11, 1)).toISOString().slice(0, 10);
  const byClient = new Map<string, number>();
  for (const i of billed) {
    if (!i.client_id || i.issue_date < since) continue;
    byClient.set(i.client_id, (byClient.get(i.client_id) ?? 0) + i.total_ht);
  }
  const topClients = [...byClient.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, revenue]) => ({ id, name: clientName.get(id) ?? "Client", revenue: Math.round(revenue) }));

  // --- Carte : missions en cours ou du jour -----------------------------------
  const mapMissions: MapMission[] = missions
    .filter(
      (x) =>
        x.pickup_lat !== null &&
        x.delivery_lat !== null &&
        (inProgress.includes(x) || (missionsToday.includes(x) && ACTIVE.has(x.status))),
    )
    .map((x) => ({
      id: x.id,
      number: x.number,
      status: x.status,
      from: { city: x.pickup_city ?? "", lat: x.pickup_lat!, lng: x.pickup_lng! },
      to: { city: x.delivery_city ?? "", lat: x.delivery_lat!, lng: x.delivery_lng! },
      position: x.current_lat !== null && x.current_lng !== null ? { lat: x.current_lat, lng: x.current_lng } : null,
      driver: x.driver_id ? (driverName.get(x.driver_id) ?? null) : null,
      client: x.client_id ? (clientName.get(x.client_id) ?? null) : null,
      eta: x.planned_delivery_at,
      late: isLate(x),
    }));

  // --- Alertes : critiques d'abord, puis par échéance -------------------------
  const alerts = [...src.alerts].sort(
    (a, b) =>
      (a.severity === "danger" ? 0 : 1) - (b.severity === "danger" ? 0 : 1) ||
      (a.due_date ?? "").localeCompare(b.due_date ?? ""),
  );

  return {
    kpis: {
      revenueMonth: revenueTransport + revenueVo,
      revenueTransport,
      revenueVo,
      revenueTrend: trend(revenueTransport + revenueVo, sumHt(prevPeriod)),
      marginVoMonth: sumMargin(soldThisMonth),
      soldCountMonth: soldThisMonth.length,
      marginTrend: trend(sumMargin(soldThisMonth), sumMargin(soldPrevPeriod)),
      missionsToday: missionsToday.length,
      missionsInProgress: inProgress.length,
      missionsLate: missions.filter(isLate).length,
      stockCount: stock.length,
      stockInPreparation: stock.filter((v) => v.status === "en_preparation").length,
      stockValue: stock.reduce((s, v) => s + v.cost_price, 0),
      stockAvgDays: stockDays.length ? Math.round(stockDays.reduce((a, b) => a + b, 0) / stockDays.length) : 0,
      unpaidAmount: unpaid.reduce((s, i) => s + (i.total_ttc - i.amount_paid), 0),
      unpaidCount: unpaid.length,
    },
    monthlyRevenue,
    vehicleMargins,
    missionStatus,
    topClients,
    mapMissions,
    activity: [...src.activity].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 12),
    alerts,
  };
}
