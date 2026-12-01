import { cn } from "@/lib/utils";

export type Accent = "transport" | "vo" | "success" | "danger" | "violet" | "none";

const glowByAccent: Record<Accent, string> = {
  transport: "hover:shadow-[0_12px_40px_-12px_var(--transport)] hover:border-transport/40",
  vo: "hover:shadow-[0_12px_40px_-12px_var(--vo)] hover:border-vo/40",
  success: "hover:shadow-[0_12px_40px_-12px_var(--success)] hover:border-success/40",
  danger: "hover:shadow-[0_12px_40px_-12px_var(--danger)] hover:border-danger/40",
  violet: "hover:shadow-[0_12px_40px_-12px_var(--violet)] hover:border-violet/40",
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
        interactive && cn("transition-all duration-300 ease-out hover:-translate-y-1", glowByAccent[accent]),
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
