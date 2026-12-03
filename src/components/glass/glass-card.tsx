import { cn } from "@/lib/utils";

export type Accent = "transport" | "vo" | "success" | "danger" | "violet" | "none";

const glowByAccent: Record<Accent, string> = {
  transport: "hover:border-foreground/20",
  vo: "hover:border-foreground/20",
  success: "hover:border-foreground/20",
  danger: "hover:border-foreground/20",
  violet: "hover:border-foreground/20",
  none: "hover:border-foreground/20",
};

type GlassCardProps = React.ComponentProps<"div"> & {
  /** Léger soulèvement + halo au survol. */
  interactive?: boolean;
  accent?: Accent;
  /** Supprime le padding par défaut. */
  flush?: boolean;
};

export function GlassCard({
  className,
  interactive = false,
  accent = "none",
  flush = false,
  children,
  ...props
}: GlassCardProps) {
  return (
    <div
      data-slot="glass-card"
      className={cn(
        "glass glass-highlight rounded-2xl",
        !flush && "p-5",
        interactive && cn("transition-colors", glowByAccent[accent]),
        className,
      )}
      {...props}
    >
      <div className="relative h-full">{children}</div>
    </div>
  );
}

export function GlassCardHeader({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}
