import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  ArrowRightIcon,
  BanknoteIcon,
  BellRingIcon,
  CheckIcon,
  LineChartIcon,
  QrCodeIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { LocaleSwitcher } from "@/components/app/locale-switcher";
import { buttonVariants } from "@/components/ui/button";
import { getSession } from "@/lib/session";
import { GYM_THEME_IDS, GYM_THEMES } from "@/lib/themes";

export default async function LandingPage() {
  const t = await getTranslations();
  const session = await getSession();

  const pillars = [
    { icon: WalletIcon, k: "cash" },
    { icon: QrCodeIcon, k: "checkin" },
    { icon: BanknoteIcon, k: "debts" },
    { icon: BellRingIcon, k: "retention" },
    { icon: UsersIcon, k: "staff" },
    { icon: LineChartIcon, k: "reports" },
  ] as const;

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-6">
          <Logo />
          <nav className="ml-auto flex items-center gap-2">
            <LocaleSwitcher />
            {session ? (
              <Link href="/dashboard" className={buttonVariants({ className: "h-9" })}>
                {t("landing.openApp")}
              </Link>
            ) : (
              <>
                <Link href="/sign-in" className={buttonVariants({ variant: "ghost", className: "hidden h-9 sm:inline-flex" })}>
                  {t("auth.signIn")}
                </Link>
                <Link href="/sign-up" className={buttonVariants({ className: "h-9" })}>
                  {t("landing.cta")}
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden bg-sidebar text-sidebar-foreground">
          <div aria-hidden className="zellige absolute inset-0 opacity-[0.06]" />
          <div className="relative mx-auto grid max-w-6xl gap-12 px-6 py-20 lg:grid-cols-[1.1fr_1fr] lg:py-28">
            <div className="space-y-7">
              <span className="inline-flex items-center gap-2 rounded-full border border-sidebar-border bg-sidebar-accent/60 px-3 py-1 text-xs font-medium">
                <span className="size-1.5 rounded-full bg-sidebar-primary" />
                {t("landing.badge")}
              </span>
              <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-white sm:text-5xl">{t("landing.title")}</h1>
              <p className="max-w-xl text-lg text-sidebar-foreground/80">{t("landing.subtitle")}</p>
              <div className="flex flex-wrap gap-3">
                <Link
                  href={session ? "/dashboard" : "/sign-up"}
                  className={buttonVariants({ className: "h-11 bg-sidebar-primary px-5 text-base text-sidebar-primary-foreground hover:bg-sidebar-primary/90" })}
                >
                  {session ? t("landing.openApp") : t("landing.ctaLong")}
                  <ArrowRightIcon />
                </Link>
              </div>
              <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-sidebar-foreground/70">
                {["trust1", "trust2", "trust3"].map((k) => (
                  <li key={k} className="flex items-center gap-1.5">
                    <CheckIcon className="size-4 text-sidebar-primary" />
                    {t(`landing.${k}`)}
                  </li>
                ))}
              </ul>
            </div>

            {/* Product preview */}
            <div className="relative hidden lg:block" aria-hidden>
              <div className="absolute -inset-6 rounded-[2rem] bg-sidebar-primary/10 blur-2xl" />
              <div className="relative space-y-3 rounded-2xl border border-white/10 bg-white p-5 text-foreground shadow-2xl">
                <div className="grid grid-cols-3 gap-3">
                  {[
                    ["landing.mock.today", "4 350 DH"],
                    ["landing.mock.active", "312"],
                    ["landing.mock.inside", "27"],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-xl border p-3">
                      <p className="text-[11px] text-muted-foreground">{t(k)}</p>
                      <p className="text-lg font-semibold tabular">{v}</p>
                    </div>
                  ))}
                </div>
                <div className="flex h-28 items-end gap-1 rounded-xl border p-3">
                  {[30, 45, 38, 60, 52, 70, 48, 66, 80, 58, 74, 90, 62, 85].map((h, i) => (
                    <div key={i} className="flex-1 rounded-t-[3px] bg-[#059669]/80" style={{ height: `${h}%` }} />
                  ))}
                </div>
                <div className="flex items-center gap-3 rounded-xl border-2 border-emerald-500 bg-emerald-50 p-3">
                  <span className="grid size-10 place-items-center rounded-full bg-emerald-600 text-white">
                    <CheckIcon />
                  </span>
                  <div className="flex-1">
                    <p className="text-sm font-semibold">Youssef El Amrani</p>
                    <p className="text-xs text-muted-foreground">{t("landing.mock.access")}</p>
                  </div>
                  <span className="text-xs font-medium text-emerald-700">{t("landing.mock.days")}</span>
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
                  <ShieldCheckIcon className="size-5 text-amber-700" />
                  <p className="flex-1 text-amber-900">{t("landing.mock.alert")}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-20">
          <div className="max-w-2xl space-y-3">
            <h2 className="text-3xl font-semibold tracking-tight">{t("landing.pillarsTitle")}</h2>
            <p className="text-muted-foreground">{t("landing.pillarsSubtitle")}</p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pillars.map((p) => (
              <div key={p.k} className="rounded-2xl border bg-card p-6 transition-shadow hover:shadow-md">
                <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                  <p.icon className="size-5" />
                </span>
                <h3 className="mt-4 font-semibold">{t(`landing.pillars.${p.k}.title`)}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{t(`landing.pillars.${p.k}.text`)}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-20">
          <div className="grid items-center gap-10 rounded-3xl border bg-card p-8 lg:grid-cols-[1fr_1.4fr] lg:p-10">
            <div className="space-y-3">
              <h2 className="text-2xl font-semibold tracking-tight">{t("landing.colorsTitle")}</h2>
              <p className="text-muted-foreground">{t("landing.colorsText")}</p>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {GYM_THEME_IDS.map((id) => {
                const th = GYM_THEMES[id];
                return (
                  <li key={id} className="space-y-1.5">
                    <div aria-hidden className="flex h-20 overflow-hidden rounded-xl border shadow-sm">
                      <div className="flex w-1/3 flex-col gap-1.5 p-2" style={{ background: th.sidebar }}>
                        <span className="h-2 w-full rounded-full" style={{ background: th.sidebarPrimary }} />
                        <span className="h-1 w-3/4 rounded-full opacity-40" style={{ background: th.sidebarForeground }} />
                        <span className="h-1 w-2/3 rounded-full opacity-40" style={{ background: th.sidebarForeground }} />
                      </div>
                      <div className="flex flex-1 flex-col justify-between bg-white p-2">
                        <span className="h-3 w-12 rounded" style={{ background: th.primary }} />
                        <span className="flex h-7 items-end gap-1">
                          {[40, 65, 50, 85, 70].map((h, i) => (
                            <span key={i} className="w-2 rounded-t-sm" style={{ height: `${h}%`, background: th.chart }} />
                          ))}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs font-medium text-muted-foreground">{t(`themes.${id}`)}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section className="border-y bg-muted/40">
          <div className="mx-auto grid max-w-6xl gap-10 px-6 py-20 lg:grid-cols-3">
            {["s1", "s2", "s3"].map((s, i) => (
              <div key={s} className="space-y-2">
                <span className="text-sm font-semibold text-primary tabular">0{i + 1}</span>
                <h3 className="text-lg font-semibold">{t(`landing.steps.${s}.title`)}</h3>
                <p className="text-sm text-muted-foreground">{t(`landing.steps.${s}.text`)}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-20">
          <div className="grid items-center gap-10 rounded-3xl bg-sidebar p-10 text-sidebar-foreground lg:grid-cols-[1.4fr_1fr]">
            <div className="space-y-3">
              <h2 className="text-3xl font-semibold tracking-tight text-white">{t("landing.finalTitle")}</h2>
              <p className="text-sidebar-foreground/75">{t("landing.finalText")}</p>
              <p className="flex items-center gap-2 text-sm text-sidebar-foreground/60">
                <SmartphoneIcon className="size-4" />
                {t("landing.devices")}
              </p>
            </div>
            <div className="lg:text-right">
              <Link
                href={session ? "/dashboard" : "/sign-up"}
                className={buttonVariants({ className: "h-11 bg-sidebar-primary px-6 text-base text-sidebar-primary-foreground hover:bg-sidebar-primary/90" })}
              >
                {session ? t("landing.openApp") : t("landing.ctaLong")}
                <ArrowRightIcon />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-8 text-sm text-muted-foreground sm:flex-row">
          <Logo className="scale-90" />
          <p>{t("landing.footer", { year: new Date().getFullYear() })}</p>
        </div>
      </footer>
    </div>
  );
}
