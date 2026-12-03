/**
 * Traitement d'image du scanner de tickets (navigateur, sans dépendance) :
 * détection du ticket, redressement de perspective (4 coins) et rendu
 * « document » (fond blanc, ombres retirées, encre foncée).
 */

export type Pt = { x: number; y: number };
export type ScanFilter = "document" | "nb" | "couleur";

const clamp = (v: number, a = 0, b = 255) => (v < a ? a : v > b ? b : v);

/**
 * Coins probables du ticket (coordonnées 0..1) : seuil d'Otsu sur une image
 * réduite, puis plus grande zone claire d'un seul tenant (le papier).
 */
export function detectQuad(img: ImageData): Pt[] {
  const { width: w, height: h, data } = img;
  const gray = new Uint8Array(w * h);
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < w * h; i++) {
    const g = (data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114) | 0;
    gray[i] = g;
    hist[g]++;
  }
  // Otsu
  const total = w * h;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i];
  let sumB = 0,
    wB = 0,
    best = 0,
    thr = 160;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      thr = t;
    }
  }
  // Plus grande zone claire d'un seul tenant = le papier (ignore les reflets et objets clairs autour).
  const bright = (i: number) => gray[i] > thr;
  const label = new Int32Array(w * h).fill(-1);
  const queue = new Int32Array(w * h);
  let bestLabel = -1,
    bestSize = 0;
  for (let start = 0, n = 0; start < w * h; start++) {
    if (label[start] !== -1 || !bright(start)) continue;
    let head = 0,
      tail = 0,
      size = 0;
    queue[tail++] = start;
    label[start] = n;
    while (head < tail) {
      const i = queue[head++];
      size++;
      const x = i % w,
        y = (i / w) | 0;
      const visit = (j: number) => {
        if (label[j] !== -1 || !bright(j)) return;
        label[j] = n;
        queue[tail++] = j;
      };
      if (x > 0) visit(i - 1);
      if (x < w - 1) visit(i + 1);
      if (y > 0) visit(i - w);
      if (y < h - 1) visit(i + w);
    }
    if (size > bestSize) {
      bestSize = size;
      bestLabel = n;
    }
    n++;
  }
  // Zone trop petite, ou quasi toute l'image (fond clair) : cadre par défaut.
  if (bestLabel < 0 || bestSize < w * h * 0.04 || bestSize > w * h * 0.97) return defaultQuad();

  // Coins réels (ticket penché) : points extrêmes de la zone selon x+y et x−y.
  let tl = { v: Infinity, x: 0, y: 0 },
    br = { v: -Infinity, x: 0, y: 0 },
    tr = { v: -Infinity, x: 0, y: 0 },
    bl = { v: Infinity, x: 0, y: 0 };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (label[y * w + x] !== bestLabel) continue;
      if (x + y < tl.v) tl = { v: x + y, x, y };
      if (x + y > br.v) br = { v: x + y, x, y };
      if (x - y > tr.v) tr = { v: x - y, x, y };
      if (x - y < bl.v) bl = { v: x - y, x, y };
    }
  const pt = (q: { x: number; y: number }) => ({ x: Math.min(1, (q.x + 0.5) / w), y: Math.min(1, (q.y + 0.5) / h) });
  return [pt(tl), pt(tr), pt(br), pt(bl)];
}

export const defaultQuad = (): Pt[] => [
  { x: 0.06, y: 0.04 },
  { x: 0.94, y: 0.04 },
  { x: 0.94, y: 0.96 },
  { x: 0.06, y: 0.96 },
];

/** Résout A·x = b (8×8) par élimination de Gauss. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / d;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / (row[i] || 1e-12));
}

/** Homographie qui envoie le rectangle (0,0)-(W,H) sur le quadrilatère source. */
function homography(W: number, H: number, q: Pt[]): number[] {
  const src = [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H],
  ];
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const { x: u, y: v } = q[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  return [...solve(A, b), 1];
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Taille de sortie naturelle du ticket redressé (largeur fixée). */
export function outputSize(quadPx: Pt[], width = 1000) {
  const wTop = dist(quadPx[0], quadPx[1]);
  const wBot = dist(quadPx[3], quadPx[2]);
  const hL = dist(quadPx[0], quadPx[3]);
  const hR = dist(quadPx[1], quadPx[2]);
  const ratio = (hL + hR) / Math.max(1, wTop + wBot);
  const W = Math.round(Math.min(width, Math.max(wTop, wBot) * 1.5));
  return {
    W: Math.max(300, W),
    H: Math.round(clamp(Math.max(300, W) * ratio, 200, 3200)),
  };
}

/** Redresse le ticket (échantillonnage bilinéaire). quadPx en pixels de la source. */
export function warp(src: ImageData, quadPx: Pt[], W: number, H: number): ImageData {
  const m = homography(W, H, quadPx);
  const out = new ImageData(W, H);
  const s = src.data;
  const sw = src.width;
  const sh = src.height;
  const o = out.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const den = m[6] * x + m[7] * y + m[8];
      const u = (m[0] * x + m[1] * y + m[2]) / den;
      const v = (m[3] * x + m[4] * y + m[5]) / den;
      const x0 = clamp(Math.floor(u), 0, sw - 2);
      const y0 = clamp(Math.floor(v), 0, sh - 2);
      const fx = clamp(u - x0, 0, 1);
      const fy = clamp(v - y0, 0, 1);
      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;
      const j = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = s[i00 + c] + (s[i10 + c] - s[i00 + c]) * fx;
        const bot = s[i01 + c] + (s[i11 + c] - s[i01 + c]) * fx;
        o[j + c] = top + (bot - top) * fy;
      }
      o[j + 3] = 255;
    }
  }
  return out;
}

