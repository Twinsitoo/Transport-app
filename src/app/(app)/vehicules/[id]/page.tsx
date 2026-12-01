import { ArrowLeft, Clock, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CardSkeleton, GlassCard, GlassCardHeader, PageHeader, StatusBadge } from "@/components/glass";
import { AdPanel } from "@/components/vo/ad-panel";
import { CarPlaceholder } from "@/components/vo/car-placeholder";
import { CostsPanel } from "@/components/vo/costs-panel";
import { DocumentsPanel } from "@/components/vo/documents-panel";
import { MarginBreakdown } from "@/components/vo/margin-card";
import { PhotoGallery } from "@/components/vo/photo-gallery";
import { DormantSuggestion, RepatriationCard } from "@/components/vo/side-cards";
import { VehicleForm } from "@/components/vo/vehicle-form";
import { VehicleStatusBar } from "@/components/vo/vehicle-status-bar";
import { VehicleTabs } from "@/components/vo/vehicle-tabs";
import { LinkedInvoices } from "@/components/billing/linked-invoice";
import { hasRole } from "@/lib/auth/roles";
import { requireRoute } from "@/lib/auth/session";
import { listInvoices } from "@/lib/data/billing";
import { getVehicle, getVoLookups } from "@/lib/data/vo";
import { isDemoMode } from "@/lib/demo/store";
import { formatDate, formatEuro, formatKm } from "@/lib/format";
import { VEHICLE_STATUS } from "@/lib/status";
import { ENERGY_LABELS, GEARBOX_LABELS } from "@/lib/vo/labels";
import { suggestPriceDrop } from "@/lib/vo/pricing";

export const metadata = { title: "Véhicule" };

