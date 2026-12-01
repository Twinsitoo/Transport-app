"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Bascule sombre / clair. L'icône affichée est pilotée par CSS (pas d'état à hydrater). */
export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const isDark = root.classList.toggle("dark");
    try {
      localStorage.setItem("theme", isDark ? "dark" : "light");
    } catch {
      /* stockage indisponible : le choix ne sera pas mémorisé */
    }
  }

  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label="Changer de thème" className="rounded-xl">
      <Sun className="hidden size-4.5 dark:block" />
      <Moon className="size-4.5 dark:hidden" />
    </Button>
  );
}
