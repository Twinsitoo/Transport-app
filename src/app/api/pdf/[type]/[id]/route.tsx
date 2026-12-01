import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getCompanyProfile, getInvoice, getQuote } from "@/lib/data/billing";
import { BillingDocument } from "@/lib/pdf/billing-document";

/**
 * PDF d'une facture ou d'un devis : /api/pdf/facture/<id> ou /api/pdf/devis/<id>.
 * Accès réservé aux utilisateurs connectés (la RLS filtre ce que chacun peut lire).
 * Ajouter ?download=1 pour forcer le téléchargement.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ type: string; id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Non autorisé", { status: 401 });
  const { type, id } = await params;
  const company = await getCompanyProfile();

  let element: React.ReactElement<DocumentProps>;
  let fileName: string;

  if (type === "facture") {
    const inv = await getInvoice(id);
    if (!inv) return new Response("Facture introuvable", { status: 404 });
    fileName = inv.number ?? `facture-brouillon-${id.slice(-6)}`;
    element = (
      <BillingDocument
        type="facture"
        company={company}
        client={inv.client}
        number={inv.number}
        issueDate={inv.issue_date}
        dueDate={inv.due_date}
        lines={inv.lines}
        vatRegime={inv.vat_regime}
        operation={inv.kind === "vente_vo" ? "biens" : "services"}
        payments={inv.payments}
        amountPaid={inv.amount_paid}
        notes={inv.notes}
        draft={inv.status === "brouillon"}
      />
    );
  } else if (type === "devis") {
    const q = await getQuote(id);
    if (!q) return new Response("Devis introuvable", { status: 404 });
    fileName = q.number ?? `devis-brouillon-${id.slice(-6)}`;
    element = (
      <BillingDocument
        type="devis"
        company={company}
        client={q.client}
        clientFallback={q.client ? null : q.notes}
        number={q.number}
        issueDate={q.issue_date}
        validUntil={q.valid_until}
        lines={q.lines}
        vatRegime="normal"
        operation="services"
        notes={q.client ? q.notes : null}
        draft={q.status === "brouillon"}
      />
    );
  } else {
    return new Response("Type inconnu", { status: 404 });
  }

  const buffer = await renderToBuffer(element);
  const disposition = request.nextUrl.searchParams.get("download") ? "attachment" : "inline";
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${fileName}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
