"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MonthRevenue } from "@/lib/data/dashboard-compute";
import { formatEuro } from "@/lib/format";
import { ChartLegend, euroShort, GlassTooltip } from "./chart-tooltip";

const T = "var(--viz-1)";
const V = "var(--viz-2)";

/** CA mensuel sur 12 mois : barres empilées transport / VO. */
export function RevenueChart({ data }: { data: MonthRevenue[] }) {
  const lastKey = data.at(-1)?.key;
  return (
    <div>
      <ChartLegend items={[{ label: "Transport", color: T }, { label: "Véhicules d'occasion", color: V }]} />
      <div className="mt-3 h-[280px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--viz-axis)", fontSize: 11 }}
              interval="preserveStartEnd"
              minTickGap={8}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={52}
              tick={{ fill: "var(--viz-axis)", fontSize: 11 }}
              tickFormatter={euroShort}
            />
            <Tooltip
              cursor={{ fill: "var(--viz-grid)", radius: 6 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0].payload as MonthRevenue;
                return (
                  <GlassTooltip
                    title={row.key === lastKey ? `${row.label} (mois en cours)` : row.label}
                    rows={[
                      { label: "Transport", value: formatEuro(row.transport), color: T },
                      { label: "VO", value: formatEuro(row.vo), color: V },
                    ]}
                    footer={`Total HT : ${formatEuro(row.transport + row.vo)}`}
                  />
                );
              }}
            />
            <Bar dataKey="transport" stackId="ca" fill={T} stroke="var(--viz-surface)" strokeWidth={1} maxBarSize={34} />
            <Bar
              dataKey="vo"
              stackId="ca"
              fill={V}
              stroke="var(--viz-surface)"
              strokeWidth={1}
              radius={[4, 4, 0, 0]}
              maxBarSize={34}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Chiffre d&apos;affaires mensuel HT</caption>
        <thead>
          <tr><th>Mois</th><th>Transport</th><th>VO</th></tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}><td>{d.label}</td><td>{formatEuro(d.transport)}</td><td>{formatEuro(d.vo)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
