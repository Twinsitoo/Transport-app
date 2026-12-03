import "server-only";
import { deflateSync } from "node:zlib";

/**
 * Mode démo : fabrique l'image d'un ticket carburant (PNG en niveaux de gris)
 * avec une police bitmap 5×7, pour illustrer les scans sans photo réelle.
 */

const GLYPHS: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16], Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 17, 10, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  "0": [14, 17, 19, 21, 25, 17, 14], "1": [4, 12, 4, 4, 4, 4, 14], "2": [14, 17, 1, 2, 4, 8, 31],
  "3": [31, 2, 4, 2, 1, 17, 14], "4": [2, 6, 10, 18, 31, 2, 2], "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [6, 8, 16, 30, 17, 17, 14], "7": [31, 1, 2, 4, 8, 8, 8], "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 2, 12],
  ".": [0, 0, 0, 0, 0, 12, 12], ",": [0, 0, 0, 0, 12, 4, 8], ":": [0, 12, 12, 0, 12, 12, 0],
  "/": [0, 1, 2, 4, 8, 16, 0], "-": [0, 0, 0, 31, 0, 0, 0], "*": [0, 4, 21, 14, 21, 4, 0],
  "%": [24, 25, 2, 4, 8, 19, 3], "=": [0, 0, 31, 0, 31, 0, 0], " ": [0, 0, 0, 0, 0, 0, 0],
  "(": [2, 4, 8, 8, 8, 4, 2], ")": [8, 4, 2, 2, 2, 4, 8], "#": [10, 10, 31, 10, 31, 10, 10],
  "+": [0, 4, 4, 31, 4, 4, 0], "'": [4, 4, 8, 0, 0, 0, 0], "&": [12, 18, 20, 8, 21, 18, 13],
  "!": [4, 4, 4, 4, 4, 0, 4], "?": [14, 17, 1, 2, 4, 0, 4], "_": [0, 0, 0, 0, 0, 0, 31],
};

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** PNG niveaux de gris 8 bits. */
function encodePng(width: number, height: number, pixels: Uint8Array) {
  const raw = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0;
    raw.set(pixels.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const COLS = 28;
const MAX_COLS = 40;
const SCALE = 2;
const CHAR_W = 6 * SCALE;
const LINE_H = 11 * SCALE;
const MARGIN = 18;

/** Lignes de texte → URL de données PNG (ticket blanc, encre gris foncé). */
export function receiptDataUrl(lines: string[], seed = 1): string {
  const cols = Math.min(MAX_COLS, Math.max(COLS, ...lines.map((l) => l.length)));
  const width = cols * CHAR_W + MARGIN * 2;
  const height = lines.length * LINE_H + MARGIN * 2;
  const px = new Uint8Array(width * height);
  // Papier légèrement grisé et irrégulier (grain du scan)
  let s = seed >>> 0;
  const noise = () => ((s = (s * 1664525 + 1013904223) >>> 0) >>> 24) % 6;
  for (let i = 0; i < px.length; i++) px[i] = 246 + noise();

  lines.forEach((line, row) => {
    const text = line.toUpperCase().slice(0, cols);
    for (let c = 0; c < text.length; c++) {
      const g = GLYPHS[text[c]] ?? GLYPHS[" "];
      const ox = MARGIN + c * CHAR_W;
      const oy = MARGIN + row * LINE_H;
      for (let gy = 0; gy < 7; gy++)
        for (let gx = 0; gx < 5; gx++)
          if (g[gy] & (16 >> gx))
            for (let dy = 0; dy < SCALE; dy++)
              for (let dx = 0; dx < SCALE; dx++) px[(oy + gy * SCALE + dy) * width + ox + gx * SCALE + dx] = 40;
    }
  });
  return `data:image/png;base64,${encodePng(width, height, px).toString("base64")}`;
}

const pad = (left: string, right: string) => left + " ".repeat(Math.max(1, COLS - left.length - right.length)) + right;
const center = (t: string) => " ".repeat(Math.max(0, Math.floor((COLS - t.length) / 2))) + t;
const fr = (n: number, d = 2) => n.toFixed(d).replace(".", ",");

/** Contenu type d'un ticket de station-service (station fictive). */
export function fuelReceiptLines(t: {
  station: string;
  city: string;
  date: string; // AAAA-MM-JJ
  time: string; // HH:MM
  fuel: string;
  liters: number;
  amount: number;
  pump: number;
  card: string;
}): string[] {
  const price = t.amount / t.liters;
  const vat = t.amount - t.amount / 1.2;
  const [y, m, d] = t.date.split("-");
  return [
    center(t.station),
    center(t.city),
    "-".repeat(COLS),
    pad(`DATE ${d}/${m}/${y}`, t.time),
    pad("POMPE", String(t.pump).padStart(2, "0")),
    t.fuel,
    pad("VOLUME", `${fr(t.liters)} L`),
    pad("PRIX/L", `${fr(price, 3)} EUR`),
    "-".repeat(COLS),
    pad("TOTAL TTC", `${fr(t.amount)} EUR`),
    pad("DONT TVA 20%", `${fr(vat)} EUR`),
    pad("CB", `**** ${t.card}`),
    "",
    center("MERCI DE VOTRE VISITE"),
  ];
}

/**
 * Retranscription propre d'un vrai ticket, au format des tickets de caisse,
 * à partir des données saisies ou lues (rien n'est inventé : les lignes
 * inconnues sont omises).
 */
export function transcriptReceiptLines(t: {
  /** Lecture IA : les lignes imprimées du ticket, recopiées telles quelles. */
  ocr?: { lines: string[] } | null;
  station: string | null;
  date: string; // AAAA-MM-JJ
  fuel: string | null;
  liters: number | null;
  amount: number;
}): string[] {
  const ascii = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
  if (t.ocr?.lines?.length) return ocrLines(t.ocr.lines);
  const [name, city] = (t.station ?? "").split(" - ").map((v) => ascii(v.trim()));
  const [y, m, d] = t.date.split("-");
  const lines: string[] = [];
  if (name) lines.push(center(name.slice(0, COLS)));
  if (city) lines.push(center(city.slice(0, COLS)));
  if (lines.length) lines.push("-".repeat(COLS));
  lines.push(`DATE ${d}/${m}/${y}`);
  if (t.fuel) lines.push(ascii(t.fuel));
  if (t.liters) {
    lines.push(pad("VOLUME", `${fr(t.liters)} L`));
    lines.push(pad("PRIX/L", `${fr(t.amount / t.liters, 3)} EUR`));
  }
  lines.push("-".repeat(COLS));
  lines.push(pad("TOTAL TTC", `${fr(t.amount)} EUR`));
  lines.push(pad("DONT TVA 20%", `${fr(t.amount - t.amount / 1.2)} EUR`));
  return lines;
}

/** Lignes lues par l'IA → lignes affichables (police limitée, 40 colonnes max, en-tête centré). */
function ocrLines(raw: string[]): string[] {
  const W = Math.min(MAX_COLS, Math.max(COLS, ...raw.map((l) => l.trim().length)));
  const out: string[] = [];
  let header = true;
  for (const r of raw) {
    let l = r
      .replace(/€/g, "EUR")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toUpperCase()
      .replace(/\s+/g, " ")
      .trim();
    l = [...l].map((ch) => (ch in GLYPHS ? ch : " ")).join("").trimEnd();
    if (/\d/.test(l)) header = false;
    // Séparateurs (----, ====, ****) étendus à toute la largeur.
    if (/^([-=*_])\1{3,}$/.test(l)) {
      out.push(l[0].repeat(W));
      continue;
    }
    while (l.length > W) {
      const sp = l.lastIndexOf(" ", W);
      const cut = sp > W / 2 ? sp : W;
      out.push(l.slice(0, cut).trimEnd());
      l = l.slice(cut).trimStart();
    }
    // Libellé à gauche, montant aligné à droite (« TOTAL TTC      78,15 EUR »).
    const amount = !header && /^(.*[A-Z%)])\s+(-?\d+(?:[.,]\d{1,3})?\s?(?:EUR(?:\/L)?|L)?)$/.exec(l);
    if (amount && amount[1].length + amount[2].length < W) {
      out.push(amount[1] + " ".repeat(W - amount[1].length - amount[2].length) + amount[2]);
      continue;
    }
    out.push(header ? " ".repeat(Math.max(0, Math.floor((W - l.length) / 2))) + l : l);
  }
  return out;
}
