import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { countOpenErrorGroups } from "@/server/queries/error-reports";

export async function AdminHeader({ active }: { active: "gyms" | "errors" }) {
  const t = await getTranslations();
  const open = await countOpenErrorGroups().catch(() => 0);
  const tab = (href: string, on: boolean, label: React.ReactNode) => (
    <Link href={href} className={cn("relative flex h-14 items-center gap-1.5 px-1 text-sm", on ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}>
      {label}
      {on ? <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-primary" /> : null}
    </Link>
  );
  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-5 px-6">
        <Logo />
        <span className="rounded-md bg-sidebar px-2 py-0.5 text-xs font-medium text-white">{t("nav.platformAdmin")}</span>
        <nav className="ml-4 flex items-center gap-5">
          {tab("/admin", active === "gyms", t("errorReports.gymsNav"))}
          {tab(
            "/admin/errors",
            active === "errors",
            <>
              {t("errorReports.nav")}
              {open > 0 ? <span className="rounded-full bg-destructive px-1.5 text-[11px] leading-4 font-semibold text-white tabular">{open}</span> : null}
            </>,
          )}
        </nav>
        <Link href="/dashboard" className="ml-auto text-sm text-muted-foreground hover:text-foreground">
          {t("admin.backToApp")}
        </Link>
      </div>
    </header>
  );
}
