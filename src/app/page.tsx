import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  ArrowRightIcon,
  BanknoteIcon,
  BellRingIcon,
  CheckCheckIcon,
  CheckIcon,
  EyeOffIcon,
  LayoutDashboardIcon,
  LineChartIcon,
  PaletteIcon,
  PlusIcon,
  QrCodeIcon,
  ScanLineIcon,
  ShieldAlertIcon,
  SmartphoneIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { LocaleSwitcher } from "@/components/app/locale-switcher";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { getSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { formatDh } from "@/lib/money";
import { platformPriceMad } from "@/lib/pricing";
import classPhoto from "@/assets/photos/class.jpg";
import coachPhoto from "@/assets/photos/coach.jpg";
import dumbbellsPhoto from "@/assets/photos/dumbbells.jpg";
import friendsPhoto from "@/assets/photos/friends.jpg";
import ownerPhoto from "@/assets/photos/owner.jpg";
import paymentPhoto from "@/assets/photos/payment.jpg";
import receptionPhoto from "@/assets/photos/reception.jpg";

type T = Awaited<ReturnType<typeof getTranslations>>;

const BARS = [34, 48, 41, 62, 55, 73, 50, 68, 82, 60, 77, 92, 70, 88];

/** Deterministic 21×21 QR-like pattern for decoration (not a real code). */
function QrArt({ className }: { className?: string }) {
  const n = 21;
  const cells: [number, number][] = [];
  const finder = (x: number, y: number) =>
    (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (finder(x, y)) continue;
      if (((x * 7 + y * 13 + x * y) % 5) < 2) cells.push([x, y]);
    }
  const eye = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width="7" height="7" rx="1.6" className="fill-current" />
      <rect x={x + 1} y={y + 1} width="5" height="5" rx="1.1" className="fill-muted" />
      <rect x={x + 2} y={y + 2} width="3" height="3" rx="0.7" className="fill-current" />
    </g>
  );
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className={className} aria-hidden>
      {cells.map(([x, y]) => (
        <rect key={`${x}.${y}`} x={x + 0.08} y={y + 0.08} width="0.84" height="0.84" rx="0.2" className="fill-current" />
      ))}
      {eye(0, 0)}
      {eye(n - 7, 0)}
      {eye(0, n - 7)}
    </svg>
  );
}

function Kicker({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <p
      className={cn(
        "inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em]",
        dark ? "text-red-400" : "text-primary",
      )}
    >
      <span className="h-px w-6 bg-current" />
      {children}
    </p>
  );
}

