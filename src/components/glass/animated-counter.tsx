"use client";

import { animate, useInView, useMotionValue, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";

export type CounterFormat = "currency" | "number" | "percent" | "days";

function render(value: number, format: CounterFormat): string {
  switch (format) {
    case "currency":
      return formatEuro(Math.round(value));
    case "percent":
      return formatPercent(value);
    case "days":
      return `${Math.round(value)} j`;
    default:
      return formatNumber(Math.round(value));
  }
}

/** Compteur animé de 0 jusqu'à la valeur, déclenché à l'apparition. */
export function AnimatedCounter({
  value,
  format = "number",
  duration = 1.2,
  className,
}: {
  value: number;
  format?: CounterFormat;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);

  useEffect(() => {
    return mv.on("change", (v) => {
      if (ref.current) ref.current.textContent = render(v, format);
    });
  }, [mv, format]);

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      mv.set(value);
      return;
    }
    const controls = animate(mv, value, { duration, ease: [0.16, 1, 0.3, 1] });
    return () => controls.stop();
  }, [inView, value, duration, reduce, mv]);

  // Le rendu serveur affiche directement la valeur finale (lisible même sans JS).
  return (
    <span ref={ref} className={className} suppressHydrationWarning>
      {render(value, format)}
    </span>
  );
}
