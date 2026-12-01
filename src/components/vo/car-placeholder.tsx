import { cn } from "@/lib/utils";

const COLOR_MAP: [RegExp, string][] = [
  [/noir/i, "#1f2937"],
  [/blanc/i, "#e5e7eb"],
  [/gris fonc/i, "#4b5563"],
  [/gris/i, "#9ca3af"],
  [/bleu/i, "#2563eb"],
  [/rouge/i, "#dc2626"],
  [/vert/i, "#16a34a"],
  [/jaune|or/i, "#eab308"],
  [/marron|brun|beige/i, "#a16207"],
];

function paint(color: string | null) {
  if (!color) return "#94a3b8";
  return COLOR_MAP.find(([re]) => re.test(color))?.[1] ?? "#94a3b8";
}

/** Visuel de remplacement quand le véhicule n'a pas encore de photo (silhouette teintée). */
export function CarPlaceholder({ color, className, label }: { color: string | null; className?: string; label?: string }) {
  const body = paint(color);
  return (
    <div
      className={cn(
        "relative grid place-items-center overflow-hidden bg-gradient-to-br from-foreground/[0.06] to-foreground/[0.02]",
        className,
      )}
      role="img"
      aria-label={label ?? "Pas encore de photo"}
    >
      <svg viewBox="0 0 200 90" className="w-3/4 max-w-[220px] drop-shadow-[0_10px_18px_rgba(0,0,0,0.35)]">
        <path
          d="M18 62 C18 52 26 47 38 45 L62 42 L82 26 C88 21 96 19 106 19 L138 19 C148 19 156 23 162 30 L174 43 C184 45 190 51 190 60 L190 66 C190 69 188 71 185 71 L172 71 C170 61 162 55 152 55 C142 55 134 61 132 71 L68 71 C66 61 58 55 48 55 C38 55 30 61 28 71 L21 71 C19 71 18 69 18 67 Z"
          fill={body}
        />
        <path d="M88 29 C92 25 97 24 104 24 L118 24 L118 42 L72 42 Z" fill="rgba(186,230,253,0.55)" />
        <path d="M123 24 L137 24 C145 24 151 27 156 33 L164 42 L123 42 Z" fill="rgba(186,230,253,0.55)" />
        <circle cx="48" cy="71" r="13" fill="#111827" />
        <circle cx="48" cy="71" r="6" fill="#9ca3af" />
        <circle cx="152" cy="71" r="13" fill="#111827" />
        <circle cx="152" cy="71" r="6" fill="#9ca3af" />
        <rect x="178" y="50" width="9" height="5" rx="2" fill="#fde68a" />
      </svg>
      <span className="absolute bottom-2 left-2 rounded-md bg-background/60 px-1.5 py-0.5 text-[10px] text-muted-foreground backdrop-blur">
        {label ?? "Pas encore de photo"}
      </span>
    </div>
  );
}
