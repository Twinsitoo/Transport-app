import type { LucideIcon } from "lucide-react";
import { CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { GlassCard, type Accent } from "./glass-card";
import { PageHeader } from "./page-header";

const accentText: Record<Accent, string> = {
  transport: "text-transport bg-transport/15 ring-transport/30",
  vo: "text-vo bg-vo/15 ring-vo/30",
  success: "text-success bg-success/15 ring-success/30",
  danger: "text-danger bg-danger/15 ring-danger/30",
  violet: "text-violet bg-violet/15 ring-violet/30",
  none: "text-foreground bg-foreground/10 ring-foreground/15",
};

/** Page temporaire d'un module pas encore construit. */
export function ModulePlaceholder({
  title,
  description,
  icon: Icon,
  accent = "transport",
  features,
  step,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  accent?: Accent;
  features: string[];
  step: string;
}) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <GlassCard className="mx-auto max-w-2xl p-8">
        <div className="flex flex-col items-center text-center">
          <span className={cn("grid size-14 place-items-center rounded-2xl ring-1", accentText[accent])}>
            <Icon className="size-7" />
          </span>
          <p className="mt-4 text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">{step}</p>
          <h2 className="mt-1 text-lg font-semibold">Module en cours de construction</h2>
        </div>
        <ul className="mt-6 grid gap-2 sm:grid-cols-2">
          {features.map((f) => (
            <li key={f} className="flex items-start gap-2 rounded-xl bg-foreground/[0.03] p-3 text-sm">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </GlassCard>
    </>
  );
}
