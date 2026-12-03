import Image from "next/image";
import { cn } from "@/lib/utils";

/** Logo Ares Motors (monogramme orange, fond transparent). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("grid h-9 w-12 shrink-0 place-items-center", className)}>
      <Image src="/brand/ares-mark.png" alt="" width={600} height={277} className="h-auto w-full" priority />
    </span>
  );
}

/** Nom de marque, dans la typographie large du logo. */
export function BrandName({ className, sub = true }: { className?: string; sub?: boolean }) {
  return (
    <div className={cn("min-w-0 leading-tight", className)}>
      <p className="truncate font-brand text-[12.5px] tracking-[0.1em] text-primary uppercase">Ares Motors</p>
      {sub && <p className="truncate font-brand text-[7.5px] tracking-[0.16em] text-muted-foreground uppercase">Vehicle Transport</p>}
    </div>
  );
}

export function Brand({ hideTextWhenCollapsed = false }: { hideTextWhenCollapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark />
      <BrandName className={cn(hideTextWhenCollapsed && "sidebar-collapsed:hidden")} />
    </div>
  );
}
