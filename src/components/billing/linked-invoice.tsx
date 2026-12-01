"use client";

import { Loader2, Receipt } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/glass";
import { Button } from "@/components/ui/button";
import { createVehicleSaleInvoice } from "@/lib/billing/actions";
import type { InvoiceRow } from "@/lib/data/billing";
import { formatEuro } from "@/lib/format";
import { INVOICE_STATUS } from "@/lib/status";

/** Factures liées à une mission ou à un véhicule (+ création de la facture de vente VO). */
export function LinkedInvoices({
  invoices,
  saleVehicleId,
  canOpen = true,
}: {
  invoices: Pick<InvoiceRow, "id" | "number" | "effective_status" | "total_ttc">[];
  /** Si renseigné et aucune facture : bouton « Préparer la facture de vente ». */
  saleVehicleId?: string | null;
  canOpen?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      {invoices.map((i) => {
        const content = (
          <>
            <span className="font-medium">{i.number ?? "Brouillon"}</span>
            <span className="flex items-center gap-2">
              <span className="tabular-nums text-muted-foreground">{formatEuro(i.total_ttc)}</span>
              <StatusBadge map={INVOICE_STATUS} status={i.effective_status} />
            </span>
          </>
        );
        return canOpen ? (
          <Link
            key={i.id}
            href={`/facturation/factures/${i.id}`}
            className="flex items-center justify-between gap-2 rounded-xl bg-foreground/[0.04] px-3 py-2 text-sm hover:bg-foreground/[0.07]"
          >
            {content}
          </Link>
        ) : (
          <div key={i.id} className="flex items-center justify-between gap-2 rounded-xl bg-foreground/[0.04] px-3 py-2 text-sm">
            {content}
          </div>
        );
      })}
      {!invoices.length && !saleVehicleId && <p className="text-sm text-muted-foreground">Pas encore de facture.</p>}
      {!invoices.length && saleVehicleId && (
        <Button
          size="sm"
          className="w-full rounded-lg"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await createVehicleSaleInvoice(saleVehicleId);
              if (!res.ok) return void toast.error(res.error);
              toast.success("Facture de vente préparée", { description: "Vérifiez-la puis émettez-la." });
              router.push(`/facturation/factures/${res.data?.id}`);
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" /> : <Receipt />} Préparer la facture de vente
        </Button>
      )}
    </div>
  );
}