async function VehicleDetailView({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRoute("/vehicules");
  const { id } = await params;
  const [v, lookups, allInvoices] = await Promise.all([getVehicle(id), getVoLookups(), listInvoices()]);
  if (!v) notFound();

  const sold = v.status === "vendu" || v.status === "livre";
  const cover = v.photos.find((p) => p.is_cover) ?? v.photos[0];
  const suggestion =
    v.dormant && v.target_sale_price && !v.recently_repriced
      ? suggestPriceDrop({
          currentPrice: v.target_sale_price,
          costPrice: v.margin.cost_price,
          daysInStock: v.margin.days_in_stock ?? 0,
          thresholdDays: v.dormant_days_threshold,
        })
      : null;
  const specs = [
    v.year && String(v.year),
    v.mileage !== null && formatKm(v.mileage),
    v.energy && ENERGY_LABELS[v.energy],
    v.gearbox && GEARBOX_LABELS[v.gearbox],
    v.color,
    v.plate,
  ].filter(Boolean) as string[];

  return (
    <>
      <Link href="/vehicules" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Stock VO
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {v.make} {v.model}
            <StatusBadge map={VEHICLE_STATUS} status={v.status} className="text-sm" />
            {v.dormant && (
              <span className="inline-flex items-center gap-1 rounded-full bg-danger/15 px-2 py-0.5 text-xs font-semibold text-danger">
                <TriangleAlert className="size-3.5" /> Dormant
              </span>
            )}
          </span>
        }
        description={`${v.reference}${v.version ? ` · ${v.version}` : ""}`}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-4">
          <GlassCard flush className="overflow-hidden">
            <div className="grid sm:grid-cols-[280px_1fr]">
              <div className="aspect-[16/10] sm:aspect-auto sm:h-full">
                {cover ? (
                  // eslint-disable-next-line @next/next/no-img-element -- image utilisateur
                  <img src={cover.url} alt={`${v.make} ${v.model}`} className="size-full object-cover" />
                ) : (
                  <CarPlaceholder color={v.color} className="size-full min-h-44" />
                )}
              </div>
              <div className="p-5">
                <div className="flex flex-wrap gap-1.5">
                  {specs.map((s) => (
                    <span key={s} className="rounded-full bg-foreground/[0.05] px-2.5 py-1 text-xs ring-1 ring-border">
                      {s}
                    </span>
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-muted-foreground">{sold ? "Vendu" : "Prix affiché"}</p>
                    <p className="text-xl font-bold tabular-nums">{formatEuro(sold ? v.sold_price : v.target_sale_price)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Acheté le</p>
                    <p className="font-medium">{formatDate(v.purchase_date)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">{sold ? "Durée de stock" : "En stock depuis"}</p>
                    <p className="inline-flex items-center gap-1 font-medium">
                      <Clock className="size-3.5 text-muted-foreground" />
                      {v.margin.days_in_stock !== null ? `${v.margin.days_in_stock} jours` : "—"}
                    </p>
                  </div>
                  {v.supplier_name && (
                    <div>
                      <p className="text-xs text-muted-foreground">Fournisseur</p>
                      <p className="font-medium">{v.supplier_name}</p>
                    </div>
                  )}
                  {sold && (
                    <div>
                      <p className="text-xs text-muted-foreground">Acheteur</p>
                      <p className="font-medium">{v.buyer_name ?? "Particulier"}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </GlassCard>

          <GlassCard>
            <VehicleStatusBar vehicleId={v.id} status={v.status} targetPrice={v.target_sale_price} clients={lookups.clients} />
          </GlassCard>

          <VehicleTabs
            tabs={[
              {
                id: "frais",
                label: "Frais",
                count: v.costs.length,
                content: (
                  <GlassCard>
                    <CostsPanel vehicleId={v.id} costs={v.costs} suppliers={lookups.suppliers} />
                  </GlassCard>
                ),
              },
              {
                id: "photos",
                label: "Photos",
                count: v.photos.length,
                content: (
                  <GlassCard>
                    <PhotoGallery vehicleId={v.id} photos={v.photos} companyId={lookups.companyId} demo={isDemoMode} />
                  </GlassCard>
                ),
              },
              {
                id: "annonce",
                label: "Annonce",
                content: (
                  <GlassCard>
                    <AdPanel vehicleId={v.id} initialTitle={v.ad_title ?? null} initialText={v.ad_text ?? null} generatedAt={v.ad_generated_at ?? null} />
                  </GlassCard>
                ),
              },
              {
                id: "documents",
                label: "Documents",
                count: v.documents.length,
                content: (
                  <GlassCard>
                    <DocumentsPanel vehicleId={v.id} documents={v.documents} companyId={lookups.companyId} demo={isDemoMode} />
                  </GlassCard>
                ),
              },
              {
                id: "fiche",
                label: "Fiche",
                content: <VehicleForm lookups={lookups} vehicle={v} totalCosts={v.margin.total_costs} />,
              },
            ]}
          />
        </div>

        <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <GlassCard accent="vo">
            <GlassCardHeader title="Marge" description={v.vat_regime === "marge" ? "Régime de la TVA sur marge" : "Régime de TVA normal"} />
            <MarginBreakdown
              purchasePrice={v.purchase_price}
              totalCosts={v.margin.total_costs}
              salePrice={sold ? v.sold_price : v.target_sale_price}
              vatRegime={v.vat_regime}
              saleLabel={sold ? "Prix de vente réel" : "Prix de vente affiché"}
            />
          </GlassCard>

          {suggestion && v.target_sale_price && (
            <DormantSuggestion
              vehicleId={v.id}
              days={v.margin.days_in_stock ?? 0}
              threshold={v.dormant_days_threshold}
              currentPrice={v.target_sale_price}
              suggested={suggestion.suggested}
              dropPct={suggestion.dropPct}
            />
          )}

          {sold && (
            <GlassCard>
              <GlassCardHeader title="Facture de vente" description={v.vat_regime === "marge" ? "TVA sur marge" : "TVA normale"} />
              <LinkedInvoices invoices={allInvoices.filter((i) => i.vehicle_id === v.id)} saleVehicleId={v.id} />
            </GlassCard>
          )}

          <GlassCard>
            <GlassCardHeader title="Transport" description="Rapatriement du véhicule acheté" />
            <RepatriationCard
              vehicleId={v.id}
              missions={v.missions}
              canCreate={!sold && v.status !== "repere"}
              canOpenMissions={hasRole(user.role, ["exploitant"])}
            />
          </GlassCard>
        </div>
      </div>
    </>
  );
}

export default function VehiclePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<CardSkeleton className="min-h-[480px]" />}>
      <VehicleDetailView params={params} />
    </Suspense>
  );
}