/** Fond estimé (papier) : moyenne par cellule, dilatée, puis interpolée. */
function background(gray: Float32Array, w: number, h: number, cell = 24): (x: number, y: number) => number {
  const cw = Math.ceil(w / cell);
  const ch = Math.ceil(h / cell);
  const grid = new Float32Array(cw * ch);
  for (let cy = 0; cy < ch; cy++)
    for (let cx = 0; cx < cw; cx++) {
      // Teinte du papier = valeur claire de la case (90e centile) : le texte noir ne la fausse pas.
      const vals: number[] = [];
      for (let y = cy * cell; y < Math.min(h, (cy + 1) * cell); y += 2)
        for (let x = cx * cell; x < Math.min(w, (cx + 1) * cell); x += 2) vals.push(gray[y * w + x]);
      vals.sort((a, b) => a - b);
      grid[cy * cw + cx] = vals.length ? vals[Math.floor(vals.length * 0.9)] : 255;
    }
  // Dilatation (max 3×3) : le texte ne doit pas assombrir le fond estimé.
  const dil = new Float32Array(cw * ch);
  for (let cy = 0; cy < ch; cy++)
    for (let cx = 0; cx < cw; cx++) {
      let m = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const X = cx + dx,
            Y = cy + dy;
          if (X >= 0 && Y >= 0 && X < cw && Y < ch) m = Math.max(m, grid[Y * cw + X]);
        }
      dil[cy * cw + cx] = m;
    }
  return (x, y) => {
    const gx = clamp(x / cell - 0.5, 0, cw - 1);
    const gy = clamp(y / cell - 0.5, 0, ch - 1);
    const x0 = Math.floor(gx),
      y0 = Math.floor(gy);
    const x1 = Math.min(cw - 1, x0 + 1),
      y1 = Math.min(ch - 1, y0 + 1);
    const fx = gx - x0,
      fy = gy - y0;
    const a = dil[y0 * cw + x0] + (dil[y0 * cw + x1] - dil[y0 * cw + x0]) * fx;
    const b = dil[y1 * cw + x0] + (dil[y1 * cw + x1] - dil[y1 * cw + x0]) * fx;
    return Math.max(40, a + (b - a) * fy);
  };
}

/** Applique le rendu choisi (nouvelle image, la source reste intacte). */
export function applyFilter(img: ImageData, mode: ScanFilter): ImageData {
  const { width: w, height: h } = img;
  const src = img.data;
  const out = new ImageData(w, h);
  const o = out.data;

  if (mode === "couleur") {
    // Niveaux automatiques par canal (1 % – 99 %).
    for (let c = 0; c < 3; c++) {
      const hist = new Array<number>(256).fill(0);
      for (let i = c; i < src.length; i += 4) hist[src[i]]++;
      const n = w * h;
      let lo = 0,
        hi = 255,
        acc = 0;
      for (let v = 0; v < 256; v++)
        if ((acc += hist[v]) > n * 0.01) {
          lo = v;
          break;
        }
      acc = 0;
      for (let v = 255; v >= 0; v--)
        if ((acc += hist[v]) > n * 0.01) {
          hi = v;
          break;
        }
      const k = 255 / Math.max(1, hi - lo);
      for (let i = c; i < src.length; i += 4) o[i] = clamp((src[i] - lo) * k);
    }
    for (let i = 3; i < o.length; i += 4) o[i] = 255;
    return out;
  }

  const raw = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) raw[i] = src[i * 4] * 0.299 + src[i * 4 + 1] * 0.587 + src[i * 4 + 2] * 0.114;
  // Léger flou 3×3 : retire le grain de la photo avant le seuillage.
  const gray = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let t = 0,
        n = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx,
            Y = y + dy;
          if (X >= 0 && Y >= 0 && X < w && Y < h) {
            t += raw[Y * w + X];
            n++;
          }
        }
      gray[y * w + x] = t / n;
    }
  const bg = background(gray, w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      // Division par le fond : supprime ombres et papier jauni.
      let v = (gray[i] / bg(x, y)) * 255;
      // Net : papier blanc pur, encre noire franche (rampe courte pour garder des bords lisses).
      if (mode === "nb") v = v > 215 ? 255 : v < 165 ? 0 : ((v - 165) / 50) * 255;
      else v = clamp(((v - 70) / (235 - 70)) * 255) ** 1.15 / 255 ** 0.15;
      const g = clamp(v);
      o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = g;
      o[i * 4 + 3] = 255;
    }
  return out;
}
