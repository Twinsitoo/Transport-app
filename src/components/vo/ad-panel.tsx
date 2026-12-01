"use client";

import { Check, Copy, Loader2, Save, Sparkles } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, inputClass, textareaClass } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { generateAd, saveAd } from "@/lib/vo/actions";

/** Annonce : génération (IA via n8n, sinon modèle), édition, copie pour Leboncoin / La Centrale. */
export function AdPanel({
  vehicleId,
  initialTitle,
  initialText,
  generatedAt,
}: {
  vehicleId: string;
  initialTitle: string | null;
  initialText: string | null;
  generatedAt: string | null;
}) {
  const [title, setTitle] = useState(initialTitle ?? "");
  const [text, setText] = useState(initialText ?? "");
  const [source, setSource] = useState<"ia" | "modele" | null>(null);
  const [copied, setCopied] = useState(false);
  const [generating, startGen] = useTransition();
  const [saving, startSave] = useTransition();
  const dirty = title !== (initialTitle ?? "") || text !== (initialText ?? "");

  function generate() {
    if (text && !window.confirm("Remplacer le texte actuel par une nouvelle proposition ?")) return;
    startGen(async () => {
      const res = await generateAd(vehicleId);
      if (!res.ok || !res.data) return void toast.error(res.ok ? "Génération impossible" : res.error);
      setTitle(res.data.title);
      setText(res.data.text);
      setSource(res.data.source);
      toast.success(res.data.source === "ia" ? "Annonce rédigée par l'IA" : "Annonce générée à partir du modèle", {
        description: "Relisez-la puis enregistrez.",
      });
    });
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button type="button" onClick={generate} disabled={generating} className="h-9 rounded-xl bg-gradient-to-r from-vo to-violet text-white hover:opacity-90">
          {generating ? <Loader2 className="animate-spin" /> : <Sparkles />}
          {text ? "Régénérer l'annonce" : "Générer l'annonce"}
        </Button>
        {source === "modele" && (
          <span className="text-xs text-muted-foreground">Webhook IA non configuré : modèle standard utilisé.</span>
        )}
        {!source && generatedAt && <span className="text-xs text-muted-foreground">Enregistrée le {formatDateTime(generatedAt)}</span>}
      </div>

      <Field label="Titre" hint={<span className="tabular-nums">{title.length}/100</span>}>
        <input className={inputClass} maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Marque Modèle Version (année)" />
      </Field>
      <Field label="Texte de l'annonce" className="mt-3" hint={<span className="tabular-nums">{text.length} caractères</span>}>
        <textarea className={`${textareaClass} min-h-72 font-mono text-[13px] leading-relaxed`} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>

      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-9 rounded-xl"
          disabled={!text}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(`${title}\n\n${text}`);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              toast.error("Copie impossible");
            }
          }}
        >
          {copied ? <Check className="text-success" /> : <Copy />} Copier
        </Button>
        <Button
          type="button"
          className="h-9 rounded-xl"
          disabled={saving || !dirty}
          onClick={() =>
            startSave(async () => {
              const res = await saveAd(vehicleId, { title, text });
              if (res.ok) toast.success("Annonce enregistrée");
              else toast.error(res.error);
            })
          }
        >
          {saving ? <Loader2 className="animate-spin" /> : <Save />} Enregistrer
        </Button>
      </div>
    </div>
  );
}
