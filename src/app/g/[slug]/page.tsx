import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowRightIcon, AtSignIcon, ClockIcon, EyeIcon, MailIcon, MapPinIcon, MessageCircleIcon, PhoneIcon, RepeatIcon } from "lucide-react";
import { ActivityIcon } from "@/components/activities/activity-icon";
import { GymThemeStyle } from "@/components/app/gym-theme-style";
import { LocaleSwitcher } from "@/components/app/locale-switcher";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { LogoMark } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import { groupPlansByActivity } from "@/lib/activities";
import { appUrl } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
import { getMyGyms } from "@/lib/context";
import { formatDh } from "@/lib/money";
import { getSession } from "@/lib/session";
import { hoursLines, mapsUrl, SLUG_RE } from "@/lib/site";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";
import { getPublicSite, type PublicSite } from "@/server/queries/site";

type Props = PageProps<"/g/[slug]">;

/** Published site, or — with ?preview=1 — the draft, for the gym's own staff only. */
async function load(slug: string, preview: boolean): Promise<{ site: PublicSite; draft: boolean } | null> {
  if (slug.length > 60 || !SLUG_RE.test(slug)) return null;
  const site = await getPublicSite(slug);
  if (site) return { site, draft: false };
  if (!preview) return null;
  const session = await getSession();
  if (!session) return null;
  const mine = await getMyGyms(session.user.id);
  if (!mine.some((m) => m.gym.slug === slug)) return null;
  const draft = await getPublicSite(slug, true);
  return draft ? { site: draft, draft: true } : null;
}

const logoPath = (s: PublicSite, draft: boolean) =>
  s.hasLogo ? (draft ? `/api/gym/logo?v=${s.logoVersion}` : `/g/${s.slug}/logo?v=${s.logoVersion}`) : null;

function GymMark({ site, logo, className }: { site: PublicSite; logo: string | null; className?: string }) {
  return logo ? (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden rounded-xl bg-white p-1", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt="" className="max-h-full max-w-full object-contain" />
    </span>
  ) : (
    <span className={cn("grid shrink-0 place-items-center rounded-xl bg-primary font-display font-extrabold text-primary-foreground uppercase", className)}>
      {site.name.trim().charAt(0)}
    </span>
  );
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const r = await load(slug, (await searchParams).preview === "1");
  if (!r) return { title: "404", robots: { index: false } };
  const { site, draft } = r;
  const t = await getTranslations();
  const title = site.city ? `${site.name} — ${site.city}` : site.name;
  const description = site.tagline ?? site.about?.slice(0, 160) ?? t("site.public.metaDefault", { gym: site.name });
  const logo = !draft && site.hasLogo ? `${appUrl}/g/${site.slug}/logo?v=${site.logoVersion}` : undefined;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `${appUrl}/g/${site.slug}` },
    robots: { index: !draft, follow: !draft },
    openGraph: { title, description, type: "website", url: `${appUrl}/g/${site.slug}`, images: logo ? [{ url: logo }] : undefined },
  };
}

function SectionTitle({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="reveal mb-8 space-y-2">
      <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-primary uppercase">
        <span className="h-px w-6 bg-current" />
        {kicker}
      </p>
      <h2 className="font-display text-4xl font-extrabold tracking-tight uppercase sm:text-5xl">{title}</h2>
    </div>
  );
}

