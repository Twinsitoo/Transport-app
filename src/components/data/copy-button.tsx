"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/** Copie un lien (chemin relatif complété avec l'origine du site). */
export function CopyLinkButton({ path, label, className }: { path: string; label: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        const url = new URL(path, window.location.origin).toString();
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          toast.success("Lien copié", { description: url });
          setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error("Copie impossible", { description: url });
        }
      }}
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-foreground/[0.04] px-3 text-sm font-medium transition-colors hover:bg-foreground/[0.08]",
        className,
      )}
    >
      {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
      {label}
    </button>
  );
}
