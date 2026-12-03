import { cn } from "@/lib/utils";

/** Libellé + champ, avec indication optionnelle à droite. */
export function Field({
  label,
  children,
  hint,
  className,
  required,
}: {
  label: string;
  children: React.ReactNode;
  hint?: React.ReactNode;
  className?: string;
  required?: boolean;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span>
          {label}
          {required && <span className="ml-0.5 text-danger">*</span>}
        </span>
        {hint}
      </span>
      {children}
    </label>
  );
}

export const inputClass =
  "h-10 w-full rounded-xl border border-border bg-foreground/[0.04] px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-ring/60 focus:ring-2 focus:ring-ring/30 disabled:opacity-60 [color-scheme:inherit]";

export const textareaClass = cn(inputClass, "h-auto min-h-20 py-2");

export function FormMessage({ type, children }: { type: "error" | "success"; children: React.ReactNode }) {
  return (
    <p
      role={type === "error" ? "alert" : "status"}
      className={
        type === "error"
          ? "rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger ring-1 ring-danger/25"
          : "rounded-xl bg-success/10 px-3 py-2 text-sm text-success ring-1 ring-success/25"
      }
    >
      {children}
    </p>
  );
}

/** Interrupteur compact (case à cocher stylée). */
export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl p-2 transition-colors hover:bg-foreground/[0.03]">
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-5 w-9 rounded-full bg-foreground/15 transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring" />
        <span className="absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4 peer-checked:bg-primary-foreground" />
      </span>
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="block text-xs text-muted-foreground">{description}</span>}
      </span>
    </label>
  );
}
