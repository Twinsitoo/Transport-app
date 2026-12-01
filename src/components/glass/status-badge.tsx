import { cn } from "@/lib/utils";
import type { StatusDef, Tone } from "@/lib/status";

const toneClass: Record<Tone, string> = {
  cyan: "bg-cyan-500/15 text-cyan-700 ring-cyan-500/30 dark:text-cyan-300",
  amber: "bg-amber-500/15 text-amber-700 ring-amber-500/30 dark:text-amber-300",
  green: "bg-emerald-500/15 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300",
  red: "bg-rose-500/15 text-rose-700 ring-rose-500/30 dark:text-rose-300",
  violet: "bg-violet-500/15 text-violet-700 ring-violet-500/30 dark:text-violet-300",
  blue: "bg-blue-500/15 text-blue-700 ring-blue-500/30 dark:text-blue-300",
  slate: "bg-slate-500/15 text-slate-700 ring-slate-500/30 dark:text-slate-300",
  pink: "bg-pink-500/15 text-pink-700 ring-pink-500/30 dark:text-pink-300",
};

const dotClass: Record<Tone, string> = {
  cyan: "bg-cyan-400",
  amber: "bg-amber-400",
  green: "bg-emerald-400",
  red: "bg-rose-400",
  violet: "bg-violet-400",
  blue: "bg-blue-400",
  slate: "bg-slate-400",
  pink: "bg-pink-400",
};

/**
 * Badge de statut générique.
 * Usage : <StatusBadge map={MISSION_STATUS} status={mission.status} />
 */
export function StatusBadge<K extends string>({
  map,
  status,
  pulse = false,
  className,
}: {
  map: Record<K, StatusDef>;
  status: K;
  pulse?: boolean;
  className?: string;
}) {
  const def: StatusDef = map[status] ?? { label: status, tone: "slate" };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
        toneClass[def.tone],
        className,
      )}
    >
      <span className="relative flex size-1.5">
        {pulse && (
          <span className={cn("absolute inline-flex size-full animate-ping rounded-full opacity-75", dotClass[def.tone])} />
        )}
        <span className={cn("relative inline-flex size-1.5 rounded-full", dotClass[def.tone])} />
      </span>
      {def.label}
    </span>
  );
}
