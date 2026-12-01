/**
 * Devis et factures au format PDF (@react-pdf/renderer), avec les mentions
 * obligatoires françaises :
 *  - CGI art. 242 nonies A et Code de commerce L441-9 (numéro, dates, identités,
 *    SIREN/SIRET, n° TVA, désignation, HT/TVA/TTC, échéance, pénalités,
 *    indemnité forfaitaire de 40 €, escompte) ;
 *  - mentions de la réforme de la facturation électronique (SIREN du client,
 *    catégorie de l'opération) ;
 *  - régime de la marge (biens d'occasion, art. 297 A et 297 E du CGI).
 * Police Helvetica standard : les caractères hors Windows-1252 sont remplacés.
 */
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { computeTotals } from "@/lib/billing/totals";
import type { Company, DocLine, Payment } from "@/lib/data/types";
import type { ClientDoc } from "@/lib/data/billing";
import { companyLogoUrl } from "@/lib/data/settings";

// ---------------------------------------------------------------------------
// Texte compatible Helvetica (Windows-1252)
// ---------------------------------------------------------------------------

export function pdfText(s: string | null | undefined): string {
  if (!s) return "";
  return s
    .replace(/[   ]/g, " ")
    .replace(/→/g, "-")
    .replace(/[ʳᵉ]/g, (c) => (c === "ʳ" ? "r" : "e"))
    .replace(/[^\u0000-ÿ€œŒšŠžŽŸ‘’“”–—…•™]/g, "?");
}

const eur = (n: number | null | undefined) =>
  n === null || n === undefined
    ? "-"
    : pdfText(new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2 }).format(n));
const date = (d: string | null | undefined) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "-");
const METHOD_LABELS: Record<string, string> = {
  virement: "virement",
  carte: "carte bancaire",
  cheque: "chèque",
  especes: "espèces",
  prelevement: "prélèvement",
  autre: "autre",
};
const pct = (n: number) => `${n.toLocaleString("fr-FR")} %`;

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const ACCENT = "#0e7490";
const MUTED = "#64748b";
const BORDER = "#e2e8f0";

const s = StyleSheet.create({
  page: { paddingTop: 40, paddingBottom: 70, paddingHorizontal: 40, fontSize: 9, fontFamily: "Helvetica", color: "#0f172a" },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 24 },
  brand: { fontSize: 16, fontFamily: "Helvetica-Bold", color: ACCENT },
  small: { fontSize: 8, color: MUTED, lineHeight: 1.4 },
  docTitle: { fontSize: 20, fontFamily: "Helvetica-Bold", textAlign: "right" },
  docMeta: { fontSize: 9, textAlign: "right", marginTop: 4, lineHeight: 1.5 },
  parties: { flexDirection: "row", justifyContent: "space-between", marginBottom: 20 },
  box: { width: "48%", padding: 10, borderWidth: 1, borderColor: BORDER, borderRadius: 4 },
  boxLabel: { fontSize: 7, color: MUTED, textTransform: "uppercase", marginBottom: 4, letterSpacing: 0.5 },
  bold: { fontFamily: "Helvetica-Bold" },
  tableHead: { flexDirection: "row", backgroundColor: "#f1f5f9", paddingVertical: 6, paddingHorizontal: 6, fontFamily: "Helvetica-Bold", fontSize: 8 },
  row: { flexDirection: "row", paddingVertical: 6, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: BORDER },
  cLabel: { flex: 1, paddingRight: 8 },
  cQty: { width: 40, textAlign: "right" },
  cPrice: { width: 75, textAlign: "right" },
  cVat: { width: 45, textAlign: "right" },
  cTotal: { width: 80, textAlign: "right" },
  totals: { marginTop: 12, marginLeft: "auto", width: 230 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  grand: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, marginTop: 4, borderTopWidth: 1.5, borderTopColor: "#0f172a", fontFamily: "Helvetica-Bold", fontSize: 11 },
  section: { marginTop: 18 },
  sectionTitle: { fontSize: 8, fontFamily: "Helvetica-Bold", color: ACCENT, textTransform: "uppercase", marginBottom: 4, letterSpacing: 0.5 },
  notice: { marginTop: 10, padding: 8, backgroundColor: "#fef3c7", borderRadius: 4, fontSize: 8.5 },
  signature: { marginTop: 18, flexDirection: "row", justifyContent: "flex-end" },
  signBox: { width: 220, height: 80, borderWidth: 1, borderColor: BORDER, borderRadius: 4, padding: 8 },
  footer: { position: "absolute", bottom: 34, left: 40, right: 40, borderTopWidth: 1, borderTopColor: BORDER, paddingTop: 6, fontSize: 7, color: MUTED, textAlign: "center", lineHeight: 1.4 },
  pageNumber: { position: "absolute", bottom: 20, left: 40, right: 40, fontSize: 7, color: MUTED, textAlign: "center" },
});

// ---------------------------------------------------------------------------
// Composant
// ---------------------------------------------------------------------------

