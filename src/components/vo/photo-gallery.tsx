"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ImagePlus, Loader2, Star, Trash2, X } from "lucide-react";
import { useId, useOptimistic, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import type { VehiclePhoto } from "@/lib/data/types";
import { compressImage, uploadFile } from "@/lib/upload";
import { cn } from "@/lib/utils";
import { addVehiclePhoto, deleteVehiclePhoto, reorderVehiclePhotos, setVehicleCover } from "@/lib/vo/actions";

const ACCEPT = ["image/jpeg", "image/png", "image/webp", "image/heic"];
const MAX_FILES = 20;

function SortablePhoto({
  photo,
  index,
  onCover,
  onDelete,
  onOpen,
}: {
  photo: VehiclePhoto;
  index: number;
  onCover: () => void;
  onDelete: () => void;
  onOpen: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: photo.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("group relative aspect-[4/3] overflow-hidden rounded-xl ring-1 ring-border", isDragging && "z-10 opacity-80 shadow-2xl ring-2 ring-vo")}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={onOpen}
        aria-label={`Photo ${index + 1}${photo.is_cover ? " (couverture)" : ""}. Glisser pour réordonner.`}
        className="block size-full cursor-grab touch-manipulation active:cursor-grabbing"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- images utilisateur */}
        <img src={photo.url} alt="" className="size-full object-cover" draggable={false} />
      </button>
      {photo.is_cover && (
        <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-vo px-2 py-0.5 text-[10px] font-semibold text-white shadow">
          <Star className="size-3 fill-current" /> Couverture
        </span>
      )}
      <div className="absolute right-1.5 bottom-1.5 flex gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        {!photo.is_cover && (
          <button
            type="button"
            onClick={onCover}
            className="grid size-7 place-items-center rounded-lg bg-background/80 backdrop-blur hover:bg-background"
            aria-label="Définir comme photo de couverture"
            title="Photo de couverture"
          >
            <Star className="size-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onDelete}
          className="grid size-7 place-items-center rounded-lg bg-background/80 text-danger backdrop-blur hover:bg-background"
          aria-label="Supprimer la photo"
          title="Supprimer"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </li>
  );
}

/** Galerie photos : envoi par glisser-déposer, réordonnancement, photo de couverture. */
export function PhotoGallery({
  vehicleId,
  photos,
  companyId,
  demo,
}: {
  vehicleId: string;
  photos: VehiclePhoto[];
  companyId: string;
  demo: boolean;
}) {
  const [ordered, setOrdered] = useOptimistic(photos);
  const [uploading, setUploading] = useState(0);
  const [over, setOver] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const dndId = useId();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function handleFiles(list: FileList | File[]) {
    const files = Array.from(list).filter((f) => ACCEPT.includes(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name));
    if (!files.length) return toast.error("Formats acceptés : JPG, PNG, WebP, HEIC.");
    if (ordered.length + files.length > MAX_FILES) return toast.error(`${MAX_FILES} photos maximum par véhicule.`);
    setUploading(files.length);
    let ok = 0;
    for (const file of files) {
      try {
        // Certains formats (HEIC) ne sont pas décodables par tous les navigateurs : envoi tel quel
        const compressed = await compressImage(file).catch(() => null);
        const ref = await uploadFile({
          file: compressed ?? file,
          fileName: compressed ? file.name.replace(/\.\w+$/, ".jpg") : file.name,
          bucket: "vehicle-photos",
          companyId,
          folder: `vehicles/${vehicleId}`,
          demo,
        });
        const res = await addVehiclePhoto(vehicleId, ref);
        if (!res.ok) throw new Error(res.error);
        ok += 1;
      } catch (e) {
        toast.error(`Échec pour ${file.name}`, { description: e instanceof Error ? e.message : undefined });
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (ok) toast.success(ok > 1 ? `${ok} photos ajoutées` : "Photo ajoutée");
  }

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const from = ordered.findIndex((p) => p.id === e.active.id);
    const to = ordered.findIndex((p) => p.id === e.over!.id);
    const next = arrayMove(ordered, from, to);
    start(async () => {
      setOrdered(next);
      const res = await reorderVehiclePhotos(vehicleId, next.map((p) => p.id));
      if (!res.ok) toast.error(res.error);
    });
  }

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) =>
    start(async () => {
      const res = await fn();
      if (res.ok) toast.success(msg);
      else toast.error(res.error ?? "Action impossible");
    });

  return (
    <div>
      <div
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setOver(true);
          }
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (e.dataTransfer.files.length) void handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition-colors",
          over ? "border-vo bg-vo/10" : "border-border bg-foreground/[0.02]",
        )}
      >
        {uploading > 0 ? <Loader2 className="size-7 animate-spin text-vo" /> : <ImagePlus className="size-7 text-vo" />}
        <p className="text-sm font-medium">{uploading > 0 ? `Envoi en cours (${uploading})…` : "Glissez vos photos ici"}</p>
        <p className="text-xs text-muted-foreground">JPG, PNG, WebP ou HEIC · compressées automatiquement · {MAX_FILES} max</p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-1 rounded-xl border border-border px-3 py-1.5 text-sm hover:bg-accent"
        >
          Choisir des fichiers
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT.join(",")}
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {ordered.length > 0 && (
        <>
          <p className="mt-4 mb-2 text-xs text-muted-foreground">
            {ordered.length} photo{ordered.length > 1 ? "s" : ""} · glissez pour changer l&apos;ordre (l&apos;ordre est celui de l&apos;annonce)
          </p>
          <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={ordered.map((p) => p.id)} strategy={rectSortingStrategy}>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {ordered.map((p, i) => (
                  <SortablePhoto
                    key={p.id}
                    photo={p}
                    index={i}
                    onOpen={() => setLightbox(i)}
                    onCover={() => run(() => setVehicleCover(vehicleId, p.id), "Photo de couverture mise à jour")}
                    onDelete={() => {
                      if (window.confirm("Supprimer cette photo ?")) run(() => deleteVehiclePhoto(p.id), "Photo supprimée");
                    }}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        </>
      )}

      {lightbox !== null && ordered[lightbox] && (
        <div
          role="dialog"
          aria-modal
          aria-label="Aperçu de la photo"
          className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setLightbox(null)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setLightbox(null);
            if (e.key === "ArrowRight") setLightbox((i) => (i! + 1) % ordered.length);
            if (e.key === "ArrowLeft") setLightbox((i) => (i! - 1 + ordered.length) % ordered.length);
          }}
          tabIndex={-1}
          ref={(el) => el?.focus()}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- images utilisateur */}
          <img src={ordered[lightbox].url} alt="" className="max-h-[85vh] max-w-full rounded-xl object-contain" />
          <button type="button" aria-label="Fermer" className="absolute top-4 right-4 grid size-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20">
            <X className="size-5" />
          </button>
          <p className="absolute bottom-4 text-sm text-white/70">
            {lightbox + 1} / {ordered.length} · flèches pour naviguer
          </p>
        </div>
      )}
    </div>
  );
}