export default async function GymSitePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const r = await load(slug, (await searchParams).preview === "1");
  if (!r) notFound();
  const { site, draft } = r;
  const t = await getTranslations();

  const logo = logoPath(site, draft);
  const waNumber = site.whatsapp ?? site.phone;
  const wa = whatsappLink(waNumber, t("site.public.waText", { gym: site.name }));
  const map = mapsUrl([site.name, site.address, site.city]);
  const hours = hoursLines(site.hours);
  const groups = groupPlansByActivity(site.plans);
  const showGroupTitles = groups.length > 1;
  const planWa = (plan: string) => whatsappLink(waNumber, t("site.public.waPlan", { gym: site.name, plan }));
  const nav = [
    { href: "#message", label: t("site.public.navMessage") },
    site.plans.length ? { href: "#formules", label: t("site.public.navPlans") } : null,
    { href: "#contact", label: t("site.public.navContact") },
  ].filter((x): x is { href: string; label: string } => !!x);

  return (
    <div className="min-h-svh bg-background">
      <GymThemeStyle theme={site.theme} />

      {draft ? (
        <div className="flex items-center justify-center gap-2 bg-amber-400 px-4 py-2 text-center text-sm font-medium text-amber-950">
          <EyeIcon className="size-4" />
          {t("site.public.draftBanner")}
          <Link href="/site" className="underline underline-offset-2">
            {t("site.public.draftEdit")}
          </Link>
        </div>
      ) : null}

      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-sidebar/90 text-sidebar-foreground backdrop-blur supports-backdrop-filter:bg-sidebar/75">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <a href="#top" className="flex min-w-0 items-center gap-2.5">
            <GymMark site={site} logo={logo} className="size-9 text-lg" />
            <span className="truncate font-display text-xl font-bold tracking-wide uppercase">{site.name}</span>
          </a>
          <nav className="ml-6 hidden items-center gap-5 text-sm text-sidebar-foreground/70 md:flex">
            {nav.map((n) => (
              <a key={n.href} href={n.href} className="transition-colors hover:text-white">
                {n.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <LocaleSwitcher dark />
            <ThemeToggle dark className="max-sm:hidden" />
            <a href="#contact" className={buttonVariants({ size: "sm", className: "max-sm:hidden" })}>
              {t("site.public.ctaContact")}
            </a>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="relative isolate overflow-hidden bg-sidebar text-white">
          <div
            aria-hidden
            className="absolute inset-0 -z-10 opacity-70 [background:radial-gradient(60rem_30rem_at_80%_-10%,var(--primary),transparent_60%),radial-gradient(40rem_20rem_at_0%_110%,color-mix(in_oklch,var(--primary)_55%,transparent),transparent_60%)]"
          />
          <div aria-hidden className="stripes absolute inset-0 -z-10 opacity-60" />
          <div aria-hidden className="horizon pointer-events-none absolute inset-x-[-20%] bottom-0 -z-10 h-[50%] opacity-70" />
          <div className="mx-auto flex min-h-[64svh] max-w-6xl flex-col justify-end px-4 pt-20 pb-14 sm:px-6 sm:pb-20">
            {logo ? <GymMark site={site} logo={logo} className="pop-in mb-8 size-24 rounded-3xl p-3 shadow-2xl shadow-black/40 sm:size-28" /> : null}
            {site.city ? (
              <p className="rise mb-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/10 [--d:0.2s] px-3 py-1 text-xs font-medium backdrop-blur">
                <MapPinIcon className="size-3.5" />
                {site.city}
              </p>
            ) : null}
            <h1 className="rise max-w-4xl font-display [--d:0.3s] text-6xl leading-[0.9] font-extrabold tracking-tight uppercase sm:text-8xl">{site.name}</h1>
            {site.tagline ? <p className="rise mt-5 max-w-2xl [--d:0.45s] text-lg text-white/80 sm:text-xl">{site.tagline}</p> : null}
            <div className="rise mt-8 flex flex-wrap gap-3 [--d:0.6s]">
              <a href={site.plans.length ? "#formules" : "#contact"} className={buttonVariants({ size: "lg", className: "h-12 px-6 text-base" })}>
                {t(site.plans.length ? "site.public.ctaPlans" : "site.public.ctaContact")}
                <ArrowRightIcon />
              </a>
              {wa ? (
                <a
                  href={wa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ size: "lg", variant: "outline", className: "h-12 border-white/25 bg-white/10 px-6 text-base text-white backdrop-blur hover:bg-white/20 hover:text-white" })}
                >
                  <MessageCircleIcon />
                  WhatsApp
                </a>
              ) : null}
            </div>
            {site.activities.length ? (
              <div className="rise mt-10 flex flex-wrap gap-2 [--d:0.75s]">
                {site.activities.map((a) => (
                  <span key={a} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/20 px-3 py-1 text-xs font-medium text-white/85 backdrop-blur">
                    <ActivityIcon id={a} className="size-3.5" />
                    {t(`activities.${a}`)}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </section>

        {/* Message */}
        <section id="message" className="scroll-mt-20 border-b">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <SectionTitle kicker={t("site.public.messageKicker")} title={t("site.public.messageTitle", { gym: site.name })} />
            <p className="max-w-3xl text-lg leading-relaxed whitespace-pre-line text-muted-foreground sm:text-xl">
              {site.about ?? t("site.public.aboutFallback", { gym: site.name })}
            </p>
          </div>
        </section>

        {/* Plans */}
        {site.plans.length ? (
          <section id="formules" className="scroll-mt-20 border-b bg-muted/40">
            <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
              <SectionTitle kicker={t("site.public.plansKicker")} title={t("site.public.plansTitle")} />
              <div className="space-y-10">
                {groups.map((g) => (
                  <div key={g.key ?? "general"}>
                    {showGroupTitles ? (
                      <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold">
                        <ActivityIcon id={g.key} className="size-5 text-primary" />
                        {t(g.key ? `activities.${g.key}` : "activities.general")}
                      </h3>
                    ) : null}
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {g.plans.map((p) => (
                        <article key={p.id} className="reveal flex flex-col rounded-2xl border bg-card p-6 shadow-xs">
                          <h4 className="text-lg font-semibold">{p.name}</h4>
                          <p className="text-sm text-muted-foreground">{t(`plans.durationLabel.${p.durationUnit}`, { n: p.durationValue })}</p>
                          <p className="mt-5 font-display text-5xl font-extrabold tracking-tight tabular">
                            {p.price === null ? <span className="text-2xl text-muted-foreground">{t("site.public.priceOnRequest")}</span> : formatDh(p.price)}
                          </p>
                          <div className="mt-4 flex flex-wrap gap-2 text-xs">
                            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1">
                              <RepeatIcon className="size-3" />
                              {p.sessionsLimit ? t("plans.sessionsN", { n: p.sessionsLimit }) : t("subs.unlimited")}
                            </span>
                            {p.accessFrom && p.accessTo ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1">
                                <ClockIcon className="size-3" />
                                {p.accessFrom} – {p.accessTo}
                              </span>
                            ) : null}
                          </div>
                          {p.description ? <p className="mt-4 text-sm text-muted-foreground">{p.description}</p> : null}
                          <div className="mt-auto pt-6">
                            <a
                              href={planWa(p.name) ?? "#contact"}
                              {...(planWa(p.name) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                              className={buttonVariants({ variant: "outline", className: "w-full" })}
                            >
                              {t("site.public.planCta")}
                            </a>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {/* Contact */}
        <section id="contact" className="scroll-mt-20">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
            <SectionTitle kicker={t("site.public.contactKicker")} title={t("site.public.contactTitle")} />
            <div className={cn("grid gap-4", hours.length && "md:grid-cols-2")}>
              {hours.length ? (
                <div className="reveal rounded-2xl border bg-card p-6">
                  <h3 className="mb-4 flex items-center gap-2 font-semibold">
                    <ClockIcon className="size-4 text-primary" />
                    {t("site.public.hours")}
                  </h3>
                  <dl className="divide-y text-sm">
                    {hours.map((h, i) => (
                      <div key={i} className="flex justify-between gap-4 py-2">
                        <dt className={cn(h.value ? "text-muted-foreground" : "font-medium")}>{h.label}</dt>
                        {h.value ? <dd className="text-right font-medium tabular">{h.value}</dd> : null}
                      </div>
                    ))}
                  </dl>
                </div>
              ) : null}
              <div className="reveal grid gap-3 rounded-2xl border bg-card p-6 text-sm">
                <h3 className="font-semibold">{t("site.public.contact")}</h3>
                {site.address || site.city ? (
                  <p className="flex items-start gap-3">
                    <MapPinIcon className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span>
                      {[site.address, site.city].filter(Boolean).join(", ")}
                      {map ? (
                        <a href={map} target="_blank" rel="noopener noreferrer" className="mt-1 block text-xs font-medium text-primary hover:underline">
                          {t("site.public.directions")}
                        </a>
                      ) : null}
                    </span>
                  </p>
                ) : null}
                {site.phone ? (
                  <a href={`tel:${site.phone.replace(/\s+/g, "")}`} className="flex items-center gap-3 hover:text-primary" dir="ltr">
                    <PhoneIcon className="size-4 shrink-0 text-primary" />
                    {site.phone}
                  </a>
                ) : null}
                {wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 hover:text-primary">
                    <MessageCircleIcon className="size-4 shrink-0 text-primary" />
                    WhatsApp
                  </a>
                ) : null}
                {site.instagram ? (
                  <a href={`https://instagram.com/${site.instagram}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 hover:text-primary">
                    <AtSignIcon className="size-4 shrink-0 text-primary" />
                    {site.instagram}
                  </a>
                ) : null}
                {site.email ? (
                  <a href={`mailto:${site.email}`} className="flex items-center gap-3 hover:text-primary">
                    <MailIcon className="size-4 shrink-0 text-primary" />
                    {site.email}
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </section>

      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <p>
            © {new Date().getFullYear()} {site.name}
          </p>
          <Link href="/" className="inline-flex items-center gap-1.5 hover:text-foreground">
            {t("site.public.poweredBy")}
            <LogoMark className="size-4" />
            <span className="font-semibold">{BRAND.name}</span>
          </Link>
        </div>
      </footer>

      {/* Mobile quick contact */}
      {wa ? (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="WhatsApp"
          className="fixed right-4 bottom-4 z-50 grid size-14 place-items-center rounded-full bg-[#25D366] text-white shadow-lg shadow-black/25 transition-transform hover:scale-105 sm:hidden"
        >
          <MessageCircleIcon className="size-6" />
        </a>
      ) : null}
    </div>
  );
}
