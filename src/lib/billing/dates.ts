/** Dates par défaut d'un nouveau document (AAAA-MM-JJ). */
export function defaultDocDates(daysAfter: number, now = new Date()) {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { issue: iso(now), end: iso(new Date(now.getTime() + daysAfter * 86_400_000)) };
}
