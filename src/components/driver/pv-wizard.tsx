"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Camera, Check, ChevronLeft, ChevronRight, Loader2, Plus, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, inputClass, textareaClass } from "@/components/forms/field";
import { GlassCard } from "@/components/glass";
import { Button } from "@/components/ui/button";
import type { DamageItem, PhotoSlot, ReportKind } from "@/lib/data/types";
import { submitReport } from "@/lib/driver/actions";
import { DAMAGE_SEVERITIES, DAMAGE_TYPES, PHOTO_SLOTS, REPORT_KIND_LABELS, zoneLabel } from "@/lib/driver/labels";
import { compressImage, uploadFile } from "@/lib/upload";
import { cn } from "@/lib/utils";
import { DamageDiagram } from "./damage-diagram";
import { SignaturePad } from "./signature-pad";
import { currentPosition } from "./transit-actions";

type Upload = { path: string | null; preview: string; busy: boolean; error: boolean };

const STEPS = ["Photos", "Compteur", "Dommages", "Signature"] as const;
const FUEL_STEPS = [
  { value: 0, label: "Réserve" },
  { value: 25, label: "1/4" },
  { value: 50, label: "1/2" },
  { value: 75, label: "3/4" },
  { value: 100, label: "Plein" },
];

export type PvWizardProps = {
  missionId: string;
  missionNumber: number;
  kind: ReportKind;
  vehicleId: string | null;
  vehicleLabel: string;
  companyId: string;
  demo: boolean;
  defaultSigner: string;
};

/** Envoi d'une image du PV (compressée) dans le dossier de la mission. */
function makeUploader(p: PvWizardProps) {
  return async (file: Blob, name: string) =>
    uploadFile({ file, fileName: name, bucket: "delivery-reports", companyId: p.companyId, folder: p.missionId, demo: p.demo });
}

/** Bouton de prise de photo (appareil photo arrière sur mobile). */
function PhotoCapture({
  label,
  hint,
  value,
  onFile,
  compact,
}: {
  label: string;
  hint?: string;
  value: Upload | undefined;
  onFile: (f: File) => void;
  compact?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const done = value?.path && !value.busy;
  return (
    <button
      type="button"
      onClick={() => input.current?.click()}
      className={cn(
        "group relative overflow-hidden rounded-2xl border text-left transition-colors",
        compact ? "aspect-[4/3]" : "aspect-[4/3]",
        done ? "border-success/50" : value?.error ? "border-danger/60" : "border-dashed border-foreground/25 bg-foreground/[0.03]",
      )}
    >
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
      {value?.preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value.preview} alt={label} className="absolute inset-0 size-full object-cover" />
      ) : (
        <span className="absolute inset-x-0 top-0 bottom-12 grid place-items-center">
          <Camera className="size-7 text-muted-foreground" />
        </span>
      )}
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-2 pt-6 text-white">
        <span className="flex items-center gap-1 text-sm font-semibold">
          {done && <Check className="size-4 text-emerald-400" />}
          {value?.busy && <Loader2 className="size-4 animate-spin" />}
          {value?.error && <RotateCcw className="size-4 text-rose-400" />}
          {label}
        </span>
        {hint && !compact && <span className="block text-[11px] leading-tight text-white/75">{hint}</span>}
      </span>
    </button>
  );
}

