"use client";

import { CircleAlert, CircleCheck, Loader2, Save } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CopyLinkButton } from "@/components/data/copy-button";
import { inputClass } from "@/components/forms/field";
import { GlassCard, GlassCardHeader } from "@/components/glass";
import { Button } from "@/components/ui/button";
import type { AutomationView } from "@/lib/data/automations";
import { saveWebhookUrls } from "@/lib/settings/actions";
import { cn } from "@/lib/utils";

/** URL des 11 webhooks n8n (édition groupée) + configuration générale. */
export function WebhooksPanel({
  automations,
  secretSet,
  cronSecretSet,
  demo,
}: {
  automations: AutomationView[];
  secretSet: boolean;
  cronSecretSet: boolean;
  demo: boolean;
}) {
  const [urls, setUrls] = useState<Record<string, string>>(() => Object.fromEntries(automations.map((a) => [a.id, a.webhook_url ?? ""])));
  const [pending, start] = useTransition();
  const dirty = automations.some((a) => (a.webhook_url ?? "") !== urls[a.id]);

  return (
    <div className="space-y-4">
      <GlassCard>
        <GlassCardHeader title="Configuration générale" />
        <ul className="space-y-2 text-sm">
          {[
            [secretSet, "Secret partagé N8N_WEBHOOK_SECRET", "Envoyé à n8n (X-Webhook-Secret) et exigé sur les retours."],
            [cronSecretSet, "Secret de la tâche quotidienne CRON_SECRET", "Protège /api/cron (Vercel Cron)."],
          ].map(([ok, label, hint]) => (
            <li key={String(label)} className="flex items-start gap-2">
              {ok ? <CircleCheck className="mt-0.5 size-4 text-success" /> : <CircleAlert className={cn("mt-0.5 size-4", demo ? "text-muted-foreground" : "text-danger")} />}
              <span>
                <span className="font-medium">{label}</span> {ok ? "défini" : demo ? "non requis en démo" : "manquant"}
                <span className="block text-xs text-muted-foreground">{hint}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Adresse de retour pour n8n :</span>
          <code className="rounded-lg bg-foreground/[0.06] px-2 py-1 text-xs">/api/webhooks/n8n/&lt;clé&gt;</code>
          <CopyLinkButton path="/api/webhooks/n8n/" label="Copier l'adresse" className="h-8 text-xs" />
        </div>
      </GlassCard>

      <GlassCard>
        <GlassCardHeader
          title="URL des webhooks"
          description="Laisser vide pour utiliser la variable d'environnement correspondante"
          action={
            <Link href="/automatisations" className="text-xs font-medium text-primary hover:underline">
              Journal et tests →
            </Link>
          }
        />
        <div className="space-y-2">
          {automations.map((a) => {
            const fromEnv = !urls[a.id] && a.configured && !a.webhook_url;
            return (
              <div key={a.id} className="grid gap-2 rounded-xl bg-foreground/[0.03] p-3 ring-1 ring-border lg:grid-cols-[240px_1fr] lg:items-center">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <span className={cn("size-2 shrink-0 rounded-full", a.is_active ? "bg-success" : "bg-foreground/25")} title={a.is_active ? "Active" : "Désactivée"} />
                    {a.name}
                  </p>
                  <p className="truncate font-mono text-[11px] text-muted-foreground">{a.env_name}</p>
                </div>
                <div>
                  <input
                    aria-label={`URL du webhook ${a.name}`}
                    className={cn(inputClass, "h-9 font-mono text-xs")}
                    placeholder={fromEnv ? "Défini par la variable d'environnement" : "https://n8n.exemple.fr/webhook/…"}
                    value={urls[a.id]}
                    onChange={(e) => setUrls((u) => ({ ...u, [a.id]: e.target.value }))}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            className="h-10 rounded-xl px-5"
            disabled={pending || !dirty}
            onClick={() =>
              start(async () => {
                const res = await saveWebhookUrls(automations.map((a) => ({ id: a.id, url: urls[a.id] })));
                if (res.ok) toast.success("URL des webhooks enregistrées");
                else toast.error(res.error);
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : <Save />} Enregistrer
          </Button>
        </div>
      </GlassCard>
    </div>
  );
}
