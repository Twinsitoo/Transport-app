"use client";

import {
  BarChart3,
  CalendarClock,
  CarFront,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  FileText,
  Loader2,
  Play,
  Receipt,
  Send,
  Settings2,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, inputClass } from "@/components/forms/field";
import { GlassCard, StatusBadge } from "@/components/glass";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { runScheduledNow, saveAutomationSettings, testAutomation, toggleAutomation } from "@/lib/automations/actions";
import { AUTOMATION_CATALOG, CATEGORY_LABELS, type AutomationCategory, type CatalogEntry } from "@/lib/automations/catalog";
import type { JobResult } from "@/lib/automations/jobs";
import type { AutomationView } from "@/lib/data/automations";
import type { AutomationLog } from "@/lib/data/types";
import { formatDateTime } from "@/lib/format";
import { AUTOMATION_STATUS } from "@/lib/status";
import { cn } from "@/lib/utils";

const CATEGORY_ICONS: Record<AutomationCategory, LucideIcon> = {
  transport: Truck,
  facturation: Receipt,
  flotte: CalendarClock,
  vo: CarFront,
  reporting: BarChart3,
};

const SOURCE_LABELS: Record<string, string> = { app: "Action", cron: "Planifiée", manuel: "Test", "n8n-callback": "Retour n8n" };

function Switch({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
        checked ? "bg-success" : "bg-foreground/20",
      )}
    >
      <span className={cn("inline-block size-5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-5.5" : "translate-x-0.5")} />
    </button>
  );
}

function LogRow({ log }: { log: AutomationLog }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-xl bg-foreground/[0.03] ring-1 ring-border">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm">
        {log.status === "success" ? <CircleCheck className="size-4 shrink-0 text-success" /> : <CircleAlert className="size-4 shrink-0 text-danger" />}
        <span className="min-w-0 flex-1">
          <span className="tabular-nums">{formatDateTime(log.created_at)}</span>
          <span className="text-muted-foreground"> · {SOURCE_LABELS[log.source] ?? log.source}</span>
          {log.error && <span className="text-danger"> · {log.error}</span>}
        </span>
        {log.http_status !== null && <span className="text-xs text-muted-foreground tabular-nums">{log.http_status}</span>}
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-2 border-t border-border px-3 py-2">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase">Données envoyées</p>
          <pre className="max-h-48 overflow-auto rounded-lg bg-background/60 p-2 text-[11px] leading-relaxed">{JSON.stringify(log.payload, null, 2)}</pre>
          <p className="text-[11px] font-semibold text-muted-foreground uppercase">Réponse</p>
          <pre className="max-h-32 overflow-auto rounded-lg bg-background/60 p-2 text-[11px] leading-relaxed">{JSON.stringify(log.response, null, 2)}</pre>
        </div>
      )}
    </li>
  );
}

