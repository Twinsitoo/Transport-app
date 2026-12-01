import { Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { CopyLinkButton } from "@/components/data/copy-button";
import { CardSkeleton, GlassCard, PageHeader } from "@/components/glass";
import { RequestsTable } from "@/components/transport/requests-table";
import { buttonVariants } from "@/components/ui/button";
import { requireRoute } from "@/lib/auth/session";
import { listRequests } from "@/lib/data/transport";
import { cn } from "@/lib/utils";

export const metadata = { title: "Demandes de transport" };

async function Requests() {
  await requireRoute("/transport/demandes");
  const rows = await listRequests();
  return (
    <GlassCard>
      <RequestsTable rows={rows} />
    </GlassCard>
  );
}

export default function RequestsPage() {
  return (
    <>
      <PageHeader
        title="Demandes de transport"
        description="Devis reçus par le formulaire public ou saisis par l'équipe, prix calculé automatiquement."
        actions={
          <>
            <CopyLinkButton path="/devis" label="Lien du formulaire public" />
            <Link href="/transport/demandes/nouvelle" className={cn(buttonVariants(), "h-9 rounded-xl")}>
              <Plus /> Nouvelle demande
            </Link>
          </>
        }
      />
      <Suspense fallback={<CardSkeleton />}>
        <Requests />
      </Suspense>
    </>
  );
}
