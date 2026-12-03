import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaJSONSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/beta/json-schema";
import { FUEL_TYPES } from "./format";

/** Ce que l'IA lit sur la photo d'un ticket carburant (null = illisible / absent). */
export type TicketReading = {
  station: string | null;
  city: string | null;
  date: string | null; // AAAA-MM-JJ
  time: string | null; // HH:MM
  fuel: string | null; // une valeur de FUEL_TYPES
  liters: number | null;
  price_per_liter: number | null;
  amount_ttc: number | null;
  vat: number | null;
  pump: string | null;
  card_last4: string | null;
  /** Texte du ticket, ligne par ligne, tel qu'imprimé. */
  lines: string[];
};

const nullable = (type: "string" | "number") => ({ type: [type, "null"] as [typeof type, "null"] });

const SCHEMA = {
  type: "object",
  properties: {
    station: { ...nullable("string"), description: "Nom de la station / enseigne" },
    city: { ...nullable("string"), description: "Ville de la station" },
    date: { ...nullable("string"), description: "Date du ticket au format AAAA-MM-JJ" },
    time: { ...nullable("string"), description: "Heure HH:MM" },
    fuel: { type: ["string", "null"], enum: [...FUEL_TYPES, null], description: "Carburant acheté" },
    liters: { ...nullable("number"), description: "Volume en litres" },
    price_per_liter: { ...nullable("number"), description: "Prix au litre en euros" },
    amount_ttc: { ...nullable("number"), description: "Montant total TTC payé en euros" },
    vat: { ...nullable("number"), description: "Montant de TVA en euros" },
    pump: { ...nullable("string"), description: "Numéro de pompe" },
    card_last4: { ...nullable("string"), description: "4 derniers chiffres de la carte, sinon null" },
    lines: { type: "array", items: { type: "string" }, description: "Chaque ligne imprimée du ticket, dans l'ordre" },
  },
  required: [
    "station",
    "city",
    "date",
    "time",
    "fuel",
    "liters",
    "price_per_liter",
    "amount_ttc",
    "vat",
    "pump",
    "card_last4",
    "lines",
  ],
  additionalProperties: false,
} as const;

const PROMPT = `Voici la photo d'un ticket de carburant français.
Recopie fidèlement ce qui est imprimé, sans rien inventer : un champ illisible ou absent vaut null.
- lines : chaque ligne imprimée, dans l'ordre, en gardant les libellés et montants du ticket. Ne recopie jamais un numéro de carte complet : masque tout sauf les 4 derniers chiffres (ex. ************1234). Omets codes-barres et QR codes.
- Montants avec un point décimal (78.01), date au format AAAA-MM-JJ.
- fuel : la valeur de la liste la plus proche (Gazole pour diesel / B7 / GO, SP95-E10 pour E10, etc.).`;

export const isTicketOcrConfigured = () => !!process.env.ANTHROPIC_API_KEY;

/** Lit un ticket (image JPEG/PNG/WebP en base64). Renvoie null si la lecture échoue. */
export async function readTicketImage(base64: string, mediaType: "image/jpeg" | "image/png" | "image/webp"): Promise<TicketReading | null> {
  const client = new Anthropic();
  try {
    const res = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaJSONSchemaOutputFormat(SCHEMA) },
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
            { type: "text", text: PROMPT },
          ],
        },
      ],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) {
      console.error("Lecture du ticket", { stop: res.stop_reason });
      return null;
    }
    return sanitizeReading(res.parsed_output as TicketReading);
  } catch (e) {
    if (e instanceof Anthropic.APIError) console.error("Lecture du ticket", { status: e.status, message: e.message });
    else console.error("Lecture du ticket", e);
    return null;
  }
}

const num = (v: number | null, max: number) => (v !== null && Number.isFinite(v) && v > 0 && v < max ? v : null);
const str = (v: string | null, max = 80) => (v ? v.trim().replace(/\s+/g, " ").slice(0, max) || null : null);

/** Nettoie une lecture (aussi celle renvoyée par le navigateur avec le ticket). */
export function sanitizeReading(r: TicketReading): TicketReading {
  return {
    station: str(r.station),
    city: str(r.city),
    date: r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && !Number.isNaN(Date.parse(r.date)) ? r.date : null,
    time: r.time && /^\d{1,2}:\d{2}/.test(r.time) ? r.time.slice(0, 5) : null,
    fuel: r.fuel && (FUEL_TYPES as readonly string[]).includes(r.fuel) ? r.fuel : null,
    liters: num(r.liters, 1500),
    price_per_liter: num(r.price_per_liter, 20),
    amount_ttc: num(r.amount_ttc, 5000),
    vat: num(r.vat, 1000),
    pump: str(r.pump, 10),
    card_last4: r.card_last4 && /^\d{4}$/.test(r.card_last4) ? r.card_last4 : null,
    // Sécurité : aucun numéro long (carte) ne doit survivre dans les lignes.
    lines: (r.lines ?? [])
      .slice(0, 60)
      .map((l) => String(l).replace(/\d{8,}/g, (d) => "*".repeat(d.length - 4) + d.slice(-4)).slice(0, 60))
      .filter((l) => l.trim()),
  };
}

/**
 * La lecture concorde-t-elle avec ce qui est enregistré ? Sinon ses lignes ne
 * servent plus à la retranscription du PDF (elle reprendrait l'ancien montant).
 */
export function readingAgrees(r: TicketReading, t: { ticketDate: string; amount: number; liters: number | null }): boolean {
  const near = (a: number, b: number) => Math.abs(a - b) <= 0.01;
  if (r.amount_ttc !== null && !near(r.amount_ttc, t.amount)) return false;
  if (r.date !== null && r.date !== t.ticketDate) return false;
  if (r.liters !== null && t.liters !== null && !near(r.liters, t.liters)) return false;
  return true;
}