function DetailsSheet({
  automation,
  entry,
  logs,
  open,
  onOpenChange,
  demo,
}: {
  automation: AutomationView;
  entry: CatalogEntry;
  logs: AutomationLog[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
  demo: boolean;
}) {
  const days = automation.config.days;
  const [url, setUrl] = useState(automation.webhook_url ?? "");
  const [daysText, setDaysText] = useState(Array.isArray(days) ? days.join(", ") : days !== undefined ? String(days) : "");
  const [saving, startSave] = useTransition();
  const [testing, startTest] = useTransition();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto border-border bg-popover p-0 backdrop-blur-2xl data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <div className="space-y-5 p-5">
          <div>
            <SheetTitle className="text-lg font-semibold">{automation.name}</SheetTitle>
            <SheetDescription className="mt-1 text-sm text-muted-foreground">{entry.description}</SheetDescription>
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-foreground/[0.06] px-2.5 py-1 text-xs">
              <Play className="size-3" /> {entry.trigger}
            </p>
          </div>

          <form
            className="space-y-3 rounded-2xl bg-foreground/[0.03] p-4 ring-1 ring-border"
            onSubmit={(e) => {
              e.preventDefault();
              startSave(async () => {
                const res = await saveAutomationSettings(automation.id, { webhook_url: url, days: daysText });
                if (res.ok) toast.success("Réglages enregistrés");
                else toast.error(res.error);
              });
            }}
          >
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Settings2 className="size-4" /> Réglages
            </p>
            <Field
              label="URL du webhook n8n"
              hint={<code className="text-[10px]">{automation.env_name}</code>}
            >
              <input className={inputClass} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Laisser vide pour utiliser la variable d'environnement" />
            </Field>
            {entry.config && (
              <Field label={entry.config.label} hint={entry.config.kind === "days" ? <span className="text-[10px]">séparés par des virgules</span> : undefined}>
                <input className={inputClass} value={daysText} onChange={(e) => setDaysText(e.target.value)} />
              </Field>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" className="rounded-lg" disabled={saving}>
                {saving && <Loader2 className="animate-spin" />} Enregistrer
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-lg"
                disabled={testing}
                onClick={() =>
                  startTest(async () => {
                    const res = await testAutomation(automation.id);
                    if (!res.ok) return void toast.error(res.error);
                    const r = res.data!;
                    if (r.status === "success") toast.success(demo ? "Test simulé (mode démo)" : `Webhook appelé (HTTP ${r.httpStatus})`);
                    else if (r.status === "error") toast.error("Échec du webhook", { description: r.error });
                    else toast.info(r.reason);
                  })
                }
              >
                {testing ? <Loader2 className="animate-spin" /> : <Send />} Envoyer un test
              </Button>
            </div>
          </form>

          <div>
            <p className="mb-2 text-sm font-semibold">Données envoyées à n8n</p>
            <pre className="max-h-56 overflow-auto rounded-xl bg-background/60 p-3 text-[11px] leading-relaxed ring-1 ring-border">
              {JSON.stringify({ event: automation.key, sent_at: "…", company_id: "…", data: entry.example }, null, 2)}
            </pre>
            {entry.callback && (
              <>
                <p className="mt-3 mb-2 text-sm font-semibold">
                  Retour attendu : <code className="text-xs font-normal">POST /api/webhooks/n8n/{automation.key}</code>
                </p>
                <pre className="overflow-auto rounded-xl bg-background/60 p-3 text-[11px] leading-relaxed ring-1 ring-border">{JSON.stringify(entry.callback, null, 2)}</pre>
              </>
            )}
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold">Journal des exécutions ({logs.length})</p>
            {logs.length ? (
              <ul className="space-y-1.5">
                {logs.map((l) => (
                  <LogRow key={l.id} log={l} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Aucune exécution pour l&apos;instant.</p>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function AutomationCard({ a, entry, logs, demo }: { a: AutomationView; entry: CatalogEntry; logs: AutomationLog[]; demo: boolean }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const Icon = CATEGORY_ICONS[entry.category];
  const missingWebhook = a.is_active && !a.configured && !demo;

  return (
    <GlassCard interactive accent={a.is_active ? "success" : "none"} className={cn(!a.is_active && "opacity-75")}>
      <div className="flex items-start gap-3">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl ring-1", a.is_active ? "bg-success/12 text-success ring-success/30" : "bg-foreground/[0.06] text-muted-foreground ring-border")}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-semibold">{a.name}</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">{entry.trigger}</p>
            </div>
            <Switch
              checked={a.is_active}
              label={`${a.is_active ? "Désactiver" : "Activer"} ${a.name}`}
              disabled={pending}
              onChange={(v) =>
                start(async () => {
                  const res = await toggleAutomation(a.id, v);
                  if (res.ok) toast.success(`${a.name} ${v ? "activée" : "désactivée"}`);
                  else toast.error(res.error);
                })
              }
            />
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{entry.description}</p>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            {entry.scheduled && (
              <span className="inline-flex items-center gap-1 rounded-full bg-violet/12 px-2 py-0.5 text-violet ring-1 ring-violet/25">
                <CalendarClock className="size-3" /> Planifiée
              </span>
            )}
            {a.last_status ? (
              <span className="inline-flex items-center gap-1.5">
                <StatusBadge map={AUTOMATION_STATUS} status={a.last_status} />
                <span className="text-muted-foreground">{formatDateTime(a.last_run_at)}</span>
              </span>
            ) : (
              <span className="text-muted-foreground">Jamais exécutée</span>
            )}
            <span className="text-muted-foreground tabular-nums">
              {a.runs_7d} exécution{a.runs_7d > 1 ? "s" : ""} / 7 j
              {a.errors_7d > 0 && <span className="text-danger"> · {a.errors_7d} erreur{a.errors_7d > 1 ? "s" : ""}</span>}
            </span>
          </div>

          {missingWebhook && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-vo">
              <CircleAlert className="size-3.5" /> Webhook non configuré ({a.env_name})
            </p>
          )}

          <button type="button" onClick={() => setOpen(true)} className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
            <FileText className="size-3.5" /> Réglages, données et journal
          </button>
        </div>
      </div>
      <DetailsSheet automation={a} entry={entry} logs={logs} open={open} onOpenChange={setOpen} demo={demo} />
    </GlassCard>
  );
}

/** Centre d'automatisations : cartes par catégorie, activation, réglages, journal. */
export function AutomationCenter({
  automations,
  logsById,
  demo,
}: {
  automations: AutomationView[];
  logsById: Record<string, AutomationLog[]>;
  demo: boolean;
}) {
  const [running, start] = useTransition();
  const [report, setReport] = useState<JobResult[] | null>(null);
  const byKey = new Map(automations.map((a) => [a.key, a]));
  const categories = [...new Set(AUTOMATION_CATALOG.map((c) => c.category))];

  return (
    <div className="space-y-6">
      <GlassCard className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold">Tâches planifiées</p>
          <p className="text-sm text-muted-foreground">
            Exécutées chaque matin à 7 h (relances, échéances, stock dormant, rapport du lundi). Vous pouvez les lancer maintenant.
          </p>
        </div>
        <Button
          className="h-9 shrink-0 rounded-xl"
          disabled={running}
          onClick={() =>
            start(async () => {
              const res = await runScheduledNow();
              if (!res.ok) return void toast.error(res.error);
              setReport(res.data ?? []);
              const n = (res.data ?? []).reduce((s, r) => s + r.triggered, 0);
              toast.success(n ? `${n} envoi${n > 1 ? "s" : ""} déclenché${n > 1 ? "s" : ""}` : "Rien à envoyer aujourd'hui");
            })
          }
        >
          {running ? <Loader2 className="animate-spin" /> : <Play />} Exécuter maintenant
        </Button>
      </GlassCard>

      {report && (
        <GlassCard>
          <p className="mb-3 text-sm font-semibold">Résultat de l&apos;exécution</p>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {report.map((r) => (
              <li key={r.key} className="rounded-xl bg-foreground/[0.03] p-3 text-sm ring-1 ring-border">
                <p className="flex items-center justify-between gap-2 font-medium">
                  {r.label}
                  <span className={cn("rounded-full px-2 text-xs tabular-nums", r.triggered ? "bg-success/15 text-success" : "bg-foreground/[0.06] text-muted-foreground")}>
                    {r.triggered}
                  </span>
                </p>
                <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                  {r.details.slice(0, 6).map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                  {r.details.length > 6 && <li>+ {r.details.length - 6} autres</li>}
                  {!r.details.length && <li>Rien à traiter</li>}
                </ul>
              </li>
            ))}
          </ul>
        </GlassCard>
      )}

      {categories.map((cat) => (
        <section key={cat}>
          <h2 className="mb-3 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">{CATEGORY_LABELS[cat]}</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {AUTOMATION_CATALOG.filter((c) => c.category === cat).map((entry) => {
              const a = byKey.get(entry.key);
              if (!a) return null;
              return <AutomationCard key={a.id} a={a} entry={entry} logs={logsById[a.id] ?? []} demo={demo} />;
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
