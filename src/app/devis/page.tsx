import { MapPinned, Timer, Truck } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { RequestForm } from "@/components/transport/request-form";

export const metadata = {
  title: "Demande de devis transport",
  description: "Obtenez immédiatement le prix du transport de votre véhicule.",
};

/** Formulaire public de demande de devis (lien partageable, sans connexion). */
export default function PublicQuotePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-10">
      <header className="mb-8 flex items-center justify-between">
        <Brand />
        <ThemeToggle />
      </header>
      <div className="mb-8 max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Votre devis de <span className="text-gradient">transport de véhicule</span> en 1 minute
        </h1>
        <p className="mt-3 text-muted-foreground">
          Porte-voitures, plateau ou convoyage par chauffeur partout en France. Le prix s&apos;affiche instantanément.
        </p>
        <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <li className="flex items-center gap-2">
            <Timer className="size-4 text-transport" /> Prix immédiat
          </li>
          <li className="flex items-center gap-2">
            <Truck className="size-4 text-transport" /> 1 à 8 véhicules
          </li>
          <li className="flex items-center gap-2">
            <MapPinned className="size-4 text-transport" /> Partout en France
          </li>
        </ul>
      </div>
      <RequestForm mode="public" />
    </div>
  );
}
