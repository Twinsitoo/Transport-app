"use client";

import { createClient } from "@/lib/supabase/client";

type Decoded = { img: CanvasImageSource; width: number; height: number; close: () => void };

/**
 * Lit une photo, quel que soit le téléphone : createImageBitmap d'abord,
 * puis repli sur <img> (Safari sait y décoder le HEIC des iPhone, et certains
 * Android échouent avec createImageBitmap sur les très grandes photos).
 */
export async function decodeImage(file: Blob): Promise<Decoded> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { img: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const el = new Image();
      el.decoding = "async";
      el.src = url;
      await el.decode();
      return { img: el, width: el.naturalWidth, height: el.naturalHeight, close: () => URL.revokeObjectURL(url) };
    } catch {
      URL.revokeObjectURL(url);
      const heic = /heic|heif/i.test(file.type) || /.hei[cf]$/i.test((file as File).name ?? "");
      throw new Error(
        heic
          ? "Photo au format HEIC illisible ici. Prenez la photo directement avec le bouton « Prendre en photo »."
          : "Impossible de lire cette photo. Réessayez avec « Prendre en photo ».",
      );
    }
  }
}

/** Fichier accepté comme image (certains téléphones n'indiquent pas le type). */
export const looksLikeImage = (file: File) =>
  file.type.startsWith("image/") || (!file.type && /.(jpe?g|png|webp|gif|hei[cf]|bmp)$/i.test(file.name || ".jpg"));

/**
 * Compresse une image dans le navigateur (JPEG, côté max 1600 px).
 * Réduit fortement le poids des photos prises au téléphone.
 */
export async function compressImage(file: File, maxSide = 1600, quality = 0.82): Promise<Blob> {
  const pic = await decodeImage(file);
  const scale = Math.min(1, maxSide / Math.max(pic.width, pic.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(pic.width * scale);
  canvas.height = Math.round(pic.height * scale);
  canvas.getContext("2d")!.drawImage(pic.img, 0, 0, canvas.width, canvas.height);
  pic.close();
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
