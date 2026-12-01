"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import type { Role } from "@/lib/auth/roles";
import { Brand } from "./brand";
import { NavLinks } from "./nav-links";

function toggleCollapsed() {
  const root = document.documentElement;
  const collapsed = root.getAttribute("data-sidebar") === "collapsed";
  if (collapsed) root.removeAttribute("data-sidebar");
  else root.setAttribute("data-sidebar", "collapsed");
  try {
    localStorage.setItem("sidebar", collapsed ? "expanded" : "collapsed");
  } catch {
    /* stockage indisponible */
  }
}

/**
 * Sidebar en verre, repliable (desktop uniquement).
 * L'état replié est porté par l'attribut data-sidebar sur <html> : pas de flash au chargement.
 */
export function Sidebar({ role }: { role: Role }) {
  return (
    <aside className="sticky top-0 hidden h-dvh shrink-0 p-3 transition-[width] duration-300 ease-out md:block md:w-64 sidebar-collapsed:md:w-[84px]">
      <div className="glass glass-highlight flex h-full flex-col rounded-2xl bg-sidebar">
        <div className="relative flex h-16 items-center px-4 sidebar-collapsed:justify-center sidebar-collapsed:px-0">
          <Brand hideTextWhenCollapsed />
        </div>

        <div className="relative flex-1 overflow-y-auto overflow-x-hidden px-3 py-2">
          <NavLinks role={role} collapsible layoutId="sidebar-active" />
        </div>

        <div className="relative border-t border-sidebar-border p-3">
          <button
            type="button"
            onClick={toggleCollapsed}
            className="flex h-9 w-full items-center gap-3 rounded-xl px-3 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground sidebar-collapsed:justify-center sidebar-collapsed:px-0"
          >
            <PanelLeftClose className="size-[18px] shrink-0 sidebar-collapsed:hidden" />
            <PanelLeftOpen className="hidden size-[18px] shrink-0 sidebar-collapsed:block" />
            <span className="sidebar-collapsed:hidden">Replier le menu</span>
            <span className="sr-only">Basculer la barre latérale</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
