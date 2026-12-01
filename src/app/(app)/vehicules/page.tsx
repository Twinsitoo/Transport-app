import { CarFront, Package, Plus, Timer, TrendingUp, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { CardSkeleton, KpiCard, KpiSkeleton, PageHeader } from "@/components/glass";
import { buttonVariants } from "@/components/ui/button";
import { StockView } from "@/components/vo/stock-view";
import { requireRoute } from "@/lib/auth/session";
import { listVehicles } from "@/lib/data/vo";
import { cn } from "@/lib/utils";

export const metadata = { title: "Stock VO" };

const IN_STOCK = ["achete", "en_preparation", "en_vente", "reserve"];

async function Stock() {
  await requireRoute("/vehicules");
  const vehicles = await listVehicles();
  const stock = vehicles.filter((v) => IN_STOCK.includes(v.status));
  const value = stock.reduce((s, v) => s + v.cost_price, 0);
  const potential = stock.reduce((s, v) => s + (v.margin ?? 0), 0);
  const days = stock.map((v) => v.days_in_stock ?? 0);
  const avg = days.length ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : 0;
  const dormant = vehicles.filter((v) => v.dormant).length;

  return (
    <>
      <section className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard label="En stock" value={stock.length} icon={CarFront} accent="vo" hint={`${vehicles.filter((v) => v.status === "repere").length} repérés`} />
        <KpiCard label="Valeur du stock" value={value} format="currency" icon={Package} accent="vo" hint="au prix de revient" />
        <KpiCard label="Marge potentielle" value={potential} format="currency" icon={TrendingUp} accent="success" hint="aux prix affichés" />
        <KpiCard label="Durée moyenne" value={avg} format="days" icon={Timer} accent="vo" hint="véhicules en stock" />
        <KpiCard
          label="Stock dormant"
          value={dormant}
          icon={TriangleAlert}
          accent={dormant ? "danger" : "success"}
          hint={dormant ? "baisse de prix suggérée" : "aucun véhicule"}
        />
      </section>
      <StockView vehicles={vehicles} />
    </>
  );
}

export default function VehiclesPage() {
  return (
    <>
      <PageHeader
        title="Stock VO"
        description="Achat, préparation et revente des véhicules d'occasion."
        actions={
          <Link href="/vehicules/nouveau" className={cn(buttonVariants(), "h-9 rounded-xl")}>
            <Plus /> Ajouter un véhicule
          </Link>
        }
      />
      <Suspense
        fallback={
          <>
            <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <KpiSkeleton key={i} />
              ))}
            </div>
            <CardSkeleton className="min-h-[420px]" />
          </>
        }
      >
        <Stock />
      </Suspense>
    </>
  );
}
