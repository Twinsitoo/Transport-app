/**
 * PV d'enlèvement / de livraison au format PDF : état des lieux du véhicule
 * (4 faces + compteur), relevés, dommages, réserves et signature.
 */
import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { companyLogoUrl } from "@/lib/data/settings";
import type { MissionDetail } from "@/lib/data/transport";
import type { Company, DeliveryReport, MissionVehicle } from "@/lib/data/types";
import { DAMAGE_SEVERITIES, DAMAGE_TYPES, PHOTO_SLOTS, zoneLabel } from "@/lib/driver/labels";
import { pdfText } from "./billing-document";

// Pas de césure automatique des mots (adresses, noms de ville).
Font.registerHyphenationCallback((word) => [word]);

const ACCENT = "#0e7490";
const MUTED = "#64748b";
const BORDER = "#e2e8f0";
const DANGER = "#be123c";

const s = StyleSheet.create({
  page: { paddingTop: 36, paddingBottom: 60, paddingHorizontal: 36, fontSize: 9, fontFamily: "Helvetica", color: "#0f172a" },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 16 },
  brand: { fontSize: 14, fontFamily: "Helvetica-Bold", color: ACCENT },
  small: { fontSize: 8, color: MUTED, lineHeight: 1.4 },
  title: { fontSize: 17, fontFamily: "Helvetica-Bold", textAlign: "right" },
  meta: { fontSize: 9, textAlign: "right", marginTop: 4, lineHeight: 1.5 },
  row: { flexDirection: "row", gap: 10, marginBottom: 10 },
  box: { flex: 1, padding: 8, borderWidth: 1, borderColor: BORDER, borderRadius: 4 },
  label: { fontSize: 7, color: MUTED, textTransform: "uppercase", marginBottom: 3, letterSpacing: 0.5 },
  bold: { fontFamily: "Helvetica-Bold" },
  sectionTitle: { fontSize: 8, fontFamily: "Helvetica-Bold", color: ACCENT, textTransform: "uppercase", marginTop: 6, marginBottom: 6, letterSpacing: 0.5 },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  photo: { width: 169, marginBottom: 2 },
  photoImg: { width: 169, height: 118, objectFit: "cover", borderRadius: 3, backgroundColor: "#f1f5f9" },
  caption: { fontSize: 7.5, color: MUTED, marginTop: 2 },
  tHead: { flexDirection: "row", backgroundColor: "#f1f5f9", paddingVertical: 5, paddingHorizontal: 6, fontFamily: "Helvetica-Bold", fontSize: 8 },
  tRow: { flexDirection: "row", paddingVertical: 5, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: BORDER, alignItems: "center" },
  sign: { flexDirection: "row", gap: 10, marginTop: 10 },
  signBox: { flex: 1, minHeight: 110, padding: 8, borderWidth: 1, borderColor: BORDER, borderRadius: 4 },
  footer: { position: "absolute", bottom: 26, left: 36, right: 36, borderTopWidth: 1, borderTopColor: BORDER, paddingTop: 5, fontSize: 7, color: MUTED, textAlign: "center" },
  pageNumber: { position: "absolute", bottom: 14, left: 36, right: 36, fontSize: 7, color: MUTED, textAlign: "center" },
});

const dateTime = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date(iso)).replace(" ", " à ")
    : "-";
const FUEL: Record<number, string> = { 0: "Réserve", 25: "1/4", 50: "1/2", 75: "3/4", 100: "Plein" };

export type DeliveryReportPdfProps = {
  company: Company;
  report: DeliveryReport;
  mission: MissionDetail;
  vehicle: MissionVehicle | null;
  /** Chemin → URL affichable (données ou URL signée). */
  urls: Map<string, string>;
};

