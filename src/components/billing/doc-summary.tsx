import { computeTotals } from "@/lib/billing/totals";
import type { DocLine } from "@/lib/data/types";
import type { ClientDoc } from "@/lib/data/billing";
import { formatEuro } from "@/lib/format";

/** Lecture seule des lignes et totaux d'un document émis. */
export function DocSummary({ lines, marge = false }: { lines: DocLine[]; marge?: boolean }) {
  const totals = computeTotals(lines);
  return (
    <div>
      <div className="-mx-5 overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="py-2 pl-5 font-medium">Désignation</th>
              <th className="py-2 text-right font-medium">Qté</th>
              <th className="py-2 text-right font-medium">{marge ? "Prix" : "P.U. HT"}</th>
              {!marge && <th className="py-2 text-right font-medium">TVA</th>}
              <th className="py-2 pr-5 text-right font-medium">{marge ? "Montant" : "Total HT"}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id} className="border-b border-border/60">
                <td className="py-2.5 pl-5">
                  {l.label}
                  {l.description && <span className="block text-xs text-muted-foreground">{l.description}</span>}
                </td>
                <td className="py-2.5 text-right tabular-nums">{l.quantity.toLocaleString("fr-FR")}</td>
                <td className="py-2.5 text-right tabular-nums">{formatEuro(l.unit_price_ht, true)}</td>
                {!marge && <td className="py-2.5 text-right tabular-nums">{l.vat_rate.toLocaleString("fr-FR")} %</td>}
                <td className="py-2.5 pr-5 text-right font-medium tabular-nums">{formatEuro(l.total_ht, true)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 ml-auto w-full max-w-xs space-y-1 text-sm">
        {!marge && (
          <>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total HT</span>
              <span className="tabular-nums">{formatEuro(totals.total_ht, true)}</span>
            </div>
            {totals.byRate.map((r) => (
              <div key={r.rate} className="flex justify-between">
                <span className="text-muted-foreground">TVA {r.rate.toLocaleString("fr-FR")} %</span>
                <span className="tabular-nums">{formatEuro(r.vat, true)}</span>
              </div>
            ))}
          </>
        )}
        <div className="flex justify-between border-t border-border pt-2 text-base font-bold">
          <span>{marge ? "Total à payer" : "Total TTC"}</span>
          <span className="tabular-nums">{formatEuro(totals.total_ttc, true)}</span>
        </div>
      </div>
      {marge && (
        <p className="mt-3 text-xs text-muted-foreground">Régime particulier — biens d&apos;occasion (art. 297 A et 297 E du CGI).</p>
      )}
    </div>
  );
}

export function ClientCard({ client, fallback }: { client: ClientDoc | null; fallback?: string | null }) {
  if (!client) return <p className="text-sm text-muted-foreground">{fallback || "Particulier (hors CRM)"}</p>;
  return (
    <div className="text-sm">
      <p className="font-semibold">{client.display_name}</p>
      <p className="text-muted-foreground">
        {[client.address, [client.postal_code, client.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")}
      </p>
      <p className="text-muted-foreground">{[client.email, client.phone].filter(Boolean).join(" · ")}</p>
    </div>
  );
}
