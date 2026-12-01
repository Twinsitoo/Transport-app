/**
 * Calculs VO : marge en direct, TVA sur marge, suggestion de baisse de prix.
 * Fonctions pures, utilisées côté serveur et dans les formulaires.
 */

export type MarginInput = {
  purchasePrice: number | null;
  totalCosts: number;
  salePrice: number | null;
  vatRegime: "normal" | "marge";
};

export type MarginResult = {
  costPrice: number;
  margin: number | null;
  marginPct: number | null;
  /** TVA due : sur la marge (régime de la marge) ou sur le prix (régime normal). */
  vatDue: number | null;
  /** Marge après TVA. */
  netMargin: number | null;
};

export function computeMargin({ purchasePrice, totalCosts, salePrice, vatRegime }: MarginInput): MarginResult {
  const costPrice = (purchasePrice ?? 0) + totalCosts;
  if (salePrice === null || salePrice <= 0) return { costPrice, margin: null, marginPct: null, vatDue: null, netMargin: null };
  const margin = salePrice - costPrice;
  // Régime de la marge (art. 297 A CGI) : TVA = marge TTC × 20/120, uniquement si la marge est positive.
  // Régime normal : prix de vente TTC, TVA = prix × 20/120 (TVA d'achat récupérée, non modélisée ici).
  const vatDue = vatRegime === "marge" ? Math.max(0, margin) * (20 / 120) : salePrice * (20 / 120);
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    costPrice: round(costPrice),
    margin: round(margin),
    marginPct: Math.round((1000 * margin) / salePrice) / 10,
    vatDue: round(vatDue),
    netMargin: vatRegime === "marge" ? round(margin - vatDue) : null,
  };
}

/**
 * Suggestion de prix pour un véhicule dormant :
 * −3 % par tranche de 15 jours au-delà du seuil, plafonné à −12 %,
 * sans descendre sous le prix de revient + 5 %. Arrondi aux 100 €.
 */
export function suggestPriceDrop(opts: {
  currentPrice: number | null;
  costPrice: number;
  daysInStock: number;
  thresholdDays: number;
}): { suggested: number; dropPct: number } | null {
  const { currentPrice, costPrice, daysInStock, thresholdDays } = opts;
  if (!currentPrice || daysInStock <= thresholdDays) return null;
  const steps = Math.floor((daysInStock - thresholdDays) / 15) + 1;
  const pct = Math.min(12, steps * 3);
  const floor = costPrice * 1.05;
  const suggested = Math.max(floor, currentPrice * (1 - pct / 100));
  const rounded = Math.floor(suggested / 100) * 100;
  if (rounded >= currentPrice) return null;
  return { suggested: Math.max(rounded, Math.ceil(floor / 100) * 100), dropPct: Math.round((1 - rounded / currentPrice) * 1000) / 10 };
}