export function DeliveryReportDocument({ company: c, report: r, mission: m, vehicle: v, urls }: DeliveryReportPdfProps) {
  const delivery = r.kind === "livraison";
  const title = delivery ? "PV DE LIVRAISON" : "PV D'ENLÈVEMENT";
  const logo = companyLogoUrl(c.logo_path);
  const url = (p: string | null | undefined) => (p ? (urls.get(p) ?? null) : null);
  const signature = url(r.signature_path);
  const damagePhotos = r.damages.filter((d) => url(d.photo_path));

  return (
    <Document title={`${title} mission ${m.number}`} author={c.name} creator={c.name} language="fr">
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <View style={{ width: "55%" }}>
            {logo ? (
              // eslint-disable-next-line jsx-a11y/alt-text -- composant PDF
              <Image src={logo} style={{ maxHeight: 40, maxWidth: 150, marginBottom: 5, objectFit: "contain" }} />
            ) : null}
            <Text style={s.brand}>{pdfText(c.name)}</Text>
            <Text style={[s.small, { marginTop: 3 }]}>
              {pdfText([c.address, [c.postal_code, c.city].filter(Boolean).join(" "), c.phone].filter(Boolean).join(" - "))}
            </Text>
          </View>
          <View style={{ width: "45%" }}>
            <Text style={s.title}>{pdfText(title)}</Text>
            <Text style={s.meta}>
              {pdfText(`Mission n° ${m.number}`)}
              {"\n"}
              {pdfText(`Signé le ${dateTime(r.signed_at)}`)}
              {r.lat !== null && r.lng !== null ? `\nGPS ${r.lat.toFixed(5)}, ${r.lng.toFixed(5)}` : ""}
            </Text>
          </View>
        </View>

        <View style={s.row}>
          <View style={s.box}>
            <Text style={s.label}>{delivery ? "Livraison" : "Enlèvement"}</Text>
            <Text style={s.bold}>{pdfText(delivery ? m.delivery_address : m.pickup_address)}</Text>
            <Text style={s.small}>
              {pdfText(`${delivery ? "Depuis" : "Vers"} : ${delivery ? m.pickup_address : m.delivery_address}`)}
            </Text>
            <Text style={s.small}>{pdfText(`Client : ${m.client?.display_name ?? "-"}`)}</Text>
          </View>
          <View style={s.box}>
            <Text style={s.label}>Véhicule</Text>
            <Text style={s.bold}>{pdfText(v ? `${v.make} ${v.model ?? ""}` : "Véhicule")}</Text>
            <Text style={s.small}>
              {pdfText(`Immatriculation : ${v?.plate ?? "-"}${v && !v.is_rolling ? " (non roulant)" : ""}`)}
            </Text>
            <Text style={s.small}>
              {pdfText(
                `Compteur : ${r.odometer !== null ? `${r.odometer.toLocaleString("fr-FR")} km` : "-"} - Carburant : ${
                  r.fuel_level !== null ? (FUEL[r.fuel_level] ?? `${r.fuel_level} %`) : "-"
                }`,
              )}
            </Text>
          </View>
          <View style={s.box}>
            <Text style={s.label}>Transporteur</Text>
            <Text style={s.bold}>{pdfText(m.driver?.full_name ?? "-")}</Text>
            <Text style={s.small}>{pdfText(m.truck ? `${m.truck.name} - ${m.truck.plate ?? ""}` : "Convoyage par chauffeur")}</Text>
          </View>
        </View>

        <Text style={s.sectionTitle}>État des lieux photographique</Text>
        <View style={s.photos}>
          {PHOTO_SLOTS.map((slot) => {
            const src = url(r.photos[slot.id]);
            return (
              <View key={slot.id} style={s.photo} wrap={false}>
                {src ? (
                  // eslint-disable-next-line jsx-a11y/alt-text -- composant PDF
                  <Image src={src} style={s.photoImg} />
                ) : (
                  <View style={s.photoImg} />
                )}
                <Text style={s.caption}>{pdfText(slot.label)}</Text>
              </View>
            );
          })}
        </View>

        <View wrap={false}>
          <Text style={[s.sectionTitle, { marginTop: 12 }]}>
            {pdfText(`Dommages constatés (${r.damages.length})`)}
          </Text>
          {r.damages.length === 0 ? (
            <Text>{pdfText("Aucun dommage constaté.")}</Text>
          ) : (
            <View>
              <View style={s.tHead}>
                <Text style={{ width: 20 }}>N°</Text>
                <Text style={{ width: 130 }}>Zone</Text>
                <Text style={{ width: 100 }}>Type</Text>
                <Text style={{ width: 70 }}>{pdfText("Gravité")}</Text>
                <Text style={{ flex: 1 }}>{pdfText("Précision")}</Text>
              </View>
              {r.damages.map((d, i) => (
                <View key={i} style={s.tRow}>
                  <Text style={{ width: 20 }}>{i + 1}</Text>
                  <Text style={{ width: 130 }}>{pdfText(zoneLabel(d.zone))}</Text>
                  <Text style={{ width: 100 }}>{pdfText(DAMAGE_TYPES[d.type] ?? d.type)}</Text>
                  <Text style={{ width: 70, color: d.severity === "importante" ? DANGER : "#0f172a" }}>
                    {pdfText(DAMAGE_SEVERITIES[d.severity])}
                  </Text>
                  <Text style={{ flex: 1 }}>{pdfText(d.note ?? "")}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {damagePhotos.length > 0 && (
          <View style={[s.photos, { marginTop: 8 }]}>
            {r.damages.map((d, i) =>
              url(d.photo_path) ? (
                <View key={i} style={{ width: 125 }} wrap={false}>
                  {/* eslint-disable-next-line jsx-a11y/alt-text -- composant PDF */}
                  <Image src={url(d.photo_path)!} style={{ width: 125, height: 90, objectFit: "cover", borderRadius: 3 }} />
                  <Text style={s.caption}>{pdfText(`${i + 1}. ${zoneLabel(d.zone)}`)}</Text>
                </View>
              ) : null,
            )}
          </View>
        )}

        <View wrap={false}>
          <Text style={[s.sectionTitle, { marginTop: 12 }]}>{pdfText("Réserves et remarques")}</Text>
          <Text>{pdfText(r.remarks || "Aucune réserve.")}</Text>

          <View style={s.sign}>
            <View style={s.signBox}>
              <Text style={s.label}>{pdfText(delivery ? "Le réceptionnaire" : "Le remettant")}</Text>
              <Text style={s.bold}>{pdfText(r.signer_name ?? "-")}</Text>
              {signature ? (
                // eslint-disable-next-line jsx-a11y/alt-text -- composant PDF
                <Image src={signature} style={{ height: 70, objectFit: "contain", marginTop: 4 }} />
              ) : null}
              <Text style={s.small}>{pdfText(`Signé électroniquement le ${dateTime(r.signed_at)}`)}</Text>
            </View>
            <View style={s.signBox}>
              <Text style={s.label}>Le chauffeur</Text>
              <Text style={s.bold}>{pdfText(m.driver?.full_name ?? "-")}</Text>
              <Text style={[s.small, { marginTop: 6 }]}>
                {pdfText(
                  delivery
                    ? "Le réceptionnaire reconnaît avoir reçu le véhicule dans l'état décrit dans le présent procès-verbal. Les réserves éventuelles doivent être confirmées au transporteur par lettre recommandée dans les 3 jours (art. L133-3 du Code de commerce)."
                    : "Le remettant confirme l'état du véhicule décrit dans le présent procès-verbal au moment de sa prise en charge par le transporteur.",
                )}
              </Text>
            </View>
          </View>
        </View>

        <Text style={s.footer} fixed>
          {pdfText([c.name, c.siret && `SIRET ${c.siret}`, c.phone, c.email].filter(Boolean).join(" - "))}
        </Text>
        <Text style={s.pageNumber} fixed render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`} />
      </Page>
    </Document>
  );
}
