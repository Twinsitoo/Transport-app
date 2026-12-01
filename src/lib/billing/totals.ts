/**
 * Calcul des totaux d'un devis ou d'une facture (identique au trigger SQL
 * recompute_document_totals : TVA arrondie ligne par ligne).
 */
export type LineInput = {
  label: string;
  description: string | null;
  quantity: number;
  unit_price_ht: number;
  vat_rate: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export function lineTotal(l: Pick<LineInput, "quantity" | "unit_price_ht">) {
  return r2(l.quantity * l.unit_price_ht);
}

export function computeTotals(lines: Pick<LineInput, "quantity" | "unit_price_ht" | "vat_rate">[]) {
  let ht = 0;
  let vat = 0;
  const byRate = new Map<number, { base: number; vat: number }>();
  for (const l of lines) {
    const base = lineTotal(l);
    const v = r2((base * l.vat_rate) / 100);
    ht += base;
    vat += v;
    const cur = byRate.get(l.vat_rate) ?? { base: 0, vat: 0 };
    byRate.set(l.vat_rate, { base: r2(cur.base + base), vat: r2(cur.vat + v) });
  }
  return {
    total_ht: r2(ht),
    total_vat: r2(vat),
    total_ttc: r2(ht + vat),
    /** Ventilation par taux (obligatoire sur facture si plusieurs taux). */
    byRate: [...byRate.entries()].map(([rate, x]) => ({ rate, ...x })).sort((a, b) => b.rate - a.rate),
  };
}

export const VAT_RATES = [20, 10, 5.5, 2.1, 0] as const;
