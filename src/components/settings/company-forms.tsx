"use client";

import { ImageUp, Loader2, Save, Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, inputClass, textareaClass } from "@/components/forms/field";
import { GlassCard, GlassCardHeader } from "@/components/glass";
import { Button } from "@/components/ui/button";
import type { Company } from "@/lib/data/types";
import { saveCompany, saveCompanyLogo } from "@/lib/settings/actions";
import { compressImage, uploadFile } from "@/lib/upload";

const s = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : String(v));
const nOrNull = (v: string) => (v.trim() === "" ? null : Number(v.replace(/\s/g, "").replace(",", ".")));

function useForm<T extends Record<string, string>>(initial: T) {
  const [f, setF] = useState(initial);
  const bind = (k: keyof T) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value })) });
  return { f, bind };
}

function SaveBar({ pending, onSave }: { pending: boolean; onSave: () => void }) {
  return (
    <div className="mt-5 flex justify-end">
      <Button onClick={onSave} disabled={pending} className="h-10 rounded-xl px-5">
        {pending ? <Loader2 className="animate-spin" /> : <Save />} Enregistrer
      </Button>
    </div>
  );
}

/** Identité de l'entreprise, coordonnées et logo (en-tête des devis et factures). */
export function CompanyForm({ company, logoUrl, demo }: { company: Company; logoUrl: string | null; demo: boolean }) {
  const { f, bind } = useForm({
    name: s(company.name),
    legal_form: s(company.legal_form),
    share_capital: s(company.share_capital),
    siret: s(company.siret),
    rcs: s(company.rcs),
    ape_code: s(company.ape_code),
    vat_number: s(company.vat_number),
    address: s(company.address),
    postal_code: s(company.postal_code),
    city: s(company.city),
    phone: s(company.phone),
    email: s(company.email),
    website: s(company.website),
  });
  const [pending, start] = useTransition();
  const [logoPending, startLogo] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function save() {
    start(async () => {
      const res = await saveCompany({
        name: f.name.trim(),
        legal_form: f.legal_form || null,
        share_capital: nOrNull(f.share_capital),
        siret: f.siret.trim() || null,
        rcs: f.rcs.trim() || null,
        ape_code: f.ape_code.trim().toUpperCase() || null,
        vat_number: f.vat_number.trim().toUpperCase() || null,
        address: f.address.trim() || null,
        postal_code: f.postal_code.trim() || null,
        city: f.city.trim() || null,
        phone: f.phone.trim() || null,
        email: f.email.trim() || null,
        website: f.website.trim() || null,
      });
      if (res.ok) toast.success("Informations enregistrées");
      else toast.error(res.error);
    });
  }

  function uploadLogo(file: File) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return void toast.error("Logo au format PNG, JPG ou WebP.");
    startLogo(async () => {
      try {
        // PNG conservé (transparence) ; sinon compression JPEG
        const blob = file.type === "image/png" && file.size < 300_000 ? file : await compressImage(file, 600, 0.9);
        const path = await uploadFile({ file: blob, fileName: file.name, bucket: "company-assets", companyId: company.id, folder: "logo", demo });
        const res = await saveCompanyLogo(path);
        if (res.ok) toast.success("Logo mis à jour");
        else toast.error(res.error);
      } catch (e) {
        toast.error("Envoi impossible", { description: e instanceof Error ? e.message : undefined });
      }
    });
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <GlassCard>
        <GlassCardHeader title="Identité" description="Mentions obligatoires sur les devis et factures" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Field label="Raison sociale" required className="sm:col-span-2">
            <input className={inputClass} {...bind("name")} />
          </Field>
          <Field label="Forme juridique">
            <select className={inputClass} {...bind("legal_form")}>
              <option value="">—</option>
              {["SAS", "SASU", "SARL", "EURL", "SA", "SNC", "EI", "Micro-entreprise"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
          <Field label="SIRET">
            <input className={inputClass} inputMode="numeric" placeholder="14 chiffres" {...bind("siret")} />
          </Field>
          <Field label="RCS">
            <input className={inputClass} placeholder="RCS Lyon 912 345 678" {...bind("rcs")} />
          </Field>
          <Field label="Code APE / NAF">
            <input className={inputClass} placeholder="4941B" {...bind("ape_code")} />
          </Field>
          <Field label="N° TVA intracommunautaire">
            <input className={inputClass} placeholder="FR 12 345678901" {...bind("vat_number")} />
          </Field>
          <Field label="Capital social (€)">
            <input className={inputClass} inputMode="decimal" {...bind("share_capital")} />
          </Field>
        </div>
        <GlassCardHeader title="Coordonnées" className="mt-6" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Field label="Adresse" className="sm:col-span-2 xl:col-span-3">
            <input className={inputClass} {...bind("address")} />
          </Field>
          <Field label="Code postal">
            <input className={inputClass} inputMode="numeric" {...bind("postal_code")} />
          </Field>
          <Field label="Ville">
            <input className={inputClass} {...bind("city")} />
          </Field>
          <Field label="Téléphone">
            <input className={inputClass} type="tel" {...bind("phone")} />
          </Field>
          <Field label="Email">
            <input className={inputClass} type="email" {...bind("email")} />
          </Field>
          <Field label="Site web">
            <input className={inputClass} placeholder="https://" {...bind("website")} />
          </Field>
        </div>
        <SaveBar pending={pending} onSave={save} />
      </GlassCard>

      <GlassCard className="xl:self-start">
        <GlassCardHeader title="Logo" description="Affiché sur les devis et factures PDF" />
        <div className="grid h-36 place-items-center rounded-xl bg-white/90 p-4 ring-1 ring-border">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- image utilisateur
            <img src={logoUrl} alt="Logo de l'entreprise" className="max-h-full max-w-full object-contain" />
          ) : (
            <p className="text-sm text-slate-500">Aucun logo</p>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) uploadLogo(file);
            e.target.value = "";
          }}
        />
        <div className="mt-3 flex gap-2">
          <Button variant="outline" className="h-9 flex-1 rounded-xl" disabled={logoPending} onClick={() => inputRef.current?.click()}>
            {logoPending ? <Loader2 className="animate-spin" /> : <ImageUp />} {logoUrl ? "Remplacer" : "Ajouter un logo"}
          </Button>
          {logoUrl && (
            <Button
              variant="ghost"
              className="h-9 rounded-xl text-danger hover:bg-danger/10 hover:text-danger"
              disabled={logoPending}
              aria-label="Retirer le logo"
              onClick={() =>
                startLogo(async () => {
                  const res = await saveCompanyLogo(null);
                  if (res.ok) toast.success("Logo retiré");
                  else toast.error(res.error);
                })
              }
            >
              <Trash2 />
            </Button>
          )}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">PNG avec fond transparent conseillé, 600 px de large.</p>
      </GlassCard>
    </div>
  );
}

