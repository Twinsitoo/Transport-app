import { CardSkeleton, KpiSkeleton, Shimmer } from "@/components/glass";

/** Squelette affiché pendant la lecture de la session. */
export function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 p-3 md:block sidebar-collapsed:md:w-[84px]">
        <div className="glass h-full rounded-2xl p-4">
          <Shimmer className="h-9 w-9 rounded-xl" />
          <div className="mt-8 space-y-3">
            {Array.from({ length: 9 }).map((_, i) => (
              <Shimmer key={i} className="h-8 w-full" />
            ))}
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="px-3 pt-3 md:pl-0">
          <div className="glass h-14 rounded-2xl" />
        </div>
        <main className="flex-1 px-3 pt-6 sm:px-5 md:pr-3 md:pl-2 lg:px-6">
          <PageSkeleton />
        </main>
      </div>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1600px]">
      <Shimmer className="h-8 w-64" />
      <Shimmer className="mt-3 mb-6 h-4 w-96 max-w-full" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <KpiSkeleton key={i} />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <CardSkeleton className="lg:col-span-2" />
        <CardSkeleton />
      </div>
    </div>
  );
}
