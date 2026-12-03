"use client";

import { Camera, Check, ImageUp, Loader2, RotateCcw, Save, ScanLine, Sparkles, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { FormMessage } from "@/components/forms/field";
import { GlassCard } from "@/components/glass";
import { Button } from "@/components/ui/button";
import { addTicket, checkDuplicateTicket, readTicket } from "@/lib/trips/actions";
import type { TicketReading } from "@/lib/trips/ticket-ocr";
import { applyFilter, detectQuad, outputSize, warp, type Pt, type ScanFilter } from "@/lib/trips/scan";
import { decodeImage, looksLikeImage, uploadFile } from "@/lib/upload";
import { cn } from "@/lib/utils";
import { TicketFields, emptyTicketValues, ticketError, ticketInput, type TicketValues } from "./ticket-fields";

type TripInfo = {
  id: string;
  driver_id: string;
  driver_name: string;
  start_date: string;
  label: string;
};

const FILTERS: { key: ScanFilter; label: string }[] = [
  { key: "nb", label: "Net" },
  { key: "document", label: "Gris" },
  { key: "couleur", label: "Couleur" },
];

const MAX_SOURCE = 2000;
const MAX_OCR = 1600;

const frNum = (n: number) => String(n).replace(".", ",");

/** Champs pré-remplis à partir de la lecture IA (le conducteur peut corriger). */
function fromReading(v: TicketValues, r: TicketReading): TicketValues {
  const station = [r.station, r.city].filter(Boolean).join(" - ");
  return {
    ...v,
    date: r.date ?? v.date,
    amount: r.amount_ttc !== null ? frNum(r.amount_ttc) : v.amount,
    liters: r.liters !== null ? frNum(r.liters) : v.liters,
    station: station || v.station,
    fuel: r.fuel ?? v.fuel,
  };
}

/** Image redressée (couleur) réduite, en JPEG, pour la lecture IA. */
function ocrDataUrl(img: ImageData) {
  const full = canvasFrom(img);
  const k = Math.min(1, MAX_OCR / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(full, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

function canvasFrom(img: ImageData) {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d")!.putImageData(img, 0, 0);
  return c;
}

/**
 * Scanner de ticket carburant : photo → cadrage (4 coins, redressement) →
 * rendu propre type document → saisie du montant → envoi.
 * Le ticket est rattaché au trajet, donc au conducteur du trajet.
 */
export function TicketScanner({
  trip,
  companyId,
  demo,
  back,
}: {
  trip: TripInfo;
  companyId: string;
  demo: boolean;
  back: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState<"capture" | "crop" | "details">("capture");
  const [busy, setBusy] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dims, setDims] = useState({ w: 1, h: 1 });
  const [quad, setQuad] = useState<Pt[]>([]);
  const [filter, setFilter] = useState<ScanFilter>("nb");
  const [result, setResult] = useState<{ url: string; blob: Blob } | null>(null);
  const [values, setValues] = useState<TicketValues>(() => emptyTicketValues(trip.start_date));
  const [count, setCount] = useState(0);
  const [ocr, setOcr] = useState<TicketReading | null>(null);
  const [reading, setReading] = useState<"idle" | "busy" | "done" | "fail">("idle");
  const readId = useRef(0);
  /** Doublon probable signalé avant l'envoi : le conducteur confirme ou annule. */
  const [dup, setDup] = useState<{ message: string; again: boolean } | null>(null);

  const source = useRef<ImageData | null>(null);
  const warped = useRef<ImageData | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Libère les aperçus.
  useEffect(() => () => void (result && URL.revokeObjectURL(result.url)), [result]);

  const reset = () => {
    setDup(null);
    source.current = null;
    warped.current = null;
    setPreview(null);
    setResult(null);
    setQuad([]);
    setError(null);
    setValues(emptyTicketValues(trip.start_date));
    setOcr(null);
    setReading("idle");
    readId.current++;
    setStep("capture");
  };

  // Lecture IA du ticket redressé : pré-remplit les champs et garde les lignes pour le PDF.
  const readAuto = async (img: ImageData) => {
    const id = ++readId.current;
    setReading("busy");
    setOcr(null);
    try {
      const res = await readTicket(ocrDataUrl(img));
      if (id !== readId.current) return;
      if (!res.ok) {
        setReading(res.error === "off" ? "idle" : "fail");
        return;
      }
      setOcr(res.data);
      setValues((v) => fromReading(v, res.data));
      setReading("done");
    } catch (e) {
      console.error("Lecture du ticket", e);
      if (id === readId.current) setReading("fail");
    }
  };

  const onFile = async (file: File | undefined) => {
    // Permet de reprendre la même photo après une erreur.
    if (cameraInput.current) cameraInput.current.value = "";
    if (fileInput.current) fileInput.current.value = "";
    if (!file) return;
    if (!looksLikeImage(file)) {
      setError("Choisissez une photo du ticket.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const pic = await decodeImage(file);
      const k = Math.min(1, MAX_SOURCE / Math.max(pic.width, pic.height));
      const c = document.createElement("canvas");
      c.width = Math.round(pic.width * k);
      c.height = Math.round(pic.height * k);
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(pic.img, 0, 0, c.width, c.height);
      pic.close();
      source.current = ctx.getImageData(0, 0, c.width, c.height);
      // Détection sur une version réduite.
      const s = document.createElement("canvas");
      const ks = 320 / Math.max(c.width, c.height);
      s.width = Math.max(1, Math.round(c.width * ks));
      s.height = Math.max(1, Math.round(c.height * ks));
      const sctx = s.getContext("2d", { willReadFrequently: true })!;
      sctx.drawImage(c, 0, 0, s.width, s.height);
      setQuad(detectQuad(sctx.getImageData(0, 0, s.width, s.height)));
      setDims({ w: c.width, h: c.height });
      setPreview(c.toDataURL("image/jpeg", 0.8));
      setStep("crop");
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Impossible de lire cette image.");
    } finally {
      setBusy(false);
    }
  };

  const render = async (mode: ScanFilter) => {
    if (!warped.current) return;
    const img = applyFilter(warped.current, mode);
    const blob = await new Promise<Blob>((res, rej) =>
      canvasFrom(img).toBlob((b) => (b ? res(b) : rej(new Error("Rendu impossible"))), "image/jpeg", 0.85),
    );
    setResult((old) => {
      if (old) URL.revokeObjectURL(old.url);
      return { url: URL.createObjectURL(blob), blob };
    });
  };

  const validateCrop = async () => {
    if (!source.current) return;
    setBusy(true);
    // Laisse le temps d'afficher le chargement avant le calcul.
    await new Promise((r) => setTimeout(r, 30));
    const px = quad.map((p) => ({ x: p.x * dims.w, y: p.y * dims.h }));
    const { W, H } = outputSize(px);
    warped.current = warp(source.current, px, W, H);
    await render(filter);
    setBusy(false);
    setStep("details");
    void readAuto(warped.current);
  };

  const changeFilter = async (f: ScanFilter) => {
    setFilter(f);
    setBusy(true);
    await new Promise((r) => setTimeout(r, 10));
    await render(f);
    setBusy(false);
  };

  // Déplacement des coins (souris ou doigt).
  const move = (e: React.PointerEvent) => {
    if (drag.current === null || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    const i = drag.current;
    setQuad((q) => q.map((p, j) => (j === i ? { x, y } : p)));
  };

  const save = (again: boolean, force = false) => {
    if (!result) return;
    const invalid = ticketError(values);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    setDup(null);
    start(async () => {
      try {
        if (!force) {
          const input = ticketInput(values);
          const message = await checkDuplicateTicket({ ticketDate: input.ticketDate, amount: input.amount, time: ocr?.time ?? null });
          if (message) {
            setDup({ message, again });
            return;
          }
        }
        const path = await uploadFile({
          file: result.blob,
          fileName: `ticket-${values.date}.jpg`,
          bucket: "fuel-tickets",
          companyId,
          folder: trip.driver_id,
          demo,
        });
        const res = await addTicket({
          ...ticketInput(values),
          tripId: trip.id,
          imagePath: path,
          ocr,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setCount((n) => n + 1);
        if (again) {
          toast.success("Ticket ajouté. Scannez le suivant.");
          reset();
        } else {
          toast.success("Ticket ajouté au trajet.");
          router.push(back);
        }
      } catch (e) {
        console.error("Envoi du ticket", e);
        setError("L'envoi du scan a échoué. Vérifiez la connexion et réessayez.");
      }
    });
  };

  return (
    <div className="space-y-4">
      <GlassCard className="p-4">
        <p className="text-xs text-muted-foreground">Ticket pour le trajet</p>
        <p className="text-sm font-semibold">{trip.label}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Conducteur : <span className="font-medium text-foreground">{trip.driver_name}</span>
          {count > 0 && ` · ${count} ticket${count > 1 ? "s" : ""} ajouté${count > 1 ? "s" : ""}`}
        </p>
      </GlassCard>

      <ol className="grid grid-cols-3 gap-1.5 text-[11px] font-medium">
        {["Photo", "Cadrage", "Montant"].map((l, i) => {
          const cur = ["capture", "crop", "details"].indexOf(step);
          return (
            <li key={l}>
              <span
                className={cn(
                  "block h-1.5 rounded-full",
                  i < cur ? "bg-success" : i === cur ? "bg-transport" : "bg-foreground/10",
                )}
              />
              <span className={cn("mt-1 block", i === cur ? "text-foreground" : "text-muted-foreground")}>{l}</span>
            </li>
          );
        })}
      </ol>

      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />

      {step === "capture" && (
        <GlassCard className="flex flex-col items-center gap-4 py-10 text-center">
          <span className="grid size-16 place-items-center rounded-2xl bg-transport/15 text-transport ring-1 ring-transport/30">
            <ScanLine className="size-8" />
          </span>
          <div>
            <p className="font-semibold">Scanner un ticket carburant</p>
            <p className="mt-1 text-sm text-muted-foreground">Posez le ticket à plat, bien éclairé, sur un fond sombre.</p>
          </div>
          <div className="flex w-full max-w-xs flex-col gap-2">
            <Button className="h-12 rounded-xl text-base" onClick={() => cameraInput.current?.click()} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Camera />} Prendre en photo
            </Button>
            <Button variant="outline" className="h-11 rounded-xl" onClick={() => fileInput.current?.click()} disabled={busy}>
              <ImageUp /> Choisir une image
            </Button>
          </div>
        </GlassCard>
      )}

      {step === "crop" && preview && (
        <GlassCard className="space-y-3 p-3">
          <p className="px-1 text-sm text-muted-foreground">Ajustez les 4 coins sur les bords du ticket.</p>
          <div className="flex justify-center">
            <div
              ref={box}
              className="relative touch-none select-none"
              style={{
                aspectRatio: `${dims.w} / ${dims.h}`,
                width: `min(100%, calc(62dvh * ${dims.w / dims.h}))`,
              }}
              onPointerMove={move}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local */}
              <img src={preview} alt="Photo du ticket" className="size-full rounded-lg" draggable={false} />
              <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                <polygon
                  points={quad.map((p) => `${p.x * 100},${p.y * 100}`).join(" ")}
                  fill="rgba(34,211,238,0.12)"
                  stroke="rgb(34,211,238)"
                  strokeWidth="0.6"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              {quad.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Coin ${i + 1}`}
                  className="absolute size-9 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white bg-primary/70 shadow-lg ring-2 ring-primary/50 active:cursor-grabbing"
                  style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
                  onPointerDown={(e) => {
                    drag.current = i;
                    box.current?.setPointerCapture(e.pointerId);
                  }}
                />
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" className="h-11 rounded-xl" onClick={reset}>
              <RotateCcw /> Reprendre
            </Button>
            <Button className="h-11 flex-1 rounded-xl" onClick={validateCrop} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Check />} Valider le cadrage
            </Button>
          </div>
        </GlassCard>
      )}

      {step === "details" && result && (
        <>
          <GlassCard className="space-y-3 p-3">
            <div className="flex gap-1 rounded-xl bg-foreground/[0.05] p-1">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => changeFilter(f.key)}
                  className={cn(
                    "h-8 flex-1 rounded-lg text-xs font-medium transition-colors",
                    filter === f.key ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="relative flex justify-center rounded-lg bg-white p-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local */}
              <img src={result.url} alt="Ticket scanné" className={cn("max-h-[55dvh] w-auto shadow-md", busy && "opacity-50")} />
              {busy && <Loader2 className="absolute top-1/2 left-1/2 size-6 -translate-1/2 animate-spin text-slate-500" />}
            </div>
            <Button variant="ghost" size="sm" className="rounded-lg" onClick={() => setStep("crop")}>
              <RotateCcw /> Recadrer
            </Button>
          </GlassCard>

          <GlassCard className="space-y-4">
            {reading !== "idle" && (
              <p
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-xs",
                  reading === "fail" ? "bg-amber-500/10 text-amber-700 dark:text-amber-400" : "bg-primary/10 text-foreground",
                )}
              >
                {reading === "busy" ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
                {reading === "busy"
                  ? "Lecture du ticket…"
                  : reading === "done"
                    ? "Ticket lu automatiquement : vérifiez les champs."
                    : "Lecture automatique impossible : saisissez les champs."}
              </p>
            )}
            <TicketFields values={values} onChange={setValues} />
          </GlassCard>

          {error && <FormMessage type="error">{error}</FormMessage>}
          {dup && (
            <div className="space-y-3 rounded-xl border border-vo/40 bg-vo/10 p-3 text-sm">
              <p className="flex gap-2">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-vo" />
                <span>{dup.message}</span>
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="ghost" size="sm" className="rounded-lg" onClick={() => setDup(null)}>
                  Annuler
                </Button>
                <Button size="sm" className="rounded-lg" disabled={pending} onClick={() => save(dup.again, true)}>
                  Enregistrer quand même
                </Button>
              </div>
            </div>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" className="h-11 rounded-xl" disabled={pending || reading === "busy"} onClick={() => save(true)}>
              <ScanLine /> Enregistrer et scanner un autre
            </Button>
            <Button className="h-11 rounded-xl px-5" disabled={pending || reading === "busy"} onClick={() => save(false)}>
              {pending ? <Loader2 className="animate-spin" /> : <Save />} Enregistrer le ticket
            </Button>
          </div>
        </>
      )}
      {step !== "details" && error && <FormMessage type="error">{error}</FormMessage>}
    </div>
  );
}
