/**
 * PDF carburant :
 * - FuelTicketDocument : un ticket scanné rendu sur une feuille A4 propre
 *   (conducteur, trajet, véhicule, détail du ticket + scan) ;
 * - MonthlyFuelReport : relevé mensuel d'un conducteur, trajets jour par jour,
 *   total par trajet, total par jour et total du mois tout en bas,
 *   suivi des tickets en annexe (une page A4 par ticket).
 */
import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { companyLogoUrl } from "@/lib/data/settings";
import type { TicketImage, TripRow } from "@/lib/data/trips";
import type { Company, FuelTicket } from "@/lib/data/types";
import { dayLabel, euro, liters, shortDate, sum } from "@/lib/trips/format";
import { pdfText } from "./billing-document";

Font.registerHyphenationCallback((word) => [word]);

const ACCENT = "#e0690c";
const MUTED = "#64748b";
const BORDER = "#e2e8f0";
const SOFT = "#f1f5f9";

const s = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingBottom: 60,
    paddingHorizontal: 36,
    fontSize: 9,
    fontFamily: "Helvetica",
    color: "#0f172a",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  brand: { fontSize: 14, fontFamily: "Helvetica-Bold", color: ACCENT },
  small: { fontSize: 8, color: MUTED, lineHeight: 1.4 },
  title: { fontSize: 16, fontFamily: "Helvetica-Bold", textAlign: "right" },
  meta: { fontSize: 9, textAlign: "right", marginTop: 4, lineHeight: 1.5 },
  row: { flexDirection: "row", gap: 8, marginBottom: 8 },
  box: {
    flex: 1,
    padding: 8,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 4,
  },
  label: {
    fontSize: 7,
    color: MUTED,
    textTransform: "uppercase",
    marginBottom: 3,
    letterSpacing: 0.5,
  },
  bold: { fontFamily: "Helvetica-Bold" },
  big: { fontSize: 13, fontFamily: "Helvetica-Bold" },
  scanWrap: {
    flex: 1,
    marginTop: 6,
    padding: 10,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fafafa",
  },
  scan: { objectFit: "contain", maxWidth: "100%", maxHeight: "100%" },
  tHead: {
    flexDirection: "row",
    backgroundColor: SOFT,
    paddingVertical: 5,
    paddingHorizontal: 6,
    fontFamily: "Helvetica-Bold",
    fontSize: 7.5,
    color: MUTED,
    textTransform: "uppercase",
  },
  tRow: {
    flexDirection: "row",
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  day: {
    flexDirection: "row",
    marginTop: 8,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderBottomWidth: 1.5,
    borderBottomColor: ACCENT,
  },
  dayTotal: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingVertical: 4,
    paddingHorizontal: 6,
    fontFamily: "Helvetica-Bold",
    fontSize: 8.5,
  },
  monthTotal: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 16,
    padding: 12,
    borderRadius: 4,
    backgroundColor: ACCENT,
    color: "#ffffff",
  },
  footer: {
    position: "absolute",
    bottom: 26,
    left: 36,
    right: 36,
    borderTopWidth: 1,
    borderTopColor: BORDER,
    paddingTop: 5,
    fontSize: 7,
    color: MUTED,
    textAlign: "center",
  },
  pageNumber: {
    position: "absolute",
    bottom: 14,
    left: 36,
    right: 36,
    fontSize: 7,
    color: MUTED,
    textAlign: "center",
  },
});

const C = {
  dates: "15%",
  trip: "37%",
  vehicle: "26%",
  tickets: "8%",
  total: "14%",
};

function Header({ company: c, title, meta }: { company: Company; title: string; meta: string[] }) {
  const logo = companyLogoUrl(c.logo_path);
  return (
    <View style={s.header}>
      <View style={{ width: "55%" }}>
        {logo ? (
          // eslint-disable-next-line jsx-a11y/alt-text -- composant PDF
          <Image
            src={logo}
            style={{
              maxHeight: 40,
              maxWidth: 150,
              marginBottom: 5,
              objectFit: "contain",
            }}
          />
        ) : null}
        <Text style={s.brand}>{pdfText(c.name)}</Text>
        <Text style={[s.small, { marginTop: 3 }]}>
          {pdfText([c.address, [c.postal_code, c.city].filter(Boolean).join(" "), c.phone].filter(Boolean).join(" - "))}
        </Text>
      </View>
      <View style={{ width: "45%" }}>
        <Text style={s.title}>{pdfText(title)}</Text>
        <Text style={s.meta}>{pdfText(meta.join("\n"))}</Text>
      </View>
    </View>
  );
}

