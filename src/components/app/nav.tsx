"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  LayoutDashboardIcon,
  ScanLineIcon,
  UsersIcon,
  ReceiptIcon,
  WalletIcon,
  TagsIcon,
  UserCogIcon,
  ShieldCheckIcon,
  SettingsIcon,
  CreditCardIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS = {
  dashboard: LayoutDashboardIcon,
  checkin: ScanLineIcon,
  members: UsersIcon,
  payments: ReceiptIcon,
  cash: WalletIcon,
  plans: TagsIcon,
  staff: UserCogIcon,
  activity: ShieldCheckIcon,
  settings: SettingsIcon,
  billing: CreditCardIcon,
} as const;

export type NavItem = { key: keyof typeof ICONS; href: string; section: "main" | "manage" };

export function Nav({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const t = useTranslations();
  const pathname = usePathname();
  const sections = [
    { id: "main", items: items.filter((i) => i.section === "main") },
    { id: "manage", items: items.filter((i) => i.section === "manage") },
  ].filter((s) => s.items.length);

  return (
    <nav className="space-y-6">
      {sections.map((s) => (
        <div key={s.id} className="space-y-1">
          {s.id === "manage" ? (
            <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-sidebar-foreground/45">{t("nav.manage")}</p>
          ) : null}
          {s.items.map((item) => {
            const Icon = ICONS[item.key];
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-accent text-white shadow-[inset_2px_0_0_var(--sidebar-primary)]"
                    : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-white",
                )}
              >
                <Icon className={cn("size-4.5", active ? "text-sidebar-primary" : "text-sidebar-foreground/55 group-hover:text-sidebar-foreground")} />
                {t(`nav.${item.key}`)}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