export type BillingDocumentProps = {
  type: "facture" | "devis";
  company: Company;
  client: ClientDoc | null;
  /** Coordonnées libres (devis à un prospect hors CRM). */
  clientFallback?: string | null;
  number: string | null;
  issueDate: string;
  dueDate?: string | null;
  validUntil?: string | null;
  lines: DocLine[];
  vatRegime: "normal" | "marge";
  /** Catégorie d'opération (réforme facture électronique). */
  operation: "services" | "biens";
  payments?: Payment[];
  amountPaid?: number;
  notes?: string | null;
  draft?: boolean;
};

function siren(siret: string | null | undefined) {
  const digits = (siret ?? "").replace(/\D/g, "");
  return digits.length >= 9 ? digits.slice(0, 9).replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3") : null;
}

export function BillingDocument(p: BillingDocumentProps) {
  const totals = computeTotals(p.lines);
  const c = p.company;
  const marge = p.vatRegime === "marge";
  const isInvoice = p.type === "facture";
  const b2b = p.client?.type === "b2b";
  const title = isInvoice ? "FACTURE" : "DEVIS";
  const balance = Math.round((totals.total_ttc - (p.amountPaid ?? 0)) * 100) / 100;
  const logo = companyLogoUrl(c.logo_path);

  const companyLegal = [
    [c.name, c.legal_form].filter(Boolean).join(" "),
    c.share_capital ? `au capital de ${eur(c.share_capital)}` : null,
    c.siret ? `SIRET ${c.siret}` : null,
    c.rcs,
    c.ape_code ? `APE ${c.ape_code}` : null,
    c.vat_number ? `TVA intracommunautaire ${c.vat_number}` : null,
  ]
    .filter(Boolean)
    .join(" - ");

  return (
    <Document title={`${title} ${p.number ?? "brouillon"}`} author={c.name} creator={c.name} language="fr">
      <Page size="A4" style={s.page}>
        {/* En-tête */}
        <View style={s.header}>
          <View style={{ width: "55%" }}>
            {logo ? (
              // eslint-disable-next-line jsx-a11y/alt-text -- composant PDF (pas d'attribut alt)
              <Image src={logo} style={{ maxHeight: 48, maxWidth: 170, marginBottom: 6, objectFit: "contain" }} />
            ) : null}
            <Text style={s.brand}>{pdfText(c.name)}</Text>
            <Text style={[s.small, { marginTop: 4 }]}>
              {pdfText([c.address, [c.postal_code, c.city].filter(Boolean).join(" ")].filter(Boolean).join("\n"))}
            </Text>
            <Text style={s.small}>{pdfText([c.phone, c.email, c.website].filter(Boolean).join(" - "))}</Text>
          </View>
          <View style={{ width: "45%" }}>
            <Text style={s.docTitle}>
              {title}
              {p.draft ? " (BROUILLON)" : ""}
            </Text>
            <Text style={s.docMeta}>
              {pdfText(`N° ${p.number ?? "à attribuer à l'émission"}`)}
              {"\n"}
              {pdfText(`Date : ${date(p.issueDate)}`)}
              {isInvoice && p.dueDate ? `\n${pdfText(`Échéance : ${date(p.dueDate)}`)}` : ""}
              {!isInvoice && p.validUntil ? `\n${pdfText(`Valable jusqu'au : ${date(p.validUntil)}`)}` : ""}
            </Text>
          </View>
        </View>

        {/* Parties */}
        <View style={s.parties}>
          <View style={s.box}>
            <Text style={s.boxLabel}>Émetteur</Text>
            <Text style={s.bold}>{pdfText(c.name)}</Text>
            <Text style={s.small}>
              {pdfText([c.siret && `SIRET ${c.siret}`, c.vat_number && `TVA ${c.vat_number}`].filter(Boolean).join("\n"))}
            </Text>
          </View>
          <View style={s.box}>
            <Text style={s.boxLabel}>{isInvoice ? "Facturé à" : "Client"}</Text>
            {p.client ? (
              <>
                <Text style={s.bold}>{pdfText(p.client.display_name)}</Text>
                {p.client.company_name && (p.client.first_name || p.client.last_name) && (
                  <Text>{pdfText(`À l'attention de ${[p.client.first_name, p.client.last_name].filter(Boolean).join(" ")}`)}</Text>
                )}
                <Text style={s.small}>
                  {pdfText([p.client.address, [p.client.postal_code, p.client.city].filter(Boolean).join(" ")].filter(Boolean).join("\n"))}
                </Text>
                <Text style={s.small}>
                  {pdfText(
                    [
                      siren(p.client.siret) && `SIREN ${siren(p.client.siret)}`,
                      p.client.vat_number && `TVA ${p.client.vat_number}`,
                    ]
                      .filter(Boolean)
                      .join(" - "),
                  )}
                </Text>
              </>
            ) : (
              <Text>{pdfText(p.clientFallback || "-")}</Text>
            )}
          </View>
        </View>

        {/* Lignes */}
        <View style={s.tableHead}>
          <Text style={s.cLabel}>Désignation</Text>
          <Text style={s.cQty}>Qté</Text>
          <Text style={s.cPrice}>{marge ? "Prix unitaire" : "P.U. HT"}</Text>
          {!marge && <Text style={s.cVat}>TVA</Text>}
          <Text style={s.cTotal}>{marge ? "Montant" : "Total HT"}</Text>
        </View>
        {p.lines.map((l) => (
          <View key={l.id} style={s.row} wrap={false}>
            <View style={s.cLabel}>
              <Text>{pdfText(l.label)}</Text>
              {l.description ? <Text style={s.small}>{pdfText(l.description)}</Text> : null}
            </View>
            <Text style={s.cQty}>{pdfText(l.quantity.toLocaleString("fr-FR"))}</Text>
            <Text style={s.cPrice}>{eur(l.unit_price_ht)}</Text>
            {!marge && <Text style={s.cVat}>{pdfText(pct(l.vat_rate))}</Text>}
            <Text style={s.cTotal}>{eur(l.total_ht)}</Text>
          </View>
        ))}

        {/* Totaux */}
        <View style={s.totals} wrap={false}>
          {marge ? (
            <View style={s.grand}>
              <Text>Total à payer</Text>
              <Text>{eur(totals.total_ttc)}</Text>
            </View>
          ) : (
            <>
              <View style={s.totalRow}>
                <Text>Total HT</Text>
                <Text>{eur(totals.total_ht)}</Text>
              </View>
              {totals.byRate.map((r) => (
                <View key={r.rate} style={s.totalRow}>
                  <Text>{pdfText(`TVA ${pct(r.rate)} sur ${eur(r.base)}`)}</Text>
                  <Text>{eur(r.vat)}</Text>
                </View>
              ))}
              <View style={s.grand}>
                <Text>Total TTC</Text>
                <Text>{eur(totals.total_ttc)}</Text>
              </View>
            </>
          )}
          {isInvoice && (p.amountPaid ?? 0) > 0 && (
            <>
              <View style={s.totalRow}>
                <Text>Déjà réglé</Text>
                <Text>- {eur(p.amountPaid)}</Text>
              </View>
              <View style={[s.totalRow, s.bold]}>
                <Text>Reste à payer</Text>
                <Text>{eur(balance)}</Text>
              </View>
            </>
          )}
        </View>

        {marge && (
          <Text style={s.notice}>
            {pdfText(
              "Régime particulier - Biens d'occasion (articles 297 A et 297 E du Code général des impôts). TVA non récupérable par l'acquéreur, non mentionnée sur la facture.",
            )}
          </Text>
        )}

        {p.notes ? (
          <View style={s.section}>
            <Text style={s.sectionTitle}>Informations</Text>
            <Text>{pdfText(p.notes)}</Text>
          </View>
        ) : null}

        {/* Conditions */}
        <View style={s.section} wrap={false}>
          <Text style={s.sectionTitle}>{isInvoice ? "Conditions de paiement" : "Conditions"}</Text>
          <Text style={s.small}>
            {pdfText(
              [
                `Catégorie de l'opération : ${p.operation === "services" ? "prestation de services" : "livraison de biens"}.`,
                isInvoice
                  ? `Paiement à réception, au plus tard le ${date(p.dueDate)}. Pas d'escompte pour paiement anticipé.`
                  : `Devis valable jusqu'au ${date(p.validUntil)}. Prix ${marge ? "TTC" : "HT, TVA en sus"}.`,
                isInvoice &&
                  `En cas de retard de paiement, pénalités au taux de ${pct(c.late_penalty_rate ?? 10)} par an, exigibles dès le lendemain de l'échéance.${b2b || !p.client ? " Indemnité forfaitaire pour frais de recouvrement : 40 € (art. L441-10 et D441-5 du Code de commerce)." : ""}`,
                c.iban && `Règlement par virement : IBAN ${c.iban}${c.bic ? ` - BIC ${c.bic}` : ""}${c.bank_name ? ` (${c.bank_name})` : ""}.`,
                c.legal_mentions,
              ]
                .filter(Boolean)
                .join("\n"),
            )}
          </Text>
        </View>

        {isInvoice && p.payments && p.payments.length > 0 && (
          <View style={s.section} wrap={false}>
            <Text style={s.sectionTitle}>Règlements reçus</Text>
            {p.payments.map((pay) => (
              <Text key={pay.id} style={s.small}>
                {pdfText(`${date(pay.paid_at)} - ${eur(pay.amount)} (${METHOD_LABELS[pay.method] ?? pay.method}${pay.reference ? ` - ${pay.reference}` : ""})`)}
              </Text>
            ))}
          </View>
        )}

        {!isInvoice && (
          <View style={s.signature} wrap={false}>
            <View style={s.signBox}>
              <Text style={s.small}>Bon pour accord - date, nom et signature du client :</Text>
            </View>
          </View>
        )}

        <Text style={s.footer} fixed>
          {pdfText(companyLegal)}
        </Text>
        <Text
          style={s.pageNumber}
          fixed
          render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`}
        />
      </Page>
    </Document>
  );
}
