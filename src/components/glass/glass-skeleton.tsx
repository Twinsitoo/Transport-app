import { cn } from "@/lib/utils";
import { GlassCard } from "./glass-card";

/** Bloc de chargement avec reflet qui défile. */
export function Shimmer({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-lg bg-foreground/[0.06]",
        "after:absolute after:inset-0 after:-translate-x-full after:animate-[shimmer_1.6s_infinite]",
        "after:bg-gradient-to-r after:from-transparent after:via-foreground/[0.07] after:to-transparent",
        className,
      )}
    />
  );
}

export function KpiSkeleton() {
  return (
    <GlassCard>
      <Shimmer className="h-3 w-24" />
      <Shimmer className="mt-4 h-8 w-32" />
      <Shimmer className="mt-3 h-3 w-20" />
    </GlassCard>
  );
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <GlassCard className={className}>
      <Shimmer className="h-4 w-40" />
      <Shimmer className="mt-5 h-48 w-full" />
    </GlassCard>
  );
}