export function PvWizard(p: PvWizardProps) {
  const router = useRouter();
  const upload = makeUploader(p);
  const [step, setStep] = useState(0);
  const [photos, setPhotos] = useState<Partial<Record<PhotoSlot, Upload>>>({});
  const [odometer, setOdometer] = useState("");
  const [fuel, setFuel] = useState<number | null>(null);
  const [damages, setDamages] = useState<(DamageItem & { preview: string | null })[]>([]);
  const [zone, setZone] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ type: string; severity: DamageItem["severity"]; note: string; photo?: Upload }>({
    type: "rayure",
    severity: "legere",
    note: "",
  });
  const [signer, setSigner] = useState(p.defaultSigner);
  const [remarks, setRemarks] = useState("");
  const [signature, setSignature] = useState<Blob | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [pending, start] = useTransition();
  const submitted = useRef(false);
  const zoneCard = useRef<HTMLDivElement>(null);

  // Fait défiler jusqu’au formulaire du dommage quand une zone est choisie.
  useEffect(() => {
    if (zone) zoneCard.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [zone]);

  const dirty = Object.keys(photos).length > 0 || odometer !== "" || damages.length > 0;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (!submitted.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function processPhoto(file: File, name: string, set: (u: Upload) => void) {
    let preview = "";
    try {
      const blob = await compressImage(file, 1280, 0.72);
      preview = URL.createObjectURL(blob);
      set({ path: null, preview, busy: true, error: false });
      const path = await upload(blob, `${name}.jpg`);
      set({ path, preview, busy: false, error: false });
    } catch {
      set({ path: null, preview, busy: false, error: true });
      toast.error("Envoi de la photo impossible. Touchez-la pour réessayer.");
    }
  }

  const photosReady = PHOTO_SLOTS.every((s) => photos[s.id]?.path && !photos[s.id]?.busy);
  const odoValue = odometer.replace(/\D/g, "");
  const canNext = [photosReady, odoValue.length > 0, !draft.photo?.busy, false][step];
  const counts = damages.reduce<Record<string, number>>((acc, d) => ({ ...acc, [d.zone]: (acc[d.zone] ?? 0) + 1 }), {});

  function addDamage() {
    if (!zone) return;
    if (draft.photo?.busy) return;
    setDamages((ds) => [
      ...ds,
      {
        zone,
        type: draft.type,
        severity: draft.severity,
        note: draft.note.trim() || null,
        photo_path: draft.photo?.path ?? null,
        preview: draft.photo?.preview ?? null,
      },
    ]);
    setZone(null);
    setDraft({ type: "rayure", severity: "legere", note: "" });
  }

  function submit() {
    if (!signature) return void toast.error("La signature est obligatoire.");
    if (!signer.trim()) return void toast.error("Indiquez le nom du signataire.");
    start(async () => {
      try {
        const [signaturePath, position] = await Promise.all([upload(signature, "signature.png"), currentPosition()]);
        const res = await submitReport({
          missionId: p.missionId,
          vehicleId: p.vehicleId,
          kind: p.kind,
          photos: Object.fromEntries(PHOTO_SLOTS.map((s) => [s.id, photos[s.id]?.path ?? ""])),
          damages: damages.map((d) => ({ zone: d.zone, type: d.type, severity: d.severity, note: d.note, photo_path: d.photo_path })),
          odometer: Number(odoValue),
          fuelLevel: fuel,
          remarks,
          signerName: signer,
          signaturePath,
          position,
        });
        if (!res.ok) return void toast.error(res.error);
        submitted.current = true;
        const status = res.data?.status;
        toast.success(
          status === "livree"
            ? "PV signé : mission livrée, le client est prévenu."
            : status === "enlevee"
              ? "PV signé : enlèvement validé."
              : "PV signé. Passez au véhicule suivant.",
        );
        router.push(`/chauffeur/missions/${p.missionId}`);
      } catch {
        toast.error("Envoi impossible. Vérifiez votre connexion et réessayez.");
      }
    });
  }

  const delivery = p.kind === "livraison";

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="px-1 text-xs text-muted-foreground">
          {REPORT_KIND_LABELS[p.kind]} · mission #{p.missionNumber}
        </p>
        <p className="px-1 font-semibold">{p.vehicleLabel}</p>
        <ol className="mt-3 grid grid-cols-4 gap-1.5" aria-label="Étapes du PV">
          {STEPS.map((s, i) => (
            <li key={s}>
              <span className={cn("block h-1.5 rounded-full", i < step ? "bg-success" : i === step ? "bg-transport" : "bg-foreground/10")} />
              <span className={cn("mt-1 block text-[11px]", i === step ? "font-semibold text-foreground" : "text-muted-foreground")}>
                {i + 1}. {s}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.18 }}
        >
          {step === 0 && (
            <GlassCard className="p-4">
              <p className="mb-3 text-sm text-muted-foreground">
                Photographiez les 4 faces et le compteur, de jour si possible, véhicule entier dans le cadre.
              </p>
              <div className="grid grid-cols-2 gap-3">
                {PHOTO_SLOTS.map((s) => (
                  <PhotoCapture
                    key={s.id}
                    label={s.label}
                    hint={s.hint}
                    value={photos[s.id]}
                    onFile={(f) => processPhoto(f, s.id, (u) => setPhotos((ph) => ({ ...ph, [s.id]: u })))}
                  />
                ))}
              </div>
            </GlassCard>
          )}

          {step === 1 && (
            <GlassCard className="space-y-5 p-4">
              <Field label="Kilométrage au compteur" required>
                <div className="relative">
                  <input
                    className={cn(inputClass, "h-14 pr-12 text-2xl font-semibold tabular-nums")}
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="0"
                    value={odoValue ? Number(odoValue).toLocaleString("fr-FR") : ""}
                    onChange={(e) => setOdometer(e.target.value.replace(/\D/g, "").slice(0, 7))}
                  />
                  <span className="absolute top-1/2 right-4 -translate-y-1/2 text-sm text-muted-foreground">km</span>
                </div>
              </Field>
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Carburant / batterie</p>
                <div className="grid grid-cols-5 gap-1.5">
                  {FUEL_STEPS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setFuel(fuel === f.value ? null : f.value)}
                      className={cn(
                        "h-12 rounded-xl border text-xs font-semibold transition-colors",
                        fuel === f.value ? "border-transport bg-transport/20 text-foreground" : "border-border bg-foreground/[0.03] text-muted-foreground",
                      )}
                      aria-pressed={fuel === f.value}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              {photos.odometer?.preview && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photos.odometer.preview} alt="Photo du compteur" className="max-h-40 w-full rounded-xl object-cover" />
              )}
            </GlassCard>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <GlassCard className="p-4">
                <DamageDiagram counts={counts} selected={zone} onSelect={setZone} />
              </GlassCard>

              {zone && (
                <GlassCard
                  ref={zoneCard}
                  className="space-y-3 p-4 ring-1 ring-transport/40"
                >
                  <p className="font-semibold">{zoneLabel(zone)}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(DAMAGE_TYPES).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, type: id }))}
                        className={cn(
                          "rounded-full border px-3 py-1.5 text-xs font-medium",
                          draft.type === id ? "border-transport bg-transport/20" : "border-border text-muted-foreground",
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(Object.keys(DAMAGE_SEVERITIES) as DamageItem["severity"][]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, severity: s }))}
                        className={cn(
                          "h-10 rounded-xl border text-xs font-semibold",
                          draft.severity === s
                            ? s === "importante"
                              ? "border-danger bg-danger/20"
                              : s === "moyenne"
                                ? "border-vo bg-vo/20"
                                : "border-transport bg-transport/20"
                            : "border-border text-muted-foreground",
                        )}
                      >
                        {DAMAGE_SEVERITIES[s]}
                      </button>
                    ))}
                  </div>
                  <input
                    className={inputClass}
                    placeholder="Précision (facultatif) : 10 cm, sous la poignée…"
                    value={draft.note}
                    maxLength={300}
                    onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
                  />
                  <div className="grid grid-cols-[120px_1fr] items-end gap-3">
                    <PhotoCapture
                      compact
                      label="Photo"
                      value={draft.photo}
                      onFile={(f) => processPhoto(f, `dommage-${zone}`, (u) => setDraft((d) => ({ ...d, photo: u })))}
                    />
                    <div className="flex gap-2">
                      <Button variant="ghost" className="h-11 flex-1 rounded-xl" onClick={() => setZone(null)}>
                        Annuler
                      </Button>
                      <Button className="h-11 flex-1 rounded-xl" onClick={addDamage} disabled={draft.photo?.busy}>
                        <Plus /> Ajouter
                      </Button>
                    </div>
                  </div>
                </GlassCard>
              )}

              <GlassCard className="p-4">
                <p className="mb-2 text-sm font-semibold">
                  {damages.length === 0 ? "Aucun dommage déclaré" : `${damages.length} dommage${damages.length > 1 ? "s" : ""} déclaré${damages.length > 1 ? "s" : ""}`}
                </p>
                {damages.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Si le véhicule ne présente aucun dommage, passez à la signature.</p>
                ) : (
                  <ul className="space-y-2">
                    {damages.map((d, i) => (
                      <li key={i} className="flex items-center gap-3 rounded-xl bg-foreground/[0.04] p-2">
                        {d.preview ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={d.preview} alt="" className="size-11 shrink-0 rounded-lg object-cover" />
                        ) : (
                          <span className="size-11 shrink-0 rounded-lg bg-danger/15" />
                        )}
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="block font-medium">{zoneLabel(d.zone)}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {DAMAGE_TYPES[d.type]} · {DAMAGE_SEVERITIES[d.severity].toLowerCase()}
                            {d.note ? ` · ${d.note}` : ""}
                          </span>
                        </span>
                        <button
                          type="button"
                          aria-label="Retirer ce dommage"
                          onClick={() => setDamages((ds) => ds.filter((_, j) => j !== i))}
                          className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-danger/10 hover:text-danger"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </GlassCard>
            </div>
          )}

          {step === 3 && (
            <GlassCard className="space-y-4 p-4">
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-foreground/[0.04] p-2">
                  <p className="text-muted-foreground">Photos</p>
                  <p className="text-base font-semibold">{PHOTO_SLOTS.length}</p>
                </div>
                <div className="rounded-xl bg-foreground/[0.04] p-2">
                  <p className="text-muted-foreground">Compteur</p>
                  <p className="text-base font-semibold tabular-nums">{Number(odoValue).toLocaleString("fr-FR")}</p>
                </div>
                <div className={cn("rounded-xl p-2", damages.length ? "bg-danger/10" : "bg-success/10")}>
                  <p className="text-muted-foreground">Dommages</p>
                  <p className="text-base font-semibold">{damages.length}</p>
                </div>
              </div>
              <Field label={delivery ? "Nom du réceptionnaire" : "Nom de la personne qui remet le véhicule"} required>
                <input className={inputClass} value={signer} onChange={(e) => setSigner(e.target.value)} autoComplete="name" />
              </Field>
              <Field label="Réserves ou remarques du client">
                <textarea className={textareaClass} value={remarks} maxLength={1000} onChange={(e) => setRemarks(e.target.value)} />
              </Field>
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                  Signature {delivery ? "du réceptionnaire" : "du remettant"}
                  <span className="ml-0.5 text-danger">*</span>
                </p>
                <SignaturePad onChange={setSignature} disabled={pending} />
              </div>
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0 accent-[var(--transport)]"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                />
                <span>
                  {delivery
                    ? "Le réceptionnaire reconnaît avoir reçu le véhicule dans l'état décrit ci-dessus (photos et dommages)."
                    : "Le remettant confirme l'état du véhicule décrit ci-dessus au moment de l'enlèvement."}
                </span>
              </label>
            </GlassCard>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="sticky bottom-3 z-20 grid grid-cols-[auto_1fr] gap-2">
        <Button
          variant="outline"
          className="glass h-14 rounded-2xl px-4"
          onClick={() => (step === 0 ? router.back() : setStep(step - 1))}
          disabled={pending}
        >
          <ChevronLeft /> {step === 0 ? "Annuler" : "Retour"}
        </Button>
        {step < 3 ? (
          <Button className="h-14 min-w-0 rounded-2xl text-base" disabled={!canNext} onClick={() => setStep(step + 1)}>
            {step === 0 && !photosReady
              ? `Photos ${PHOTO_SLOTS.filter((s) => photos[s.id]?.path).length}/${PHOTO_SLOTS.length}`
              : step === 2 && damages.length === 0
                ? "Aucun dommage"
                : "Continuer"}
            <ChevronRight />
          </Button>
        ) : (
          <Button className="h-14 rounded-2xl bg-success text-base text-white hover:bg-success/90" disabled={pending || !signature || !agreed || !signer.trim()} onClick={submit}>
            {pending ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Valider et signer le PV
          </Button>
        )}
      </div>
    </div>
  );
}
