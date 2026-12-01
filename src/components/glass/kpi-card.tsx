import type { LucideIcon } from "lucide-react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedCounter, type CounterFormat } from "./animated-counter";
import { GlassCard, type Accent } from "./glass-card";

const iconTone: Record<Accent, string> = {
  transport: "bg-transport/15 text-transport ring-transport/30",
  vo: "bg-vo/15 text-vo ring-vo/30",
  success: "bg-success/15 text-success ring-success/30",
  danger: "bg-danger/15 text-danger ring-danger/30",
  violet: "bg-violet/15 text-violet ring-violet/30",
  none: "bg-foreground/10 text-foreground ring-foreground/15",
};

export type KpiCardProps = {
  label: string;
  value: number;
  format?: CounterFormat;
  icon: LucideIcon;
  accent?: Accent;
  /** Variation en % par rapport à la période précédente. */
  trend?: number;
  /** Une hausse est-elle une bonne nouvelle ? (faux pour les retards, impayés…) */
  trendPositiveIsGood?: boolean;
  hint?: string;
  className?: string;
};

export function KpiCard({
  label,
  value,
  format = "number",
  icon: Icon,
  accent = "transport",
  trend,
  trendPositiveIsGood = true,
  hint,
  className,
}: KpiCardProps) {
  const good = trend === undefined ? null : trend >= 0 === trendPositiveIsGood;
  const TrendIcon = trend !== undefined && trend < 0 ? TrendingDown : TrendingUp;

  return (
    <GlassCard interactive accent={accent} className={cn("group", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-xl ring-1 transition-transform duration-300 group-hover:scale-110",
            iconTone[accent],
          )}
        >
          <Icon className="size-4.5" />
        </span>
      </div>
      <AnimatedCounter
        value={value}
        format={format}
        className="mt-2 block text-3xl font-bold tracking-tight tabular-nums"
      />
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        {trend !== undefined && (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 font-medium whitespace-nowrap",
              good ? "bg-success/15 text-success" : "bg-danger/15 text-danger",
            )}
          >
            <TrendIcon className="size-3" />
            {trend > 0 ? "+" : ""}
            {trend.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %
          </span>
        )}
        {hint && <span className="text-muted-foreground">{hint}</span>}
      </div>
    </GlassCard>
  );
}
