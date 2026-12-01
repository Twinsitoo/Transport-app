import { Receipt } from "lucide-react";
import { ModulePlaceholder } from "@/components/glass";

export const metadata = { title: "Facturation" };

export default function Page() {
  return (
    <ModulePlaceholder
      title="Facturation"
      description="Devis, factures, paiements et relances."
      icon={Receipt}
      accent="success"
      step="Module Facturation"
      features={["Devis et factures PDF","Numérotation automatique","TVA normale ou TVA sur marge","Suivi des paiements et impayés"]}
    />
  );
}