/** Paramètres de facturation : banque, conditions, numérotation, mentions, seuil VO. */
export function BillingSettingsForm({ company }: { company: Company }) {
  const { f, bind } = useForm({
    iban: s(company.iban),
    bic: s(company.bic),
    bank_name: s(company.bank_name),
    payment_terms_days: s(company.payment_terms_days ?? 30),
    late_penalty_rate: s(company.late_penalty_rate ?? 10),
    default_vat_rate: s(company.default_vat_rate ?? 20),
    invoice_prefix: s(company.invoice_prefix ?? "F"),
    quote_prefix: s(company.quote_prefix ?? "D"),
    legal_mentions: s(company.legal_mentions),
    dormant_stock_days: s(company.dormant_stock_days),
  });
  const [pending, start] = useTransition();
  const year = new Date().getFullYear();

  function save() {
    start(async () => {
      const res = await saveCompany({
        iban: f.iban.trim().toUpperCase().replace(/\s+/g, " ") || null,
        bic: f.bic.trim().toUpperCase() || null,
        bank_name: f.bank_name.trim() || null,
        payment_terms_days: Number(f.payment_terms_days),
        late_penalty_rate: Number(f.late_penalty_rate.replace(",", ".")),
        default_vat_rate: Number(f.default_vat_rate.replace(",", ".")),
        invoice_prefix: f.invoice_prefix.trim().toUpperCase(),
        quote_prefix: f.quote_prefix.trim().toUpperCase(),
        legal_mentions: f.legal_mentions.trim() || null,
        dormant_stock_days: Number(f.dormant_stock_days),
      });
      if (res.ok) toast.success("Paramètres de facturation enregistrés");
      else toast.error(res.error);
    });
  }

  return (
    <GlassCard>
      <GlassCardHeader title="Banque" description="Coordonnées affichées pour le règlement par virement" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="IBAN" className="sm:col-span-2">
          <input className={`${inputClass} font-mono uppercase`} {...bind("iban")} />
        </Field>
        <Field label="BIC">
          <input className={`${inputClass} font-mono uppercase`} {...bind("bic")} />
        </Field>
        <Field label="Banque">
          <input className={inputClass} {...bind("bank_name")} />
        </Field>
      </div>

      <GlassCardHeader title="Conditions et numérotation" className="mt-6" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="Délai de paiement (jours)" hint={<span className="text-[10px]">60 j max entre pros</span>}>
          <input className={inputClass} inputMode="numeric" {...bind("payment_terms_days")} />
        </Field>
        <Field label="Pénalités de retard (% / an)" hint={<span className="text-[10px]">≥ 3 × taux légal</span>}>
          <input className={inputClass} inputMode="decimal" {...bind("late_penalty_rate")} />
        </Field>
        <Field label="Taux de TVA par défaut (%)">
          <input className={inputClass} inputMode="decimal" {...bind("default_vat_rate")} />
        </Field>
        <Field label="Préfixe des factures" hint={<span className="text-[10px]">{`${f.invoice_prefix || "F"}-${year}-0001`}</span>}>
          <input className={`${inputClass} uppercase`} maxLength={6} {...bind("invoice_prefix")} />
        </Field>
        <Field label="Préfixe des devis" hint={<span className="text-[10px]">{`${f.quote_prefix || "D"}-${year}-0001`}</span>}>
          <input className={`${inputClass} uppercase`} maxLength={6} {...bind("quote_prefix")} />
        </Field>
        <Field label="Stock VO dormant après (jours)">
          <input className={inputClass} inputMode="numeric" {...bind("dormant_stock_days")} />
        </Field>
        <Field label="Mentions complémentaires (pied de facture)" className="sm:col-span-2 xl:col-span-3">
          <textarea className={textareaClass} placeholder="Ex. assurance professionnelle, conditions générales…" {...bind("legal_mentions")} />
        </Field>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Changer un préfixe n&apos;affecte que les prochains numéros ; la séquence reste continue par année.
      </p>
      <SaveBar pending={pending} onSave={save} />
    </GlassCard>
  );
}
