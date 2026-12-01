"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { Role } from "@/lib/auth/roles";
import { isActive, navForRole } from "./nav-config";

/**
 * Liste des liens de navigation, partagée par la sidebar desktop et le menu mobile.
 * `collapsible` : masque les libellés quand la sidebar est repliée.
 */
export function NavLinks({
  role,
  collapsible = false,
  onNavigate,
  layoutId = "nav-active",
}: {
  role: Role;
  collapsible?: boolean;
  onNavigate?: () => void;
  layoutId?: string;
}) {
  const pathname = usePathname();
  const groups = navForRole(role);

  return (
    <nav className="flex flex-col gap-5">
      {groups.map((group) => (
        <div key={group.label}>
          <p
            className={cn(
              "mb-1.5 px-3 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground/80 uppercase",
              collapsible && "sidebar-collapsed:invisible sidebar-collapsed:h-0 sidebar-collapsed:mb-0",
            )}
          >
            {group.label}
          </p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    title={item.label}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors",
                      collapsible && "sidebar-collapsed:justify-center sidebar-collapsed:px-0",
                      active ? "text-foreground" : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId={layoutId}
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-xl bg-sidebar-accent ring-1 ring-border"
                      >
                        <span
                          className={cn(
                            "absolute top-2 bottom-2 left-0 w-[3px] rounded-full",
                            item.accent === "vo" ? "bg-vo" : "bg-transport",
                          )}
                        />
                      </motion.span>
                    )}
                    <Icon
                      className={cn(
                        "relative size-[18px] shrink-0 transition-colors",
                        active && (item.accent === "vo" ? "text-vo" : "text-transport"),
                      )}
                    />
                    <span className={cn("relative truncate", collapsible && "sidebar-collapsed:hidden")}>
                      {item.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
