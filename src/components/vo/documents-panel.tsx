"use client";

import { Download, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, inputClass } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { DocumentRow } from "@/lib/data/types";
import { formatDate } from "@/lib/format";
import { uploadFile } from "@/lib/upload";
import { cn } from "@/lib/utils";
import { addVehicleDocument, deleteVehicleDocument } from "@/lib/vo/actions";
import { VEHICLE_DOC_TYPES } from "@/lib/vo/labels";

const MAX_MB = 20;

/** Documents du véhicule : carte grise, CT, factures… (stockage privé). */
export function DocumentsPanel({
  vehicleId,
  documents,
  companyId,
  demo,
}: {
  vehicleId: string;
  documents: DocumentRow[];
  companyId: string;
  demo: boolean;
}) {
  const [docType, setDocType] = useState("carte_grise");
  const [expires, setExpires] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const typeDef = VEHICLE_DOC_TYPES.find((t) => t.value === docType)!;
  const today = new Date().toISOString().slice(0, 10);

  function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return void toast.error("Choisissez un fichier.");
    if (file.size > (demo ? 2 : MAX_MB) * 1024 * 1024)
      return void toast.error(`Fichier trop lourd (${demo ? "2 Mo en démo" : `${MAX_MB} Mo max`}).`);
    start(async () => {
      try {
        const path = await uploadFile({ file, fileName: file.name, bucket: "documents", companyId, folder: `vehicles/${vehicleId}`, demo });
        const res = await addVehicleDocument(vehicleId, {
          doc_type: docType,
          label: typeDef.label,
          file_path: path,
          mime_type: file.type || "application/octet-stream",
          size_bytes: file.size,
          expires_at: typeDef.expires && expires ? expires : null,
        });
        if (!res.ok) throw new Error(res.error);
        toast.success("Document ajouté");
        setFile(null);
        setExpires("");
        if (inputRef.current) inputRef.current.value = "";
      } catch (err) {
        toast.error("Envoi impossible", { description: err instanceof Error ? err.message : undefined });
      }
    });
  }

  return (
    <div>
      <ul className="space-y-2">
        {documents.map((d) => {
          const expired = d.expires_at && d.expires_at < today;
          return (
            <li key={d.id} className="flex items-center gap-3 rounded-xl bg-foreground/[0.03] p-3 ring-1 ring-border">
              <FileText className="size-5 shrink-0 text-vo" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{d.label ?? d.doc_type}</p>
                <p className="text-xs text-muted-foreground">
                  Ajouté le {formatDate(d.created_at)}
                  {d.size_bytes ? ` · ${Math.max(1, Math.round(d.size_bytes / 1024))} Ko` : ""}
                  {d.expires_at && (
                    <span className={cn(expired && "font-medium text-danger")}> · {expired ? "expiré le" : "valable jusqu'au"} {formatDate(d.expires_at)}</span>
                  )}
                </p>
              </div>
              {d.url && (
                <a href={d.url} target="_blank" rel="noreferrer" download={demo ? `${d.doc_type}` : undefined} className="grid size-8 place-items-center rounded-lg hover:bg-accent" aria-label="Ouvrir le document">
                  <Download className="size-4" />
                </a>
              )}
              <button
                type="button"
                aria-label="Supprimer le document"
                className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-danger/10 hover:text-danger"
                onClick={() => {
                  if (!window.confirm("Supprimer ce document ?")) return;
                  start(async () => {
                    const res = await deleteVehicleDocument(d.id);
                    if (res.ok) toast.success("Document supprimé");
                    else toast.error(res.error);
                  });
                }}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          );
        })}
        {!documents.length && <p className="py-6 text-center text-sm text-muted-foreground">Aucun document.</p>}
      </ul>

      <form onSubmit={upload} className="mt-5 grid gap-3 rounded-xl bg-foreground/[0.03] p-3 ring-1 ring-border sm:grid-cols-2 lg:grid-cols-[200px_1fr_170px_auto] lg:items-end">
        <Field label="Type">
          <select className={inputClass} value={docType} onChange={(e) => setDocType(e.target.value)}>
            {VEHICLE_DOC_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Fichier (PDF ou image)">
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp,image/heic"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className={cn(inputClass, "pt-2 file:mr-3 file:rounded-lg file:border-0 file:bg-vo/15 file:px-2 file:py-0.5 file:text-xs file:text-vo")}
          />
        </Field>
        <Field label="Valable jusqu'au">
          <input type="date" className={inputClass} disabled={!typeDef.expires} value={expires} onChange={(e) => setExpires(e.target.value)} />
        </Field>
        <Button type="submit" disabled={pending || !file} className="h-10 rounded-xl">
          {pending ? <Loader2 className="animate-spin" /> : <Upload />} Envoyer
        </Button>
      </form>
    </div>
  );
}