function Footer({ company }: { company: Company }) {
  return (
    <>
      <Text style={s.footer} fixed>
        {pdfText(`${company.name} - document généré automatiquement`)}
      </Text>
      <Text style={s.pageNumber} fixed render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`} />
    </>
  );
}

const tripDates = (t: TripRow) =>
  t.end_date ? `${shortDate(t.start_date)} au ${shortDate(t.end_date)}` : shortDate(t.start_date);

/** Une page A4 : un ticket et son scan. */
function TicketPage({
  company,
  trip,
  ticket,
  image,
  original,
  index,
  count,
}: {
  company: Company;
  trip: TripRow;
  ticket: FuelTicket;
  /** Ticket retranscrit au propre (ou scan, à défaut). */
  image: TicketImage | null;
  /** Photo originale, jointe en page suivante comme justificatif. */
  original?: TicketImage | null;
  index: number;
  count: number;
}) {
  return (
    <>
    <Page size="A4" style={s.page}>
      <Header
        company={company}
        title="TICKET CARBURANT"
        meta={[`Ticket ${index} / ${count} du trajet`, `Du ${shortDate(ticket.ticket_date)}`]}
      />
      <View style={s.row}>
        <View style={s.box}>
          <Text style={s.label}>Conducteur</Text>
          <Text style={s.big}>{pdfText(trip.driver_name)}</Text>
        </View>
        <View style={[s.box, { flex: 2 }]}>
          <Text style={s.label}>Trajet - {pdfText(tripDates(trip))}</Text>
          <Text style={s.bold}>{pdfText(`${trip.departure}  >  ${trip.destination}`)}</Text>
        </View>
      </View>
      <View style={s.row}>
        <View style={s.box}>
          <Text style={s.label}>Date</Text>
          <Text style={s.bold}>{shortDate(ticket.ticket_date)}</Text>
        </View>
        <View style={s.box}>
          <Text style={s.label}>Plaque</Text>
          <Text style={s.bold}>{pdfText(trip.vehicle_plate || "-")}</Text>
        </View>
        <View style={[s.box, { flex: 2 }]}>
          <Text style={s.label}>Modèle</Text>
          <Text style={s.bold}>{pdfText(trip.vehicle_model || "-")}</Text>
        </View>
        <View style={s.box}>
          <Text style={s.label}>Carburant</Text>
          <Text style={s.bold}>{pdfText(ticket.fuel_type ?? "-")}</Text>
        </View>
        <View style={[s.box, { borderColor: ACCENT }]}>
          <Text style={s.label}>Montant TTC</Text>
          <Text style={[s.big, { color: ACCENT }]}>{pdfText(euro(ticket.amount_ttc))}</Text>
        </View>
      </View>
      <View style={s.scanWrap}>
        {image ? (
          // eslint-disable-next-line jsx-a11y/alt-text -- composant PDF
          <Image src={{ data: image.data, format: image.format }} style={s.scan} />
        ) : (
          <Text style={s.small}>Scan indisponible</Text>
        )}
      </View>
      <Footer company={company} />
    </Page>
    {original && (
      <Page size="A4" style={s.page}>
        <Header company={company} title="PHOTO ORIGINALE" meta={[`Ticket ${index} / ${count} du trajet`, `Du ${shortDate(ticket.ticket_date)}`]} />
        <Text style={s.small}>Justificatif : photo du ticket prise par le conducteur, retranscrite en page précédente.</Text>
        <View style={s.scanWrap}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- composant PDF */}
          <Image src={{ data: original.data, format: original.format }} style={s.scan} />
        </View>
        <Footer company={company} />
      </Page>
    )}
    </>
  );
}

export function FuelTicketDocument({
  company,
  trip,
  ticket,
  image,
  original = null,
}: {
  company: Company;
  trip: TripRow;
  ticket: FuelTicket;
  image: TicketImage | null;
  original?: TicketImage | null;
}) {
  const i = trip.tickets.findIndex((t) => t.id === ticket.id);
  return (
    <Document
      title={`Ticket carburant ${trip.driver_name} ${ticket.ticket_date}`}
      author={company.name}
      creator={company.name}
      language="fr"
    >
      <TicketPage
        company={company}
        trip={trip}
        ticket={ticket}
        image={image}
        original={original}
        index={i + 1}
        count={trip.tickets.length}
      />
    </Document>
  );
}

/** Relevé mensuel d'un conducteur, avec les scans en annexe. */
export function MonthlyFuelReport({
  company,
  driverName,
  month,
  trips,
  images,
  originals,
}: {
  company: Company;
  driverName: string;
  /** « décembre 2026 » */
  month: string;
  trips: TripRow[];
  images: Map<string, TicketImage | null>;
  originals?: Map<string, TicketImage | null>;
}) {
  const asc = [...trips].sort((a, b) => a.start_date.localeCompare(b.start_date) || a.created_at.localeCompare(b.created_at));
  const days = new Map<string, TripRow[]>();
  for (const t of asc) days.set(t.start_date, [...(days.get(t.start_date) ?? []), t]);
  const total = sum(asc.map((t) => t.total));
  const ticketCount = asc.reduce((n, t) => n + t.tickets.length, 0);
  const litersTotal = sum(asc.map((t) => t.liters_total));

  return (
    <Document title={`Relevé carburant ${driverName} ${month}`} author={company.name} creator={company.name} language="fr">
      <Page size="A4" style={s.page}>
        <Header company={company} title="RELEVÉ CARBURANT" meta={[`Conducteur : ${driverName}`, `Mois : ${month}`]} />
        <View style={s.row}>
          <View style={s.box}>
            <Text style={s.label}>Conducteur</Text>
            <Text style={s.big}>{pdfText(driverName)}</Text>
          </View>
          <View style={s.box}>
            <Text style={s.label}>Trajets</Text>
            <Text style={s.big}>{asc.length}</Text>
          </View>
          <View style={s.box}>
            <Text style={s.label}>Tickets</Text>
            <Text style={s.big}>{ticketCount}</Text>
          </View>
          <View style={s.box}>
            <Text style={s.label}>Litres</Text>
            <Text style={s.big}>{pdfText(liters(litersTotal))}</Text>
          </View>
        </View>

        <View style={s.tHead} fixed>
          <Text style={{ width: C.dates }}>Dates</Text>
          <Text style={{ width: C.trip }}>Trajet</Text>
          <Text style={{ width: C.vehicle }}>Véhicule</Text>
          <Text style={{ width: C.tickets, textAlign: "center" }}>Tickets</Text>
          <Text style={{ width: C.total, textAlign: "right" }}>Total</Text>
        </View>

        {asc.length === 0 && <Text style={[s.small, { padding: 10 }]}>Aucun trajet ce mois-ci.</Text>}

        {[...days].map(([day, list]) => (
          <View key={day} wrap={false}>
            <View style={s.day}>
              <Text style={s.bold}>{pdfText(dayLabel(day))}</Text>
            </View>
            {list.map((t) => (
              <View key={t.id} style={s.tRow}>
                <Text style={{ width: C.dates }}>{pdfText(tripDates(t))}</Text>
                <View style={{ width: C.trip, paddingRight: 6 }}>
                  <Text style={s.bold}>{pdfText(`${t.departure} > ${t.destination}`)}</Text>
                  {t.tickets.length > 1 && (
                    <Text style={s.small}>{pdfText(t.tickets.map((x) => euro(x.amount_ttc)).join(" + "))}</Text>
                  )}
                </View>
                <View style={{ width: C.vehicle, paddingRight: 6 }}>
                  <Text style={s.bold}>{pdfText(t.vehicle_plate || "À compléter")}</Text>
                  <Text style={s.small}>{pdfText(t.vehicle_model)}</Text>
                </View>
                <Text style={{ width: C.tickets, textAlign: "center" }}>{t.tickets.length}</Text>
                <Text style={[s.bold, { width: C.total, textAlign: "right" }]}>{pdfText(euro(t.total))}</Text>
              </View>
            ))}
            <View style={s.dayTotal}>
              <Text style={{ color: MUTED, marginRight: 8 }}>Total du jour</Text>
              <Text>{pdfText(euro(sum(list.map((t) => t.total))))}</Text>
            </View>
          </View>
        ))}

        <View style={s.monthTotal} wrap={false}>
          <View>
            <Text
              style={{
                fontSize: 8,
                textTransform: "uppercase",
                letterSpacing: 0.5,
              }}
            >
              Total du mois
            </Text>
            <Text style={{ fontSize: 9, marginTop: 2 }}>{pdfText(`${driverName} - ${month}`)}</Text>
          </View>
          <Text style={{ fontSize: 18, fontFamily: "Helvetica-Bold" }}>{pdfText(euro(total))}</Text>
        </View>
        <Footer company={company} />
      </Page>

      {asc.flatMap((t) =>
        t.tickets.map((tk, i) => (
          <TicketPage
            key={tk.id}
            company={company}
            trip={t}
            ticket={tk}
            image={images.get(tk.id) ?? null}
            original={originals?.get(tk.id) ?? null}
            index={i + 1}
            count={t.tickets.length}
          />
        )),
      )}
    </Document>
  );
}
