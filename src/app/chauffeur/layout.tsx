import { Suspense } from "react";
import { Shimmer } from "@/components/glass";
import { requireRole } from "@/lib/auth/session";

/** Espace chauffeur : réservé au rôle chauffeur (et à l'admin pour contrôle). */
async function DriverGate({ children }: { children: React.ReactNode }) {
  await requireRole(["chauffeur"]);
  return <>{children}</>;
}

export default function ChauffeurLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md space-y-4 px-4 pt-4">
          <Shimmer className="h-14 w-full rounded-2xl" />
          <Shimmer className="h-64 w-full rounded-2xl" />
        </div>
      }
    >
      <DriverGate>{children}</DriverGate>
    </Suspense>
  );
}
