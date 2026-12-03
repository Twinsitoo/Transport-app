"use client";

import { createClient } from "@/lib/supabase/client";

/**
 * Compresse une image dans le navigateur (JPEG, côté max 1600 px).
 * Réduit fortement le poids des photos prises au téléphone.
 */
export async function compressImage(file: File, maxSide = 1600, quality = 0.82): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Compression impossible"))), "image/jpeg", quality),
  );
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

const safeName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .toLowerCase()
    .slice(-80);

/**
 * Envoie un fichier et retourne la référence à enregistrer en base :
 * - Supabase : chemin « <entreprise>/<dossier>/<horodatage>-<nom> » dans le bucket ;
 * - mode démo : URL de données (le fichier reste en mémoire du serveur de démo).
 */
export async function uploadFile(opts: {
  file: Blob;
  fileName: string;
  bucket: "vehicle-photos" | "documents" | "delivery-reports" | "company-assets" | "fuel-tickets";
  companyId: string;
  folder: string;
  demo: boolean;
}): Promise<string> {
  if (opts.demo) return blobToDataUrl(opts.file);
  const path = `${opts.companyId}/${opts.folder}/${Date.now()}-${safeName(opts.fileName)}`;
  const { error } = await createClient().storage.from(opts.bucket).upload(path, opts.file, {
    contentType: opts.file.type || undefined,
    upsert: false,
  });
  if (error) throw new Error(error.message);
  return path;
}
