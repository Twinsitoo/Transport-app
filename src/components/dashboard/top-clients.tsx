import type { ClientRevenue } from "@/lib/data/dashboard-compute";
import { formatEuro } from "@/lib/format";

/** Top 5 clients : barres horizontales HTML (lisibles, accessibles, sans légende). */
export function TopClients({ data }: { data: ClientRevenue[] }) {
  const max = Math.max(1, ...data.map((d) => d.revenue));
  if (!data.length) return <p className="py-10 text-center text-sm text-muted-foreground">Pas encore de facturation.</p>;
  return (
    <ol className="space-y-3.5">
      {data.map((c, i) => (
        <li key={c.id} className="group">
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="text-xs font-semibold text-muted-foreground tabular-nums">{i + 1}</span>
              <span className="truncate font-medium">{c.name}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{formatEuro(c.revenue)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-foreground/[0.06]">
            <div
              className="h-full rounded-full bg-[var(--viz-1)] transition-[filter] group-hover:brightness-110"
              style={{ width: `${(100 * c.revenue) / max}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
