import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { countOpenErrorGroups } from "@/server/queries/error-reports";
import { countPendingQuotes } from "@/server/queries/quotes";
import { supportCounts } from "@/server/queries/support";

export async function AdminHeader({ active }: { active: "gyms" | "support" | "announcements" | "errors" | "quotes" }) {
  const t = await getTranslations();
  const [open, support, quotes] = await Promise.all([
    countOpenErrorGroups().catch(() => 0),
    supportCounts().catch(() => ({ unread: 0, open: 0 })),
    countPendingQuotes().catch(() => 0),
  ]);
  const badge = (n: number, tone: string) =>
    n > 0 ? <span className={cn("rounded-full px-1.5 text-[11px] leading-4 font-semibold text-white tabular", tone)}>{n}</span> : null;
  const tab = (href: string, on: boolean, label: React.ReactNode) => (
    <Link href={href} className={cn("relative flex h-14 items-center gap-1.5 px-1 text-sm", on ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}>
      {label}
      {on ? <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-primary" /> : null}
    </Link>
  );
  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-5 px-4 sm:px-6">
        <Logo />
        <span className="rounded-md max-md:hidden bg-sidebar px-2 py-0.5 text-xs font-medium text-white">{t("nav.platformAdmin")}</span>
        <nav className="ms-2 flex min-w-0 items-center gap-5 overflow-x-auto whitespace-nowrap sm:ms-4">
          {tab("/admin", active === "gyms", t("errorReports.gymsNav"))}
          {tab(
            "/admin/support",
            active === "support",
            <>
              {t("adminSupport.nav")}
              {badge(support.unread, "bg-primary")}
            </>,
          )}
          {tab(
            "/admin/quotes",
            active === "quotes",
            <>
              {t("quote.admin.nav")}
              {badge(quotes, "bg-primary")}
            </>,
          )}
          {tab("/admin/announcements", active === "announcements", t("announcements.nav"))}
          {tab(
            "/admin/errors",
            active === "errors",
            <>
              {t("errorReports.nav")}
              {badge(open, "bg-destructive")}
            </>,
          )}
        </nav>
        <Link href="/dashboard" className="ms-auto shrink-0 text-sm text-muted-foreground max-sm:hidden hover:text-foreground">
          {t("admin.backToApp")}
        </Link>
      </div>
    </header>
  );
}
