/**
 * Formatage français déterministe (même résultat côté serveur et client).
 * Fuseau horaire fixé sur Europe/Paris pour éviter les écarts d'hydratation.
 */
const TZ = "Europe/Paris";

const currencyFmt = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const currencyFmtCents = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const numberFmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

const dateFmt = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: TZ,
});

const dateTimeFmt = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TZ,
});

type DateInput = string | number | Date | null | undefined;

function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 12 450 € */
export function formatEuro(value: number | null | undefined, withCents = false): string {
  if (value === null || value === undefined) return "—";
  return (withCents ? currencyFmtCents : currencyFmt).format(value);
}

/** 1 234,5 */
export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return numberFmt.format(value);
}

/** 12,5 % */
export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined) return "—";
  return `${value.toLocaleString("fr-FR", { maximumFractionDigits: digits })} %`;
}

/** 125 000 km */
export function formatKm(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${Math.round(value).toLocaleString("fr-FR")} km`;
}

/** JJ/MM/AAAA */
export function formatDate(value: DateInput): string {
  const d = toDate(value);
  return d ? dateFmt.format(d) : "—";
}

/** JJ/MM/AAAA HH:MM */
export function formatDateTime(value: DateInput): string {
  const d = toDate(value);
  return d ? dateTimeFmt.format(d).replace(",", " à") : "—";
}

const timeFmt = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
const weekdayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });

/** 08:30 (heure de Paris) */
export function formatTime(value: DateInput): string {
  const d = toDate(value);
  return d ? timeFmt.format(d) : "—";
}

/** AAAA-MM-JJ du jour à Paris (clé de regroupement par jour). */
export function parisDayKey(value: DateInput): string | null {
  const d = toDate(value);
  return d ? dayKeyFmt.format(d) : null;
}

/** « lun. 1 déc. » */
export function formatWeekday(value: DateInput): string {
  const d = toDate(value);
  return d ? weekdayFmt.format(d) : "—";
}

/** Valeur pour <input type="datetime-local"> en heure de Paris. */
export function toParisInputValue(value: DateInput): string {
  const d = toDate(value);
  if (!d) return "";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** Convertit « AAAA-MM-JJTHH:MM » saisi en heure de Paris vers un ISO UTC. */
export function fromParisInputValue(local: string): string | null {
  if (!local) return null;
  const guess = new Date(`${local}:00Z`);
  // Décalage de Paris à cette date (heure d'été / d'hiver)
  const asParis = new Date(guess.toLocaleString("en-US", { timeZone: TZ }));
  const asUtc = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess.getTime() - (asParis.getTime() - asUtc.getTime())).toISOString();
}

/** Nombre de jours entiers entre deux dates. */
export function daysBetween(from: DateInput, to: DateInput = new Date()): number {
  const a = toDate(from);
  const b = toDate(to);
  if (!a || !b) return 0;
  return Math.floor((b.getTime() - a.getTime()) / 86_400_000);
}
