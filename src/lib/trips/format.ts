/** Utilitaires d'affichage du journal (client et serveur). */

/** Mois courant à Paris : AAAA-MM. */
export function monthKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
  }).format(d);
}

export function isMonthKey(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
}

/** Bornes d'un mois (dates AAAA-MM-JJ incluses). */
export function monthBounds(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    from: `${month}-01`,
    to: `${month}-${String(last).padStart(2, "0")}`,
  };
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** « Décembre 2026 » */
export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return cap(
    new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1))),
  );
}

/** « Mercredi 2 décembre » pour une date AAAA-MM-JJ */
export function dayLabel(day: string, withYear = false): string {
  const [y, m, d] = day.split("-").map(Number);
  return cap(
    new Intl.DateTimeFormat("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      ...(withYear ? { year: "numeric" } : {}),
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m - 1, d))),
  );
}

/** JJ/MM/AAAA pour une date AAAA-MM-JJ */
export function shortDate(day: string | null | undefined): string {
  return day ? day.split("-").reverse().join("/") : "—";
}

/** Ville d'une adresse (« 5 avenue X, 38000 Grenoble » → « Grenoble »). */
export function placeShort(address: string): string {
  const m = address.match(/\b\d{5}\s+(.+)$/);
  if (m) return m[1].trim();
  const parts = address.split(",");
  return parts[parts.length - 1].trim() || address;
}

/** Immatriculation SIV normalisée (AB-123-CD) ; sinon en majuscules. */
export function normalizePlate(raw: string): string {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const siv = compact.match(/^([A-Z]{2})(\d{3})([A-Z]{2})$/);
  if (siv) return `${siv[1]}-${siv[2]}-${siv[3]}`;
  return raw.toUpperCase().trim().replace(/\s+/g, " ");
}

export const euro = (n: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
  }).format(n);

export const liters = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} L`;

export const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;

export const FUEL_TYPES = ["Gazole", "SP95-E10", "SP95", "SP98", "E85", "GPL", "AdBlue", "Électrique"] as const;

/** Date du jour à Paris : AAAA-MM-JJ. */
export function todayKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** Écart entre le montant saisi et celui lu sur le ticket (à vérifier par le patron). */
export const ticketMismatch = (t: { ocr_amount: number | null; amount_ttc: number }) =>
  t.ocr_amount !== null && Math.abs(t.ocr_amount - t.amount_ttc) > 0.01;
