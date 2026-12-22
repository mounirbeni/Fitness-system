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
  TrendingUpIcon,
  TagsIcon,
  UserCogIcon,
  ShieldCheckIcon,
  SettingsIcon,
  CreditCardIcon,
  GlobeIcon,
  LifeBuoyIcon,
  CalendarDaysIcon,
  ShoppingBagIcon,
  ScanFaceIcon,
  UserRoundSearchIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS = {
  dashboard: LayoutDashboardIcon,
  checkin: ScanLineIcon,
  members: UsersIcon,
  payments: ReceiptIcon,
  cash: WalletIcon,
  expenses: TrendingUpIcon,
  plans: TagsIcon,
  staff: UserCogIcon,
  activity: ShieldCheckIcon,
  settings: SettingsIcon,
  billing: CreditCardIcon,
  site: GlobeIcon,
  support: LifeBuoyIcon,
  classes: CalendarDaysIcon,
  shop: ShoppingBagIcon,
  devices: ScanFaceIcon,
  prospects: UserRoundSearchIcon,
} as const;

export type NavItem = { key: keyof typeof ICONS; href: string; section: "main" | "manage"; /** Things waiting there. */ count?: number };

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
                    ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-[0_8px_20px_-8px_var(--sidebar-primary)]"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-white",
                )}
              >
                <Icon className={cn("size-4.5", active ? "text-sidebar-primary-foreground" : "text-sidebar-foreground/50 group-hover:text-sidebar-foreground")} />
                {t(`nav.${item.key}`)}
                {item.count ? (
                  <span className="ms-auto rounded-full bg-white/15 px-1.5 text-xs font-semibold tabular text-white">{item.count > 99 ? "99+" : item.count}</span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
