"use client";

import { useState, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { MenuIcon } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { dirOf } from "@/i18n/config";
import { Nav, type NavItem } from "./nav";
import { ThemeToggle } from "./theme-toggle";

export function MobileNav({ items, header }: { items: NavItem[]; header: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" className="lg:hidden" aria-label="Menu" />}>
        <MenuIcon />
      </SheetTrigger>
      <SheetContent side={dirOf(useLocale()) === "rtl" ? "right" : "left"} className="w-72 overflow-y-auto border-sidebar-border bg-sidebar p-4 text-sidebar-foreground">
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <div className="mb-6">{header}</div>
        <Nav items={items} onNavigate={() => setOpen(false)} />
        <div className="mt-auto pt-6">
          <ThemeToggle dark />
        </div>
      </SheetContent>
    </Sheet>
  );
}
