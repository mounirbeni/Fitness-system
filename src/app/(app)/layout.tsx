import { daysUntil } from "@/lib/dates";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ClockIcon, LockIcon } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Nav, type NavItem } from "@/components/app/nav";
import { MobileNav } from "@/components/app/mobile-nav";
import { GymSwitcher, UserMenu } from "@/components/app/user-menu";
import { LocaleSwitcher } from "@/components/app/locale-switcher";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { ClientMessages } from "@/i18n/client-messages";
import { getGymContext, getMyGyms } from "@/lib/context";
import { VerifyEmailNotice } from "@/components/account/verify-email-notice";
import { GymThemeStyle } from "@/components/app/gym-theme-style";
import { ImportantBanner, NotificationBell, type BellItem } from "@/components/support/notifications";
import { countNewLeads } from "@/server/queries/leads";
import { getNotifications } from "@/server/queries/support";

/** Texts of the shell and of the forms found on most pages. */
const CLIENT_NAMESPACES = ["auth", "errors", "nav", "notifications", "roles", "status", "validation"];

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await getGymContext();
  const t = await getTranslations();
  const [gyms, notif, newLeads] = await Promise.all([
    getMyGyms(ctx.user.id),
    getNotifications(ctx.gym.id, ctx.user.id, ctx.gym.createdAt).catch(() => ({ items: [], unread: 0, replies: 0 })),
    ctx.can("leads.manage") ? countNewLeads(ctx.gym.id).catch(() => 0) : 0,
  ]);
  const bellItems: BellItem[] = notif.items.map((i) => ({ ...i, createdAt: i.createdAt.toISOString() }));

  const items: NavItem[] = [
    { key: "dashboard", href: "/dashboard", section: "main" as const },
    { key: "checkin", href: "/check-in", section: "main" as const },
    { key: "members", href: "/members", section: "main" as const },
    ...(ctx.can("leads.manage") ? [{ key: "prospects" as const, href: "/prospects", section: "main" as const, count: newLeads }] : []),
    { key: "classes", href: "/classes", section: "main" as const },
    ...(ctx.can("payments.create") ? [{ key: "payments" as const, href: "/payments", section: "main" as const }] : []),
    ...(ctx.can("shop.sell") ? [{ key: "shop" as const, href: "/shop", section: "main" as const }] : []),
    ...(ctx.can("cash.use") ? [{ key: "cash" as const, href: "/cash", section: "main" as const }] : []),
    ...(ctx.can("expenses.manage") ? [{ key: "expenses" as const, href: "/expenses", section: "main" as const }] : []),
    { key: "plans", href: "/plans", section: "manage" as const },
    ...(ctx.can("staff.read") ? [{ key: "staff" as const, href: "/staff", section: "manage" as const }] : []),
    ...(ctx.can("audit.read") ? [{ key: "activity" as const, href: "/activity", section: "manage" as const }] : []),
    ...(ctx.can("settings.manage") ? [{ key: "devices" as const, href: "/devices", section: "manage" as const }] : []),
    ...(ctx.can("settings.manage") ? [{ key: "site" as const, href: "/site", section: "manage" as const }] : []),
    ...(ctx.can("settings.manage") ? [{ key: "settings" as const, href: "/settings", section: "manage" as const }] : []),
    ...(ctx.can("billing.manage") ? [{ key: "billing" as const, href: "/billing", section: "manage" as const }] : []),
    ...(ctx.can("support.use") ? [{ key: "support" as const, href: "/support", section: "manage" as const }] : []),
  ];

  const switcher = (
    <GymSwitcher
      current={{ id: ctx.gym.id, name: ctx.gym.name, city: ctx.gym.city }}
      gyms={gyms.map((g) => ({ id: g.gym.id, name: g.gym.name, role: g.role }))}
    />
  );

  const trialDaysLeft =
    ctx.gym.billingStatus === "trialing" ? daysUntil(ctx.gym.trialEndsAt) : null;

  return (
    <ClientMessages namespaces={CLIENT_NAMESPACES}>
      <div className="min-h-svh bg-muted/30 lg:grid lg:grid-cols-[260px_1fr]">
        <GymThemeStyle theme={ctx.gym.theme} brand={ctx.gym.brand} />
        <aside className="sticky top-0 hidden h-svh flex-col gap-6 overflow-y-auto bg-sidebar p-4 text-sidebar-foreground lg:flex">
          <Link href="/dashboard" className="px-2 pt-1">
            <Logo light />
          </Link>
          {switcher}
          <Nav items={items} />
          <div className="mt-auto flex flex-wrap items-center gap-2">
            <LocaleSwitcher dark />
            <ThemeToggle dark />
          </div>
        </aside>

        <div className="flex min-w-0 flex-col">
          <VerifyEmailNotice />
          {!ctx.writable ? (
            <div className="flex items-center justify-center gap-2 bg-destructive px-4 py-2 text-center text-sm font-medium text-white">
              <LockIcon className="size-4" />
              {t("billing.readOnlyBanner")}
              {ctx.can("billing.manage") ? (
                <Link href="/billing" className="underline underline-offset-2">
                  {t("billing.reactivate")}
                </Link>
              ) : null}
            </div>
          ) : trialDaysLeft !== null && trialDaysLeft <= 14 ? (
            <div className="flex items-center justify-center gap-2 border-b bg-amber-50 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
              <ClockIcon className="size-3.5" />
              {t("billing.trialBanner", { days: trialDaysLeft })}
              {ctx.can("billing.manage") ? (
                <Link href="/billing" className="underline underline-offset-2">
                  {t("billing.subscribe")}
                </Link>
              ) : null}
            </div>
          ) : null}

          <ImportantBanner items={bellItems} />
          <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-3 sm:gap-3 backdrop-blur supports-backdrop-filter:bg-background/70 sm:px-6">
            <MobileNav items={items} header={switcher} />
            <div className="lg:hidden">
              <Logo />
            </div>
            <div className="ms-auto flex items-center gap-1 sm:gap-2">
              <div className="flex items-center gap-2 max-[359px]:hidden lg:hidden">
                <ThemeToggle className="max-sm:hidden" />
                <LocaleSwitcher />
              </div>
              <NotificationBell items={bellItems} replies={notif.replies} canSupport={ctx.can("support.use")} />
              <UserMenu
                name={ctx.user.name}
                email={ctx.user.email}
                role={ctx.role}
                isPlatformAdmin={ctx.user.platformRole === "admin"}
              />
            </div>
          </header>
          <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </ClientMessages>
  );
}
