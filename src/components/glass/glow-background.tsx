const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/** Fond dégradé animé avec trois « blobs » lumineux flous. */
export function GlowBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ background: "linear-gradient(135deg, var(--bg-from) 0%, var(--bg-to) 100%)" }}
      />
      <div
        className="animate-blob-1 absolute -top-[15%] -left-[10%] size-[55vmax] rounded-full blur-[110px]"
        style={{ background: "var(--blob-1)" }}
      />
      <div
        className="animate-blob-2 absolute top-[20%] -right-[15%] size-[50vmax] rounded-full blur-[120px]"
        style={{ background: "var(--blob-2)" }}
      />
      <div
        className="animate-blob-3 absolute -bottom-[25%] left-[25%] size-[45vmax] rounded-full blur-[120px]"
        style={{ background: "var(--blob-3)" }}
      />
      {/* Grain léger pour casser les aplats */}
      <div className="absolute inset-0 opacity-[0.035] mix-blend-overlay" style={{ backgroundImage: NOISE }} />
    </div>
  );
}
