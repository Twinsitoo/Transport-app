import { CarFront, FileWarning, IdCard, Receipt, Timer, Truck, type LucideIcon } from "lucide-react";
import type { Alert } from "@/lib/data/types";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const ICONS: Record<Alert["type"], LucideIcon> = {
  driver_document: IdCard,
  truck_deadline: Truck,
  stock_dormant: CarFront,
  mission_late: Timer,
  invoice_overdue: Receipt,
  document_expiring: FileWarning,
};

const LABELS: Record<Alert["type"], string> = {
  driver_document: "Chauffeur",
  truck_deadline: "Flotte",
  stock_dormant: "Stock dormant",
  mission_late: "Retard",
  invoice_overdue: "Impayé",
  document_expiring: "Document",
};

/** Panneau d'alertes : critiques (rouge) puis à surveiller (ambre), avec icône + libellé. */
export function AlertsPanel({ alerts, max = 7 }: { alerts: Alert[]; max?: number }) {
  if (!alerts.length) {
    return <p className="py-10 text-center text-sm text-muted-foreground">Aucune alerte. Tout est en ordre.</p>;
  }
  const shown = alerts.slice(0, max);
  return (
    <div>
      <ul className="space-y-2">
        {shown.map((a) => {
          const Icon = ICONS[a.type];
          const danger = a.severity === "danger";
          return (
            <li
              key={`${a.type}-${a.entity_id}-${a.title}`}
              className={cn(
                "flex items-start gap-3 rounded-xl p-2.5 ring-1",
                danger ? "bg-danger/[0.08] ring-danger/20" : "bg-vo/[0.08] ring-vo/20",
              )}
            >
              <Icon className={cn("mt-0.5 size-4 shrink-0", danger ? "text-danger" : "text-vo")} />
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-snug">{a.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  <span className={cn("font-medium", danger ? "text-danger" : "text-vo")}>
                    {danger ? "Critique" : "À surveiller"}
                  </span>
                  {" · "}
                  {LABELS[a.type]}
                  {a.due_date && ` · échéance ${formatDate(a.due_date)}`}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      {alerts.length > max && (
        <p className="mt-3 text-center text-xs text-muted-foreground">+ {alerts.length - max} autres alertes</p>
      )}
    </div>
  );
}
