"use client";

import { CheckCircle2, Loader2, Minus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { AddressInput } from "@/components/forms/address-input";
import { Field, FormMessage, inputClass, textareaClass, Toggle } from "@/components/forms/field";
import { GlassCard, GlassCardHeader } from "@/components/glass";
import { Button } from "@/components/ui/button";
import type { TransportType } from "@/lib/data/types";
import { formatEuro } from "@/lib/format";
import { MAX_VEHICLES } from "@/lib/pricing";
import {
  createRequest,
  estimateQuote,
  submitPublicQuote,
  type EstimateResult,
  type RequestFormInput,
} from "@/lib/transport/actions";
import { QuoteSummary } from "./quote-summary";
import { TransportTypePicker } from "./transport-type-picker";

type ClientOption = { id: string; display_name: string };

const EMPTY: RequestFormInput = {
  pickup: "",
  delivery: "",
  transportType: "porte_voitures",
  vehiclesCount: 1,
  isUrgent: false,
  nonRolling: false,
  clientId: null,
  contactName: "",
  contactCompany: "",
  contactEmail: "",
  contactPhone: "",
  desiredDate: "",
  vehiclesDescription: "",
  notes: "",
};

/**
 * Formulaire de demande de transport avec calcul du prix en direct.
 * mode « public » : lien partageable (coordonnées obligatoires).
 * mode « interne » : saisie par l'exploitant (client du CRM ou contact libre).
 */
export function RequestForm({ mode, clients = [] }: { mode: "public" | "interne"; clients?: ClientOption[] }) {
  const router = useRouter();
  const [form, setForm] = useState<RequestFormInput>(EMPTY);
  const [website, setWebsite] = useState(""); // piège à robots (champ caché)
  const [estimate, setEstimate] = useState<EstimateResult | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ priceHt: number; priceTtc: number } | null>(null);
  const [pending, startTransition] = useTransition();
  // Date minimale calculée dans le navigateur (la page publique est pré-générée)
  const [minDate, setMinDate] = useState<string | undefined>(undefined);
  useEffect(() => {
    const t = setTimeout(() => setMinDate(new Date().toISOString().slice(0, 10)), 0);
    return () => clearTimeout(t);
  }, []);

  const set = <K extends keyof RequestFormInput>(k: K, v: RequestFormInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const max = MAX_VEHICLES[form.transportType];

  // Estimation automatique (anti-rebond 700 ms)
  const { pickup, delivery, transportType, vehiclesCount, isUrgent, nonRolling } = form;
  useEffect(() => {
    if (pickup.trim().length < 8 || delivery.trim().length < 8) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setEstimating(true);
      const res = await estimateQuote({ pickup, delivery, transportType, vehiclesCount, isUrgent, nonRolling });
      if (!cancelled) {
        setEstimate(res);
        setEstimating(false);
      }
    }, 700);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [pickup, delivery, transportType, vehiclesCount, isUrgent, nonRolling]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      if (mode === "public") {
        const res = await submitPublicQuote({ ...form, website });
        if (!res.ok) return setError(res.error);
        setDone({ priceHt: res.data?.priceHt ?? 0, priceTtc: res.data?.priceTtc ?? 0 });
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        const res = await createRequest(form);
        if (!res.ok) return setError(res.error);
        toast.success("Demande enregistrée", { description: "Le devis a été calculé automatiquement." });
        router.push("/transport/demandes");
      }
    });
  }

  if (done) {
    return (
      <GlassCard className="mx-auto max-w-lg p-8 text-center">
        <CheckCircle2 className="mx-auto size-12 text-success" />
        <h2 className="mt-4 text-xl font-bold">Demande envoyée</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Merci ! Votre devis détaillé vous est envoyé par email. Prix estimé :
        </p>
        <p className="mt-4 text-3xl font-bold tabular-nums">{formatEuro(done.priceHt)} HT</p>
        <p className="text-sm text-muted-foreground">{formatEuro(done.priceTtc, true)} TTC</p>
        <p className="mt-6 text-xs text-muted-foreground">Nous vous recontactons sous 24 h ouvrées pour confirmer la date.</p>
      </GlassCard>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <GlassCard>
          <GlassCardHeader title="Trajet" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Adresse d'enlèvement" required>
              <AddressInput value={form.pickup} onChange={(v) => set("pickup", v)} required />
            </Field>
            <Field label="Adresse de livraison" required>
              <AddressInput value={form.delivery} onChange={(v) => set("delivery", v)} required />
            </Field>
            <Field label="Date souhaitée">
              <input
                type="date"
                className={inputClass}
                value={form.desiredDate}
                min={minDate}
                onChange={(e) => set("desiredDate", e.target.value)}
              />
            </Field>
          </div>
        </GlassCard>

        <GlassCard>
          <GlassCardHeader title="Transport" />
          <TransportTypePicker
            value={form.transportType}
            onChange={(v: TransportType) =>
              setForm((f) => ({ ...f, transportType: v, vehiclesCount: Math.min(f.vehiclesCount, MAX_VEHICLES[v]) }))
            }
          />
          <div className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr]">
            <Field label="Nombre de véhicules">
              <div className="flex h-10 items-center gap-1 rounded-xl border border-border bg-foreground/[0.04] p-1">
                <button
                  type="button"
                  aria-label="Retirer un véhicule"
                  disabled={form.vehiclesCount <= 1}
                  onClick={() => set("vehiclesCount", form.vehiclesCount - 1)}
                  className="grid size-8 place-items-center rounded-lg hover:bg-accent disabled:opacity-40"
                >
                  <Minus className="size-4" />
                </button>
                <span className="w-8 text-center font-semibold tabular-nums">{form.vehiclesCount}</span>
                <button
                  type="button"
                  aria-label="Ajouter un véhicule"
                  disabled={form.vehiclesCount >= max}
                  onClick={() => set("vehiclesCount", form.vehiclesCount + 1)}
                  className="grid size-8 place-items-center rounded-lg hover:bg-accent disabled:opacity-40"
                >
                  <Plus className="size-4" />
                </button>
              </div>
            </Field>
            <Field label="Véhicule(s)">
              <input
                className={inputClass}
                placeholder="Ex. Peugeot 308 grise, Renault Clio…"
                value={form.vehiclesDescription}
                onChange={(e) => set("vehiclesDescription", e.target.value)}
              />
            </Field>
          </div>
          <div className="mt-3 grid gap-1 sm:grid-cols-2">
            <Toggle
              checked={form.isUrgent}
              onChange={(v) => set("isUrgent", v)}
              label="Urgent"
              description="Prise en charge sous 48 h"
            />
            <Toggle
              checked={form.nonRolling}
              onChange={(v) => set("nonRolling", v)}
              label="Véhicule non roulant"
              description="Treuillage nécessaire"
            />
          </div>
        </GlassCard>

        <GlassCard>
          <GlassCardHeader title={mode === "public" ? "Vos coordonnées" : "Client"} />
          {mode === "interne" && (
            <Field label="Client du CRM" className="mb-4">
              <select
                className={inputClass}
                value={form.clientId ?? ""}
                onChange={(e) => set("clientId", e.target.value || null)}
              >
                <option value="">— Nouveau contact (saisie libre) —</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.display_name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {(mode === "public" || !form.clientId) && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nom et prénom" required={mode === "public"}>
                <input
                  className={inputClass}
                  autoComplete="name"
                  value={form.contactName}
                  onChange={(e) => set("contactName", e.target.value)}
                />
              </Field>
              <Field label="Société">
                <input
                  className={inputClass}
                  autoComplete="organization"
                  value={form.contactCompany}
                  onChange={(e) => set("contactCompany", e.target.value)}
                />
              </Field>
              <Field label="Email" required={mode === "public"}>
                <input
                  type="email"
                  className={inputClass}
                  autoComplete="email"
                  value={form.contactEmail}
                  onChange={(e) => set("contactEmail", e.target.value)}
                />
              </Field>
              <Field label="Téléphone" required={mode === "public"}>
                <input
                  type="tel"
                  className={inputClass}
                  autoComplete="tel"
                  value={form.contactPhone}
                  onChange={(e) => set("contactPhone", e.target.value)}
                />
              </Field>
            </div>
          )}
          <Field label="Informations complémentaires" className="mt-4">
            <textarea
              className={textareaClass}
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              placeholder="Horaires, accès, contraintes particulières…"
            />
          </Field>
          {/* Piège à robots : invisible pour les humains */}
          <input
            tabIndex={-1}
            autoComplete="off"
            aria-hidden
            className="hidden"
            name="website"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </GlassCard>
      </div>

      <div className="lg:sticky lg:top-24 lg:self-start">
        <GlassCard accent="transport">
          <GlassCardHeader title="Prix calculé" description="Selon la grille tarifaire en vigueur" />
          <QuoteSummary estimate={estimate} loading={estimating} />
          {error && (
            <div className="mt-4">
              <FormMessage type="error">{error}</FormMessage>
            </div>
          )}
          <Button type="submit" disabled={pending} className="mt-5 h-10 w-full rounded-xl">
            {pending && <Loader2 className="animate-spin" />}
            {mode === "public" ? "Envoyer ma demande de devis" : "Enregistrer la demande"}
          </Button>
          {mode === "public" && (
            <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
              Vos coordonnées servent uniquement à traiter votre demande de devis.
            </p>
          )}
        </GlassCard>
      </div>
    </form>
  );
}
