import { formatEuro, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { computeMargin } from "@/lib/vo/pricing";

/** Décomposition achat + frais → prix de revient → prix de vente → marge (affichage pur). */
export function MarginBreakdown({
  purchasePrice,
  totalCosts,
  salePrice,
  vatRegime,
  saleLabel = "Prix de vente",
}: {
  purchasePrice: number | null;
  totalCosts: number;
  salePrice: number | null;
  vatRegime: "normal" | "marge";
  saleLabel?: string;
}) {
  const m = computeMargin({ purchasePrice, totalCosts, salePrice, vatRegime });
  const positive = (m.margin ?? 0) >= 0;
  const row = "flex items-baseline justify-between gap-3 py-1.5 text-sm";
  return (
    <div>
      <div className={row}>
        <span className="text-muted-foreground">Prix d&apos;achat</span>
        <span className="tabular-nums">{formatEuro(purchasePrice, true)}</span>
      </div>
      <div className={row}>
        <span className="text-muted-foreground">+ Frais de remise en état</span>
        <span className="tabular-nums">{formatEuro(totalCosts, true)}</span>
      </div>
      <div className={cn(row, "border-t border-border font-medium")}>
        <span>Prix de revient</span>
        <span className="tabular-nums">{formatEuro(m.costPrice, true)}</span>
      </div>
      <div className={row}>
        <span className="text-muted-foreground">{saleLabel}</span>
        <span className="tabular-nums">{formatEuro(salePrice, true)}</span>
      </div>
      <div
        className={cn(
          "mt-3 rounded-xl p-3 ring-1",
          m.margin === null ? "bg-foreground/[0.04] ring-border" : positive ? "bg-success/10 ring-success/25" : "bg-danger/10 ring-danger/25",
        )}
      >
        <p className="text-xs text-muted-foreground">Marge brute</p>
        <p className={cn("text-2xl font-bold tabular-nums", m.margin === null ? "" : positive ? "text-success" : "text-danger")}>
          {m.margin === null ? "—" : `${positive ? "+" : ""}${formatEuro(m.margin)}`}
          {m.marginPct !== null && <span className="ml-2 text-sm font-semibold">{formatPercent(m.marginPct)}</span>}
        </p>
        {vatRegime === "marge" && m.vatDue !== null && (
          <p className="mt-1 text-xs text-muted-foreground">
            TVA sur marge : {formatEuro(m.vatDue, true)} · marge nette {formatEuro(m.netMargin, true)}
          </p>
        )}
        {vatRegime === "normal" && m.vatDue !== null && (
          <p className="mt-1 text-xs text-muted-foreground">Régime normal : TVA collectée {formatEuro(m.vatDue, true)}</p>
        )}
      </div>
    </div>
  );
}
