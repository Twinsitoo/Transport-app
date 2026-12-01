"use client";

import { Menu } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { Role } from "@/lib/auth/roles";
import { Brand } from "./brand";
import { NavLinks } from "./nav-links";

/** Menu latéral en tiroir pour mobile et tablette. */
export function MobileNav({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button variant="ghost" size="icon" className="rounded-xl md:hidden" aria-label="Ouvrir le menu">
            <Menu className="size-5" />
          </Button>
        }
      />
      <SheetContent side="left" className="w-72 border-border bg-popover p-0 backdrop-blur-2xl">
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <div className="flex h-16 items-center px-5">
          <Brand />
        </div>
        <div className="overflow-y-auto px-3 pb-6">
          <NavLinks role={role} layoutId="mobile-active" onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
