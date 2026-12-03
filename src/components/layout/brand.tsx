import { Truck } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-transport to-violet text-white shadow-[0_6px_20px_-6px_var(--transport)]",
        className,
      )}
    >
      <Truck className="size-4.5" />
    </span>
  );
}

export function Brand({ hideTextWhenCollapsed = false }: { hideTextWhenCollapsed?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <BrandMark />
      <div className={cn("min-w-0 leading-tight", hideTextWhenCollapsed && "sidebar-collapsed:hidden")}>
        <p className="truncate text-sm font-bold tracking-tight">AutoFlow</p>
        <p className="truncate text-[11px] text-muted-foreground">Trajets &amp; carburant</p>
      </div>
    </div>
  );
}