function HeroMock({ t }: { t: T }) {
  return (
    <div className="relative" aria-hidden>
      <div className="glow-red absolute -inset-x-10 -top-10 bottom-0 opacity-70" />
      {/* Browser frame */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-neutral-900 shadow-[0_40px_120px_-20px_rgb(0_0_0/0.8)] ring-1 ring-white/5">
        <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="mx-auto rounded-md bg-white/5 px-10 py-0.5 text-[10px] text-white/40">mbnfit.app/dashboard</span>
        </div>
        <div className="grid grid-cols-[136px_1fr] bg-neutral-50 text-neutral-900 max-sm:grid-cols-1">
          <div className="space-y-1 bg-neutral-950 p-3 text-[10px] text-white/60 max-sm:hidden">
            <div className="mb-3 flex items-center gap-1.5 font-semibold text-white">
              <span className="size-3.5 rounded bg-red-600" /> Atlas Gym
            </div>
            {[
              [LayoutDashboardIcon, "nav1", true],
              [ScanLineIcon, "nav2", false],
              [UsersIcon, "nav3", false],
              [WalletIcon, "nav4", false],
            ].map(([Icon, k, active]) => {
              const I = Icon as typeof UsersIcon;
              return (
                <div
                  key={k as string}
                  className={cn("flex items-center gap-1.5 truncate rounded-md px-2 py-1.5 whitespace-nowrap", active && "bg-red-600 text-white")}
                >
                  <I className="size-3 shrink-0" />
                  {t(`landing.mock.${k as string}`)}
                </div>
              );
            })}
          </div>
          <div className="space-y-2.5 p-3.5">
            <div className="grid grid-cols-3 gap-2">
              {[
                ["today", formatDh(435000), true],
                ["active", "312", false],
                ["inside", "27", false],
              ].map(([k, v, hot]) => (
                <div key={k as string} className={cn("rounded-lg border bg-white p-2.5", hot && "border-red-200")}>
                  <p className="truncate text-[9px] font-medium text-neutral-500">{t(`landing.mock.${k as string}`)}</p>
                  <p className={cn("font-display text-2xl font-bold leading-tight whitespace-nowrap tabular", hot && "text-red-600")}>{v as string}</p>
                </div>
              ))}
            </div>
            <div className="rounded-lg border bg-white p-3">
              <p className="text-[10px] font-semibold">{t("landing.mock.revenue")}</p>
              <div className="mt-2 flex h-24 items-end gap-1">
                {BARS.map((h, i) => (
                  <div
                    key={i}
                    className={cn("flex-1 rounded-t-[3px]", i === BARS.length - 3 ? "bg-red-600" : "bg-neutral-900/85")}
                    style={{ height: `${h}%` }}
                  />
                ))}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {["Salma B.", "Youssef E.", "Karim T."].map((n, i) => (
                <div key={n} className="flex items-center gap-2 rounded-lg border bg-white p-2">
                  <span className={cn("grid size-6 place-items-center rounded-full text-[9px] font-bold text-white", ["bg-neutral-800", "bg-red-600", "bg-neutral-500"][i])}>
                    {n[0]}
                  </span>
                  <span className="truncate text-[10px] font-medium">{n}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Floating access card */}
      <div className="animate-float absolute -bottom-8 -start-4 w-64 rounded-2xl border border-white/10 bg-white p-3.5 text-neutral-900 shadow-2xl sm:-start-10">
        <div className="flex items-center gap-3">
          <span className="relative grid size-11 place-items-center rounded-full bg-gradient-to-br from-neutral-700 to-neutral-900 font-display text-lg font-bold text-white">
            YE
            <span className="absolute -end-0.5 -bottom-0.5 grid size-5 place-items-center rounded-full bg-emerald-500 ring-2 ring-white">
              <CheckIcon className="size-3 text-white" strokeWidth={3} />
            </span>
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">Youssef El Amrani</p>
            <p className="text-xs font-medium text-emerald-600">{t("landing.mock.access")}</p>
            <p className="text-[11px] text-neutral-500">{t("landing.mock.plan")}</p>
          </div>
        </div>
      </div>

      {/* Floating alert */}
      <div
        className="animate-float absolute -top-6 -end-3 hidden w-60 rounded-xl border border-red-500/30 bg-neutral-950/95 p-3 text-white shadow-2xl backdrop-blur sm:block"
        style={{ animationDelay: "-3s" }}
      >
        <div className="flex items-start gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-red-600">
            <ShieldAlertIcon className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center justify-between gap-2 text-xs font-semibold">
              {t("landing.mock.alertTitle")}
              <span className="text-[10px] font-normal text-white/40">{t("landing.mock.now")}</span>
            </p>
            <p className="text-xs text-white/70">{t("landing.mock.alert")}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default async function LandingPage() {
  const t = await getTranslations();
  const session = await getSession();
  const primaryHref = session ? "/dashboard" : "/sign-up";
  const price = platformPriceMad();
  const primaryLabel = session ? t("landing.openApp") : t("landing.ctaLong");

  const redBtn = "h-12 rounded-xl bg-red-600 px-6 text-base font-semibold text-white shadow-[0_10px_30px_-10px_rgb(220_38_38/0.8)] hover:bg-red-500 max-sm:px-3 max-sm:text-sm";

  return (
    <div className="flex min-h-svh flex-col bg-background">
      {/* ───────────── Header ───────────── */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-neutral-950/80 text-white backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-6">
          <Link href="/">
            <Logo light />
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-white/65 lg:flex">
            <a href="#features" className="transition-colors hover:text-white">{t("landing.nav.features")}</a>
            <a href="#how" className="transition-colors hover:text-white">{t("landing.nav.how")}</a>
            <a href="#pricing" className="transition-colors hover:text-white">{t("landing.nav.pricing")}</a>
            <a href="#faq" className="transition-colors hover:text-white">{t("landing.nav.faq")}</a>
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <div className="hidden items-center gap-2 sm:flex">
              <ThemeToggle dark />
              <LocaleSwitcher dark />
            </div>
            {session ? (
              <Link href="/dashboard" className={buttonVariants({ className: "h-9 rounded-lg bg-red-600 text-white hover:bg-red-500" })}>
                {t("landing.openApp")}
              </Link>
            ) : (
              <>
                <Link
                  href="/sign-in"
                  className={buttonVariants({ variant: "ghost", className: "hidden h-9 text-white hover:bg-white/10 hover:text-white sm:inline-flex" })}
                >
                  {t("auth.signIn")}
                </Link>
                <Link href="/sign-up" className={buttonVariants({ className: "h-9 rounded-lg bg-red-600 text-white hover:bg-red-500" })}>
                  {t("landing.cta")}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* ───────────── Hero ───────────── */}
        <section className="relative -mt-16 overflow-hidden bg-neutral-950 pt-16 text-white">
          {/* Phones: a band behind the app preview, so the wide photo is not blown up. Desktop: the full background. */}
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-[32rem] lg:top-0 lg:h-auto">
            <Image src={dumbbellsPhoto} alt="" fill quality={90} preload sizes="(min-width: 1024px) max(100vw, 1770px), 910px" className="object-cover object-[92%_50%] opacity-90 lg:object-right rtl:-scale-x-100" />
            <div className="absolute inset-0 bg-gradient-to-b from-neutral-950 to-transparent to-60% lg:bg-gradient-to-r rtl:lg:bg-gradient-to-l lg:via-neutral-950/50 lg:to-neutral-950/10 lg:to-100%" />
          </div>
          <div aria-hidden className="bg-grid absolute inset-0" />
          <div aria-hidden className="absolute -top-40 left-1/2 h-[500px] w-[900px] -translate-x-1/2">
            <div className="glow-red glow-drift size-full" />
          </div>
          <div aria-hidden className="horizon pointer-events-none absolute inset-x-[-20%] bottom-0 h-[55%]" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-16 px-6 pt-16 pb-28 lg:grid-cols-[1.05fr_1fr] lg:pt-24 lg:pb-36">
            <div className="space-y-8">
              <span className="rise inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white/80">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-500 opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-red-500" />
                </span>
                {t("landing.badge")} 🇲🇦
              </span>
              <h1 className="font-display text-[3.4rem] leading-[0.92] font-extrabold tracking-tight uppercase sm:text-7xl lg:text-[5.4rem]">
                <span className="rise block [--d:0.12s]">{t("landing.titleA")}</span>
                <span className="rise block bg-gradient-to-r from-red-500 to-red-600 bg-clip-text text-transparent [--d:0.3s] rtl:pb-3">{t("landing.titleB")}</span>
              </h1>
              <p className="rise max-w-xl text-lg leading-relaxed text-white/65 [--d:0.45s]">{t("landing.subtitle")}</p>
              <div className="rise flex flex-wrap items-center gap-3 [--d:0.6s]">
                <Link href={primaryHref} className={buttonVariants({ className: redBtn })}>
                  {primaryLabel}
                  <ArrowRightIcon />
                </Link>
                <a
                  href="#how"
                  className={buttonVariants({
                    variant: "ghost",
                    className: "h-12 rounded-xl border border-white/15 px-5 text-base text-white hover:bg-white/10 hover:text-white",
                  })}
                >
                  {t("landing.ctaSecondary")}
                </a>
              </div>
              <ul className="rise flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/55 [--d:0.75s]">
                {["trust1", "trust2", "trust3"].map((k) => (
                  <li key={k} className="flex items-center gap-1.5">
                    <CheckIcon className="size-4 text-red-500" />
                    {t(`landing.${k}`)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative lg:ps-6">
              <svg aria-hidden viewBox="0 0 440 440" className="light-ring pointer-events-none absolute top-1/2 left-1/2 -z-0 size-[130%] -translate-x-1/2 -translate-y-1/2 overflow-visible opacity-80">
                <defs>
                  <linearGradient id="ring-g" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#ff7a5c" stopOpacity="0" />
                    <stop offset="0.6" stopColor="#ef4444" />
                    <stop offset="1" stopColor="#ffd2c4" />
                  </linearGradient>
                  <filter id="ring-glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="4" result="b" />
                    <feMerge>
                      <feMergeNode in="b" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <circle cx="220" cy="220" r="206" fill="none" stroke="url(#ring-g)" strokeWidth="2.5" strokeLinecap="round" filter="url(#ring-glow)" />
              </svg>
              <div className="tilt-in relative [--d:0.35s]">
                <HeroMock t={t} />
              </div>
            </div>
          </div>
          {/* Slanted bottom edge */}
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-16 bg-background [clip-path:polygon(0_100%,100%_0,100%_100%)]" />
        </section>

        {/* ───────────── Stats band ───────────── */}
        <section className="relative mx-auto -mt-2 max-w-6xl px-6">
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border lg:grid-cols-4">
            {["s1", "s2", "s3", "s4"].map((s) => (
              <div key={s} className="bg-card p-6">
                <dt className="sr-only">{t(`landing.stats.${s}`)}</dt>
                <dd className="font-display text-5xl font-extrabold tracking-tight text-foreground tabular">
                  {t(`landing.stats.${s}v`)}
                </dd>
                <dd className="mt-1 text-sm text-muted-foreground">{t(`landing.stats.${s}`)}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* ───────────── Features bento ───────────── */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-24">
          <div className="reveal max-w-2xl space-y-4">
            <Kicker>{t("landing.featuresKicker")}</Kicker>
            <h2 className="font-display text-4xl font-extrabold tracking-tight uppercase sm:text-5xl">{t("landing.pillarsTitle")}</h2>
            <p className="text-lg text-muted-foreground">{t("landing.pillarsSubtitle")}</p>
          </div>

          <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-6">
            {/* Blind cash — large dark */}
            <article className="reveal relative overflow-hidden rounded-3xl bg-neutral-950 p-7 text-white ring-1 ring-white/10 md:col-span-2 lg:col-span-4">
              <div aria-hidden className="relative -mx-7 -mt-7 mb-6 aspect-[16/10] md:aspect-[16/9]">
                <Image src={paymentPhoto} alt="" fill quality={90} placeholder="blur" sizes="(min-width: 1024px) 740px, 100vw" className="object-cover object-[50%_70%]" />
                <div className="absolute inset-0 bg-gradient-to-t from-neutral-950 to-transparent to-25%" />
              </div>
              <div aria-hidden className="stripes absolute inset-0" />
              <div className="relative grid gap-8 sm:grid-cols-2">
                <div className="space-y-3">
                  <FeatureIcon icon={WalletIcon} dark />
                  <h3 className="font-display text-3xl font-bold uppercase">{t("landing.pillars.cash.title")}</h3>
                  <p className="text-white/65">{t("landing.pillars.cash.text")}</p>
                </div>
                <div aria-hidden className="space-y-2 self-end rounded-2xl border border-white/10 bg-black/45 p-4 text-sm backdrop-blur">
                  <Row label={t("landing.vis.expected")}>
                    <span className="inline-flex items-center gap-1.5 text-white/45">
                      <EyeOffIcon className="size-3.5" />
                      {t("landing.vis.hidden")}
                    </span>
                  </Row>
                  <Row label={t("landing.vis.counted")}>
                    <span className="font-display text-xl font-bold tabular">{formatDh(385000)}</span>
                  </Row>
                  <div className="h-px bg-white/10" />
                  <Row label={t("landing.vis.gap")}>
                    <span className="rounded-md bg-red-600 px-2 py-0.5 font-display text-lg font-bold tabular">{formatDh(-15000)}</span>
                  </Row>
                </div>
              </div>
            </article>

            {/* QR */}
            <article className="reveal flex flex-col overflow-hidden rounded-3xl border bg-card p-7 lg:col-span-2">
              {/* Fills the height left by the taller card beside it. */}
              <CardPhoto src={receptionPhoto} grow />
              <FeatureIcon icon={QrCodeIcon} />
              <h3 className="mt-3 font-display text-2xl font-bold uppercase">{t("landing.pillars.checkin.title")}</h3>
              <p className="mt-2 text-muted-foreground">{t("landing.pillars.checkin.text")}</p>
              <div aria-hidden className="mt-6 flex items-center gap-4 rounded-2xl bg-muted p-4">
                <QrArt className="size-20 text-foreground" />
                <div className="space-y-1">
                  <span className="grid size-10 place-items-center rounded-full bg-foreground font-display font-bold text-background">SB</span>
                  <p className="text-sm font-semibold">Salma Bennani</p>
                  <p className="flex items-center gap-1 text-xs font-medium text-emerald-600">
                    <CheckIcon className="size-3.5" strokeWidth={3} />
                    {t("landing.mock.access")}
                  </p>
                </div>
              </div>
            </article>

            {/* Debts / WhatsApp */}
            <article className="reveal flex flex-col overflow-hidden rounded-3xl border bg-card p-7 lg:col-span-2">
              <CardPhoto src={ownerPhoto} />
              <FeatureIcon icon={BanknoteIcon} />
              <h3 className="mt-3 font-display text-2xl font-bold uppercase">{t("landing.pillars.debts.title")}</h3>
              <p className="mt-2 text-muted-foreground">{t("landing.pillars.debts.text")}</p>
              <div aria-hidden className="mt-6 rounded-2xl bg-[#efeae2] p-3">
                <div className="ms-auto max-w-[88%] rounded-xl rounded-se-sm bg-[#d9fdd3] px-3 py-2 text-[13px] leading-snug text-neutral-800 shadow-sm">
                  {t("landing.vis.waMsg")}
                  <span className="mt-1 flex items-center justify-end gap-1 text-[10px] text-neutral-500">
                    22:04 <CheckCheckIcon className="size-3.5 text-sky-500" />
                  </span>
                </div>
              </div>
            </article>

            {/* Retention */}
            <article className="reveal flex flex-col overflow-hidden rounded-3xl border bg-card p-7 lg:col-span-2">
              <CardPhoto src={classPhoto} />
              <FeatureIcon icon={BellRingIcon} />
              <h3 className="mt-3 font-display text-2xl font-bold uppercase">{t("landing.pillars.retention.title")}</h3>
              <p className="mt-2 text-muted-foreground">{t("landing.pillars.retention.text")}</p>
              <ul aria-hidden className="mt-6 divide-y rounded-2xl border text-sm">
                {[
                  ["Amine K.", 1],
                  ["Nora L.", 3],
                  ["Hamza R.", 5],
                ].map(([n, d]) => (
                  <li key={n as string} className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <span className="font-medium">{n as string}</span>
                    <span className="flex items-center gap-2">
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                        {t("landing.vis.expiresIn", { n: d as number })}
                      </span>
                      <span className="text-xs font-semibold text-primary">{t("landing.vis.remind")}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </article>

            {/* Staff */}
            <article className="reveal flex flex-col overflow-hidden rounded-3xl border bg-card p-7 lg:col-span-2">
              <CardPhoto src={coachPhoto} />
              <FeatureIcon icon={UsersIcon} />
              <h3 className="mt-3 font-display text-2xl font-bold uppercase">{t("landing.pillars.staff.title")}</h3>
              <p className="mt-2 text-muted-foreground">{t("landing.pillars.staff.text")}</p>
              <div aria-hidden className="mt-6 flex flex-wrap gap-2">
                {[
                  ["owner", "bg-foreground text-background"],
                  ["manager", "bg-red-600 text-white"],
                  ["reception", "bg-muted text-foreground"],
                  ["coach", "border border-border text-muted-foreground"],
                ].map(([k, c]) => (
                  <span key={k} className={cn("rounded-full px-3 py-1.5 text-sm font-medium", c)}>
                    {t(`landing.vis.${k}`)}
                  </span>
                ))}
              </div>
            </article>

            {/* Audit log — wide dark red */}
            <article className="reveal relative overflow-hidden rounded-3xl bg-gradient-to-br from-red-600 to-[#991b1b] p-7 text-white md:col-span-2 lg:col-span-6">
              <div aria-hidden className="stripes absolute inset-0 opacity-60" />
              <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_1.2fr]">
                <div className="space-y-3">
                  <FeatureIcon icon={LineChartIcon} onRed />
                  <h3 className="font-display text-3xl font-bold uppercase">{t("landing.pillars.reports.title")}</h3>
                  <p className="max-w-md text-white/80">{t("landing.pillars.reports.text")}</p>
                </div>
                <ol aria-hidden className="space-y-2">
                  {[
                    ["log1", "21:12", "Nadia"],
                    ["log2", "20:47", "Omar"],
                    ["log3", "22:01", "Nadia"],
                  ].map(([k, time, who]) => (
                    <li key={k} className="flex items-center gap-3 rounded-xl bg-black/25 px-4 py-3 backdrop-blur">
                      <ShieldAlertIcon className="size-4 shrink-0 text-white/80" />
                      <span className="flex-1 text-sm font-medium">{t(`landing.vis.${k}`)}</span>
                      <span className="hidden text-xs text-white/60 sm:inline">{who}</span>
                      <span className="font-mono text-xs text-white/60">{time}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </article>
          </div>

          {/* Gym colours strip */}
          <div className="reveal mt-4 flex flex-col items-start gap-4 rounded-3xl border bg-muted/50 p-7 sm:flex-row sm:items-center">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-foreground text-background">
              <PaletteIcon className="size-5" />
            </span>
            <div>
              <h3 className="font-display text-2xl font-bold uppercase">{t("landing.colorsTitle")}</h3>
              <p className="text-muted-foreground">{t("landing.colorsText")}</p>
            </div>
          </div>
        </section>

        {/* ───────────── How it works ───────────── */}
        <section id="how" className="scroll-mt-16 bg-neutral-950 text-white">
          <div className="relative mx-auto max-w-6xl px-6 py-24">
            <div aria-hidden className="bg-grid absolute inset-0" />
            <div className="relative space-y-4">
              <Kicker dark>{t("landing.howKicker")}</Kicker>
              <h2 className="max-w-2xl font-display text-4xl font-extrabold tracking-tight uppercase sm:text-5xl">{t("landing.howTitle")}</h2>
            </div>
            <ol className="relative mt-14 grid gap-6 lg:grid-cols-3">
              {["s1", "s2", "s3"].map((s, i) => (
                <li key={s} className="reveal group relative rounded-3xl border border-white/10 bg-white/[0.03] p-7 transition-colors hover:border-red-500/50">
                  <span className="font-display text-7xl font-extrabold text-transparent [-webkit-text-stroke:1.5px_rgb(239_68_68)]">
                    0{i + 1}
                  </span>
                  <h3 className="mt-4 font-display text-2xl font-bold uppercase">{t(`landing.steps.${s}.title`)}</h3>
                  <p className="mt-2 text-white/60">{t(`landing.steps.${s}.text`)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ───────────── Pricing ───────────── */}
        <section id="pricing" className="mx-auto max-w-6xl scroll-mt-16 px-6 py-24">
          <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.1fr]">
            <div className="space-y-4">
              <Kicker>{t("landing.pricingKicker")}</Kicker>
              <h2 className="font-display text-4xl font-extrabold tracking-tight uppercase sm:text-5xl">{t("landing.pricingTitle")}</h2>
              <p className="text-lg text-muted-foreground">{t("landing.pricingSubtitle")}</p>
            </div>
            <div className="reveal relative overflow-hidden rounded-3xl bg-neutral-950 p-6 text-white shadow-2xl sm:p-8 ring-1 ring-white/10">
              <div aria-hidden className="glow-red absolute -top-24 -end-24 size-72 opacity-60" />
              <div className="relative">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-display text-2xl font-bold uppercase">{t("landing.planName")}</p>
                  <span className="rounded-full bg-red-600 px-3 py-1 text-xs font-semibold">{t("landing.planTrial")}</span>
                </div>
                {price ? (
                  <p className="mt-5 flex items-baseline gap-2">
                    <span className="font-display text-6xl leading-none font-extrabold tabular">{formatDh(price * 100)}</span>
                    <span className="text-sm text-white/50">{t("billing.perMonth")}</span>
                  </p>
                ) : (
                  <div className="mt-5 space-y-1">
                    <p className="font-display text-4xl leading-none font-extrabold uppercase">{t("landing.onRequest")}</p>
                    <p className="text-sm text-white/60">{t("landing.onRequestText")}</p>
                  </div>
                )}
                <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                  {["f1", "f2", "f3", "f7", "f8", "f4", "f5", "f6"].map((f) => (
                    <li key={f} className="flex items-start gap-2.5 text-sm text-white/80">
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-red-600/20 text-red-400">
                        <CheckIcon className="size-3" strokeWidth={3} />
                      </span>
                      {t(`billing.features.${f}`)}
                    </li>
                  ))}
                </ul>
                <p className="mt-6 border-t border-white/10 pt-5 text-sm text-white/50">{t("landing.planNote")}</p>
                <Link href={primaryHref} className={buttonVariants({ className: cn(redBtn, "mt-6 w-full") })}>
                  {primaryLabel}
                  <ArrowRightIcon />
                </Link>
                <p className="mt-4 text-center text-sm text-white/60">
                  {price ? `${t("landing.manyGyms")} ` : null}
                  <Link href="/quote" className="font-semibold text-white underline underline-offset-4 hover:text-red-400">
                    {t("landing.askQuote")}
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ───────────── FAQ ───────────── */}
        <section id="faq" className="scroll-mt-16 border-t bg-muted/40">
          <div className="mx-auto grid max-w-6xl gap-12 px-6 py-24 lg:grid-cols-[1fr_1.6fr]">
            <div className="space-y-4">
              <Kicker>{t("landing.faqKicker")}</Kicker>
              <h2 className="font-display text-4xl font-extrabold tracking-tight uppercase sm:text-5xl">{t("landing.faqTitle")}</h2>
            </div>
            <div className="reveal divide-y rounded-3xl border bg-card">
              {["1", "7", "8", "2", "3", "4", "5", "6"].map((n) => (
                <details key={n} className="group px-6 py-5 [&[open]_.faq-icon]:rotate-45" name="faq">
                  <summary className="flex cursor-pointer items-center justify-between gap-4 font-semibold">
                    {t(`landing.faq.q${n}`)}
                    <span className="faq-icon grid size-7 shrink-0 place-items-center rounded-full bg-muted transition-transform">
                      <PlusIcon className="size-4" />
                    </span>
                  </summary>
                  <p className="mt-3 pe-10 text-muted-foreground">{t(`landing.faq.a${n}`)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ───────────── Final CTA ───────────── */}
        <section className="px-6 py-20">
          <div className="reveal relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-red-600 text-white">
            <div aria-hidden className="stripes absolute inset-0" />
            <div className="relative h-56 sm:h-72 lg:absolute lg:inset-y-0 lg:end-0 lg:h-auto lg:w-3/5">
              <Image src={friendsPhoto} alt="" fill quality={90} placeholder="blur" sizes="(min-width: 1024px) 800px, 100vw" className="object-cover object-[100%_20%]" />
              <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-red-600 to-transparent to-50% lg:bg-gradient-to-r rtl:lg:bg-gradient-to-l lg:to-45%" />
            </div>
            <div className="relative space-y-8 px-6 pt-6 pb-10 sm:px-14 sm:pb-14 lg:max-w-[52%] lg:py-20">
              <div className="space-y-3">
                <h2 className="font-display text-4xl font-extrabold tracking-tight uppercase sm:text-6xl">{t("landing.finalTitle")}</h2>
                <p className="text-lg text-white/85">{t("landing.finalText")}</p>
                <p className="flex items-center gap-2 text-sm text-white/70">
                  <SmartphoneIcon className="size-4 shrink-0" />
                  {t("landing.devices")}
                </p>
              </div>
              <Link
                href={primaryHref}
                className={buttonVariants({ className: "h-14 rounded-xl bg-neutral-950 px-7 text-base font-semibold text-white hover:bg-neutral-800 max-sm:w-full max-sm:px-3 max-sm:text-sm" })}
              >
                {primaryLabel}
                <ArrowRightIcon />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-neutral-950 text-white/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-12 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <Logo light />
            <p className="max-w-xs text-sm">{t("landing.footerTag")}</p>
          </div>
          <div className="flex flex-col gap-2 text-sm sm:items-end">
            <nav className="flex gap-5">
              <a href="#features" className="hover:text-white">{t("landing.nav.features")}</a>
              <a href="#pricing" className="hover:text-white">{t("landing.nav.pricing")}</a>
              <a href="#faq" className="hover:text-white">{t("landing.nav.faq")}</a>
            </nav>
            <div className="flex items-center gap-2">
              <ThemeToggle dark />
              <LocaleSwitcher dark />
            </div>
            <p className="text-white/40">{t("landing.footer", { year: new Date().getFullYear() })}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

/** Decorative photo across the top of a feature card (the card text says it all, so no alt). */
function CardPhoto({ src, grow }: { src: StaticImageData; grow?: boolean }) {
  return (
    <div className={cn("relative -mx-7 -mt-7 mb-6 aspect-[16/10] overflow-hidden", grow && "lg:aspect-auto lg:min-h-56 lg:flex-1")}>
      <Image
        src={src}
        alt=""
        fill
        quality={90}
        placeholder="blur"
        sizes="(min-width: 1024px) 480px, (min-width: 768px) 50vw, 100vw"
        className={cn("object-cover object-top", grow && "object-[60%_0%]")}
      />
    </div>
  );
}

function FeatureIcon({ icon: Icon, dark, onRed }: { icon: typeof UsersIcon; dark?: boolean; onRed?: boolean }) {
  return (
    <span
      className={cn(
        "grid size-11 place-items-center rounded-xl",
        onRed ? "bg-white/15 text-white" : dark ? "bg-red-600 text-white" : "bg-red-50 text-red-600",
      )}
    >
      <Icon className="size-5" />
    </span>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="text-white/55">{label}</span>
      {children}
    </div>
  );
}
