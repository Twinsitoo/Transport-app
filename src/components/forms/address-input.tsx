"use client";

import { MapPin } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { inputClass } from "./field";

type Suggestion = { label: string; context: string };

/**
 * Champ adresse avec autocomplétion (Base Adresse Nationale, api-adresse.data.gouv.fr).
 * Clavier : ↑ ↓ pour naviguer, Entrée pour choisir, Échap pour fermer.
 */
export function AddressInput({
  value,
  onChange,
  placeholder,
  required,
  name,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  name?: string;
}) {
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const skipNext = useRef(false);

  useEffect(() => {
    if (skipNext.current) {
      skipNext.current = false;
      return;
    }
    const q = value.trim();
    if (q.length < 4) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(q)}&limit=5&autocomplete=1`,
          { signal: ctrl.signal },
        );
        const json = (await res.json()) as { features?: { properties: { label: string; context: string } }[] };
        const next = (json.features ?? []).map((f) => ({ label: f.properties.label, context: f.properties.context }));
        setItems(next);
        setOpen(next.length > 0);
        setActive(-1);
      } catch {
        /* réseau indisponible : saisie libre */
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [value]);

  function choose(s: Suggestion) {
    skipNext.current = true;
    onChange(s.label);
    setOpen(false);
  }

  return (
    <div className="relative">
      <MapPin className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        name={name}
        value={value}
        required={required}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        placeholder={placeholder ?? "N°, rue, code postal, ville"}
        className={cn(inputClass, "pl-9")}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onFocus={() => items.length && setOpen(true)}
        onKeyDown={(e) => {
          if (!open) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(items.length - 1, a + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            choose(items[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full right-0 left-0 z-50 mt-1 overflow-hidden rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-xl backdrop-blur-xl"
        >
          {items.map((s, i) => (
            <li
              key={s.label}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(s);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "cursor-pointer rounded-lg px-3 py-2 text-sm",
                i === active ? "bg-accent" : "hover:bg-accent/60",
              )}
            >
              <span className="block">{s.label}</span>
              <span className="block text-xs text-muted-foreground">{s.context}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
