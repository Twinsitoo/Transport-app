import { CalendarClock, CheckCircle2, Route, TriangleAlert } from "lucide-react";
import { connection } from "next/server";
import { GlassCard } from "@/components/glass";
import { DriverHeader } from "@/components/driver/driver-header";
import { DriverMissionCard } from "@/components/driver/driver-mission-card";
import { getDriverContext, listDriverMissions } from "@/lib/data/driver";
import { formatWeekday } from "@/lib/format";

export const metadata = { title: "Mes missions" };

function Section({ title, icon: Icon, count, children }: { title: string; icon: typeof Route; count: number; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2.5 flex items-center gap-2 px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        <Icon className="size-4" /> {title}
        <span className="ml-auto rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[11px]">{count}</span>
      </h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

/** Vue mobile chauffeur : missions du jour, à venir et livrées. */
export default async function ChauffeurPage() {
  await connection();
  const now = new Date();
  const ctx = await getDriverContext();
  const { today, upcoming, done } = await listDriverMissions(now);
  const firstName = (ctx.driverName ?? ctx.user.fullName).split(" ")[0];

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pt-3 pb-10">
      <DriverHeader user={ctx.user} title="Mes missions" />

      <div className="mt-5 px-1">
        <p className="text-sm text-muted-foreground capitalize">{formatWeekday(now)}</p>
        <h1 className="text-2xl font-semibold tracking-tight">Bonjour {firstName}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {today.length === 0
            ? "Aucune mission prévue aujourd'hui."
            : `${today.length} mission${today.length > 1 ? "s" : ""} aujourd'hui.`}
        </p>
      </div>

      {ctx.overview && (
        <GlassCard className="mt-4 p-3 text-xs text-muted-foreground">
          Aperçu administrateur : missions de tous les chauffeurs.
        </GlassCard>
      )}
      {!ctx.overview && !ctx.driverId && (
        <GlassCard className="mt-4 flex gap-3 p-4 text-sm">
          <TriangleAlert className="size-5 shrink-0 text-vo" />
          <p>Votre compte n&apos;est pas encore relié à une fiche chauffeur. Contactez votre exploitant.</p>
        </GlassCard>
      )}

      <Section title="Aujourd'hui" icon={Route} count={today.length}>
        {today.length === 0 ? (
          <GlassCard className="py-8 text-center text-sm text-muted-foreground">Rien à faire pour le moment.</GlassCard>
        ) : (
          today.map((m) => <DriverMissionCard key={m.id} m={m} showDriver={ctx.overview} />)
        )}
      </Section>

      {upcoming.length > 0 && (
        <Section title="À venir (7 jours)" icon={CalendarClock} count={upcoming.length}>
          {upcoming.map((m) => (
            <DriverMissionCard key={m.id} m={m} showDay showDriver={ctx.overview} />
          ))}
        </Section>
      )}

      {done.length > 0 && (
        <Section title="Livrées récemment" icon={CheckCircle2} count={done.length}>
          {done.map((m) => (
            <DriverMissionCard key={m.id} m={m} showDay showDriver={ctx.overview} />
          ))}
        </Section>
      )}
    </div>
  );
}
