"use client";

import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { VehicleMarginPoint } from "@/lib/data/dashboard-compute";
import { formatDate, formatEuro, formatPercent } from "@/lib/format";
import { euroShort, GlassTooltip } from "./chart-tooltip";

/** Marge brute par véhicule vendu (10 dernières ventes). */
export function MarginChart({ data }: { data: VehicleMarginPoint[] }) {
  if (!data.length) {
    return <p className="py-16 text-center text-sm text-muted-foreground">Aucune vente pour le moment.</p>;
  }
  const avg = Math.round(data.reduce((s, d) => s + d.margin, 0) / data.length);
  return (
    <div>
      <p className="text-xs text-muted-foreground">
        Marge moyenne : <span className="font-semibold text-foreground">{formatEuro(avg)}</span>
      </p>
      <div className="mt-3 h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--viz-axis)", fontSize: 10 }}
              interval={0}
              angle={-30}
              textAnchor="end"
              height={46}
            />
            <YAxis tickLine={false} axisLine={false} width={48} tick={{ fill: "var(--viz-axis)", fontSize: 11 }} tickFormatter={euroShort} />
            <ReferenceLine y={0} stroke="var(--viz-axis)" strokeOpacity={0.4} />
            <Tooltip
              cursor={{ fill: "var(--viz-grid)", radius: 6 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0].payload as VehicleMarginPoint;
                return (
                  <GlassTooltip
                    title={p.label}
                    rows={[
                      { label: "Marge brute", value: formatEuro(p.margin) },
                      { label: "Taux de marge", value: formatPercent(p.pct) },
                    ]}
                    footer={`Vendu le ${formatDate(p.soldAt)}`}
                  />
                );
              }}
            />
            <Bar dataKey="margin" radius={[4, 4, 0, 0]} maxBarSize={28}>
              {data.map((d) => (
                <Cell key={d.id} fill={d.margin >= 0 ? "var(--viz-positive)" : "var(--viz-negative)"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Marge par véhicule vendu</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.id}><td>{d.label}</td><td>{formatEuro(d.margin)}</td><td>{formatPercent(d.pct)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
