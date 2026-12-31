import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRightIcon, AtSignIcon, ClockIcon, EyeIcon, MailIcon, MapPinIcon, MessageCircleIcon, PhoneIcon, RepeatIcon } from "lucide-react";
import { ActivityIcon } from "@/components/activities/activity-icon";
import { GymThemeStyle } from "@/components/app/gym-theme-style";
import { parseBrand } from "@/lib/brand-schema";
import { parseDesign, type SiteDesign } from "@/lib/site-design";
import { siteFont } from "@/lib/site-fonts";
import { LocaleSwitcher } from "@/components/app/locale-switcher";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { BrandName, LogoMark } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import { groupPlansByActivity } from "@/lib/activities";
import { appUrl } from "@/lib/auth";
import { getMyGyms } from "@/lib/context";
import { baseLocale, dirOf } from "@/i18n/config";
import { formatDhIn } from "@/lib/money";
import { localizeDesign, localizeTexts } from "@/lib/site-i18n";
import { getSession } from "@/lib/session";
import { hoursLines, intlPhone, mapsEmbedUrl, mapsUrl, openingHoursSpec, SLUG_RE, socialLinks } from "@/lib/site";
import { CallbackForm } from "@/components/gym-site/callback-form";
import { AboutPhoto, ActivityCards, firstPhoto, Halls, HeroPhoto, machinePhotos, Machines, packageName, Packages, Timetable } from "@/components/gym-site/pro-sections";
import { standardPackages } from "@/lib/plan-value";
import { SocialButtons } from "@/components/gym-site/social-buttons";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";
import { getPublicSite, type PublicSite } from "@/server/queries/site";

type Props = PageProps<"/g/[slug]">;

type Loaded = { site: PublicSite; draft: boolean; staff: boolean };

/** Published site, or — with ?preview=1 — the draft, for the gym's own staff only. */
async function load(slug: string, preview: boolean): Promise<Loaded | null> {
  if (slug.length > 60 || !SLUG_RE.test(slug)) return null;
  const isStaff = async () => {
    const session = await getSession();
    if (!session) return false;
    const mine = await getMyGyms(session.user.id);
    return mine.some((m) => m.gym.slug === slug);
  };
  const site = await getPublicSite(slug);
  if (site) return { site, draft: false, staff: preview && (await isStaff()) };
  if (!preview || !(await isStaff())) return null;
  const draft = await getPublicSite(slug, true);
  return draft ? { site: draft, draft: true, staff: true } : null;
}

/**
 * Unsaved colours/layout sent by the page editor's live preview (`?d=`, base64url JSON).
 * Honoured for the gym's own staff only, and validated like a save.
 */
function previewOverride(raw: unknown, staff: boolean): { brand: unknown; design: SiteDesign } | null {
  if (!staff || typeof raw !== "string" || raw.length > 8000) return null;
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as { brand?: unknown; design?: unknown };
    const brand = parseBrand(v.brand);
    return { brand: brand ?? undefined, design: parseDesign(v.design) };
  } catch {
    return null;
  }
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
  const slug = (await params).slug.toLowerCase();
  const r = await load(slug, (await searchParams).preview === "1");
  if (!r) return { title: "404", robots: { index: false } };
  const { draft } = r;
  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  const site = localizeTexts(r.site, r.site.translations, locale);
  // A short tagline says what people search for ("Salle de sport à Marrakech…"); the city is the fallback.
  const title = site.tagline && site.tagline.length <= 60 ? `${site.name} — ${site.tagline}` : site.city ? `${site.name} — ${site.city}` : site.name;
  const description = site.about?.slice(0, 160) ?? site.tagline ?? t("site.public.metaDefault", { gym: site.name });
  const logo = !draft && site.hasLogo ? `${appUrl}/g/${site.slug}/logo?v=${site.logoVersion}` : undefined;
  const cover = draft ? undefined : firstPhoto(site, "hero");
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `${appUrl}/${site.slug}` },
    robots: { index: !draft, follow: !draft },
    openGraph: { title, description, type: "website", url: `${appUrl}/${site.slug}`, images: cover ? [{ url: `${appUrl}${cover.src ?? `/g/${site.slug}/photo/${cover.id}`}` }] : logo ? [{ url: logo }] : undefined },
  };
}

export default async function GymSitePage({ params, searchParams }: Props) {
  const slug = (await params).slug.toLowerCase();
  const sp = await searchParams;
  const r = await load(slug, sp.preview === "1");
  if (!r) notFound();
  const { draft } = r;
  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  const site = localizeTexts(r.site, r.site.translations, locale);
  const formatDh = (cents: number) => formatDhIn(site.premium ? locale : "fr", cents);
  // A translated text follows its language even when it starts with a Latin name.
  const textDir = site.translations[baseLocale(locale)] ? dirOf(locale) : "auto";
  const waLabel = site.premium ? t("site.public.pro.whatsapp") : "WhatsApp";
  const override = previewOverride(sp.d, r.staff);
  const design = localizeDesign(override?.design ?? parseDesign(site.design), site.translations, locale);
  const brand = override?.brand ?? site.brand;
  const embedded = sp.embed === "1" && r.staff;

  const logo = logoPath(site, draft);
  const waNumber = site.whatsapp ?? site.phone;
  const wa = whatsappLink(waNumber, t("site.public.waText", { gym: site.name }));
  const map = mapsUrl([site.name, site.address, site.city]);
  const hours = hoursLines(site.hours);
  const mapEmbed = site.address ? mapsEmbedUrl([site.name, site.address, site.city]) : null;
  // Structured data for Google local search, built from the gym's own published details (in its own language).
  const base = r.site;
  const cover = firstPhoto(site, "hero");
  const jsonLd = draft
    ? null
    : JSON.stringify({
        "@context": "https://schema.org",
        "@type": "ExerciseGym",
        name: site.name,
        url: `${appUrl}/${site.slug}`,
        ...(base.about || base.tagline ? { description: base.about ?? base.tagline } : {}),
        ...(cover ? { image: `${appUrl}${cover.src ?? `/g/${site.slug}/photo/${cover.id}`}` } : {}),
        ...(site.hasLogo ? { logo: `${appUrl}/g/${site.slug}/logo?v=${site.logoVersion}` } : {}),
        ...(site.phone ? { telephone: intlPhone(site.phone) } : {}),
        ...(base.address || base.city
          ? { address: { "@type": "PostalAddress", ...(base.address ? { streetAddress: base.address } : {}), ...(base.city ? { addressLocality: base.city } : {}), addressCountry: "MA" } }
          : {}),
        ...(map ? { hasMap: map } : {}),
        ...(openingHoursSpec(base.hours).length ? { openingHoursSpecification: openingHoursSpec(base.hours) } : {}),
        ...(socialLinks(site).length ? { sameAs: socialLinks(site).map((l) => l.href) } : {}),
      }).replace(/</g, "\\u003c");
  const groups = groupPlansByActivity(site.plans);
  const showGroupTitles = groups.length > 1;
  // Premium pages sell the usual packages; a gym without any keeps the full list.
  const { packages, dayPass } = site.premium ? standardPackages(site.plans) : { packages: [], dayPass: null };
  const photoUrl = (id: string) => site.photos.find((p) => p.id === id)?.src ?? (draft ? `/api/gym/photo/${id}` : `/g/${site.slug}/photo/${id}`);
  const planWa = (plan: string) => whatsappLink(waNumber, t("site.public.waPlan", { gym: site.name, plan }));

  // Sections in the owner's order; empty ones are skipped.
  const sections = design.sections.filter((s) => (s === "plans" ? site.plans.length > 0 : s === "highlights" ? design.highlights.length > 0 : true));
  const NAV_LABEL: Record<string, string> = {
    about: t("site.public.navMessage"),
    highlights: t("site.public.navHighlights"),
    plans: t("site.public.navPlans"),
    contact: t("site.public.navContact"),
  };
  const anchor = (s: string) => (s === "about" ? "message" : s === "plans" ? "formules" : s);
  const socials = socialLinks(site);
  // Extra sections of premium gyms, built from their own data.
  const showActivities = site.premium && site.activities.length > 1;
  const heroPhoto = firstPhoto(site, "hero");
  const heroCentered = site.premium && !heroPhoto;
  const aboutPhoto = firstPhoto(site, "general");
  const showMachines = site.premium && (site.facts.rare || machinePhotos(site).length > 0);
  const extras = [showActivities, site.separateHalls].filter(Boolean).length;
  const showTimetable = site.premium && site.classes.length > 0;
  const nav = [
    ...(showMachines ? [{ href: "#machines", label: t("site.public.pro.navMachines") }] : []),
    ...(showActivities ? [{ href: "#activites", label: t("site.public.pro.navActivities") }] : []),
    ...sections.flatMap((s) => [
      { href: `#${anchor(s)}`, label: NAV_LABEL[s] },
      ...(s === "plans" && showTimetable ? [{ href: "#planning", label: t("site.public.pro.navTimetable") }] : []),
    ]),
  ];
  const primaryHref = sections.includes("plans") ? "#formules" : sections.includes("contact") ? "#contact" : wa ?? "#top";
  const ctaLabel = design.cta || t(sections.includes("plans") ? "site.public.ctaPlans" : "site.public.ctaContact");

  // Typography & shapes
  const font = siteFont(design.font);
  const upper = design.font === "elegant" ? "normal-case" : "uppercase";
  const heroSize = design.font === "athletic" ? "text-6xl sm:text-8xl" : "text-5xl sm:text-7xl";
  const titleSize = design.font === "athletic" ? "text-4xl sm:text-5xl" : "text-3xl sm:text-4xl";
  const card = { sharp: "rounded-md", soft: "rounded-2xl", round: "rounded-[1.75rem]" }[design.corners];
  const btn = { sharp: "rounded-sm!", soft: "", round: "rounded-full!" }[design.corners];
  const chip = design.corners === "sharp" ? "rounded-sm" : "rounded-full";
  const light = design.hero === "light";

  const sectionTitle = (kicker: string, title: string) => (
    <div className="reveal mb-8 space-y-2">
      <p className="text-brand-2 inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] uppercase">
        <span className="h-px w-6 bg-current" />
        {kicker}
      </p>
      <h2 className={cn("font-display font-extrabold tracking-tight", titleSize, upper)}>{title}</h2>
    </div>
  );

  const heroButtons = (onDark: boolean) => (
    <div className="flex flex-wrap gap-3">
      <a
        href={primaryHref}
        {...(primaryHref.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        className={buttonVariants({ size: "lg", className: cn("h-12 px-6 text-base", btn) })}
      >
        {ctaLabel}
        <ArrowRightIcon />
      </a>
      {wa ? (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({
            size: "lg",
            variant: "outline",
            className: cn("h-12 px-6 text-base", btn, onDark && "border-white/25 bg-white/10 text-white backdrop-blur hover:bg-white/20 hover:text-white"),
          })}
        >
          <MessageCircleIcon />
          {waLabel}
        </a>
      ) : null}
    </div>
  );

  const activityChips = (onDark: boolean) =>
    site.activities.length ? (
      <div className="flex flex-wrap gap-2">
        {site.activities.map((a) => (
          <span
            key={a}
            className={cn(
              "inline-flex items-center gap-1.5 border px-3 py-1 text-xs font-medium",
              chip,
              onDark ? "border-white/15 bg-black/20 text-white/85 backdrop-blur" : "bg-card text-foreground/80",
            )}
          >
            <ActivityIcon id={a} className="size-3.5" />
            {t(`activities.${a}`)}
          </span>
        ))}
      </div>
    ) : null;

  const backdrop = (
    <>
      {design.backdrop === "glow" ? <div aria-hidden className="backdrop-glow absolute inset-0 -z-10 opacity-70" /> : null}
      {design.backdrop === "mesh" ? <div aria-hidden className="backdrop-mesh absolute inset-0 -z-10 opacity-80" /> : null}
      {design.backdrop === "glow" || design.backdrop === "stripes" ? <div aria-hidden className="stripes absolute inset-0 -z-10 opacity-60" /> : null}
      {design.backdrop === "glow" ? <div aria-hidden className="horizon pointer-events-none absolute inset-x-[-20%] bottom-0 -z-10 h-[50%] opacity-70" /> : null}
      {design.backdrop === "stripes" ? (
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-1.5 bg-gradient-to-r from-primary to-[var(--brand-2,var(--primary))]" />
      ) : null}
    </>
  );

  const cityPill = (onDark: boolean) =>
    site.city ? (
      <p className={cn("inline-flex w-fit items-center gap-1.5 px-3 py-1 text-xs font-medium backdrop-blur", chip, onDark ? "bg-white/10" : "border bg-card")}>
        <MapPinIcon className="size-3.5" />
        {site.city}
      </p>
    ) : null;

  const renderSection = (s: string, i: number) => {
    const band = i % 2 === 1 ? "bg-muted/40" : "";
    if (s === "about")
      return (
        <section key={s} id="message" className={cn("scroll-mt-20 border-b", band)}>
          <div className={cn("mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24", aboutPhoto && "grid items-center gap-10 lg:grid-cols-2")}>
            <div>
              {sectionTitle(t("site.public.messageKicker"), t("site.public.messageTitle", { gym: site.name }))}
              <p className="max-w-3xl text-lg leading-relaxed whitespace-pre-line text-muted-foreground sm:text-xl">
                <bdi dir={textDir}>{site.about ?? t("site.public.aboutFallback", { gym: site.name })}</bdi>
              </p>
            </div>
            {aboutPhoto ? <AboutPhoto src={photoUrl(aboutPhoto.id)} card={card} /> : null}
          </div>
        </section>
      );
    if (s === "highlights")
      return (
        <section key={s} id="highlights" className={cn("scroll-mt-20 border-b", band)}>
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
            {sectionTitle(t("site.public.highlightsKicker"), t(site.premium ? "site.public.pro.highlightsTitle" : "site.public.highlightsTitle", { gym: site.name }))}
            <div className={cn("grid gap-4 sm:grid-cols-2", design.highlights.length === 3 && "lg:grid-cols-3", design.highlights.length === 4 && "lg:grid-cols-4")}>
              {design.highlights.map((h, k) => (
                <article key={k} className={cn("reveal group relative overflow-hidden border bg-card p-6", card)}>
                  <span
                    aria-hidden
                    className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary to-[var(--brand-2,var(--primary))]"
                  />
                  {site.premium ? (
                    <p aria-hidden className="num-outline font-display text-8xl leading-[0.8] font-extrabold tabular">
                      {String(k + 1).padStart(2, "0")}
                    </p>
                  ) : (
                    <p className="text-brand-2 font-display text-3xl font-extrabold tabular">{String(k + 1).padStart(2, "0")}</p>
                  )}
                  <h3 className={cn("mt-3 text-lg font-semibold", site.premium && "mt-6 text-xl")}><bdi dir={textDir}>{h.title}</bdi></h3>
                  {h.text ? <p className="mt-2 text-sm leading-relaxed text-muted-foreground"><bdi dir={textDir}>{h.text}</bdi></p> : null}
                </article>
              ))}
            </div>
          </div>
        </section>
      );
    if (s === "plans")
      return (
        <section key={s} id="formules" className={cn("scroll-mt-20 border-b", band)}>
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
            {sectionTitle(t("site.public.plansKicker"), t("site.public.plansTitle"))}
            {packages.length ? <Packages site={site} packages={packages} dayPass={dayPass} shape={{ card, btn, chip }} wa={planWa} /> : null}
            <div className="space-y-10">
              {(packages.length ? [] : groups).map((g) => (
                <div key={g.key ?? "general"}>
                  {showGroupTitles ? (
                    <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold">
                      <ActivityIcon id={g.key} className="size-5 text-primary" />
                      {t(g.key ? `activities.${g.key}` : "activities.general")}
                    </h3>
                  ) : null}
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {g.plans.map((p) => (
                      <article key={p.id} className={cn("reveal flex flex-col border bg-card p-6 shadow-xs", card)}>
                        <h4 className="text-lg font-semibold">{p.name}</h4>
                        <p className="text-sm text-muted-foreground">{t(`plans.durationLabel.${p.durationUnit}`, { n: p.durationValue })}</p>
                        <p className="mt-5 font-display text-5xl font-extrabold tracking-tight tabular">
                          {p.price === null ? <span className="text-2xl text-muted-foreground">{t("site.public.priceOnRequest")}</span> : formatDh(p.price)}
                        </p>
                        <div className="mt-4 flex flex-wrap gap-2 text-xs">
                          <span className={cn("inline-flex items-center gap-1 bg-muted px-2 py-1", chip)}>
                            <RepeatIcon className="size-3" />
                            {p.sessionsLimit ? t("plans.sessionsN", { n: p.sessionsLimit }) : t("subs.unlimited")}
                          </span>
                          {p.accessFrom && p.accessTo ? (
                            <span className={cn("inline-flex items-center gap-1 bg-muted px-2 py-1", chip)}>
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
                            className={buttonVariants({ variant: "outline", className: cn("w-full", btn) })}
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
      );
    return (
      <section key={s} id="contact" className={cn("scroll-mt-20", band)}>
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          {sectionTitle(t("site.public.contactKicker"), t("site.public.contactTitle"))}
          <div className={cn("grid gap-4", (hours.length || site.premium) && "md:grid-cols-2")}>
            {site.premium ? (
              <div className={cn("reveal relative overflow-hidden border bg-card p-6 sm:p-8", card, hours.length && "md:row-span-2")}>
                <h3 className="text-xl font-semibold">{t("site.public.pro.joinTitle")}</h3>
                <p className="mt-1 mb-6 text-sm text-muted-foreground">{t("site.public.pro.joinDesc")}</p>
                <CallbackForm slug={site.slug} gym={site.name} plans={packages.length ? packages.map((p) => ({ id: p.id, name: packageName(t, p) })) : site.plans.map((p) => ({ id: p.id, name: p.name }))} draft={draft} btn={btn} />
              </div>
            ) : null}
            {hours.length ? (
              <div className={cn("reveal border bg-card p-6", card)}>
                <h3 className="mb-4 flex items-center gap-2 font-semibold">
                  <ClockIcon className="size-4 text-primary" />
                  {t("site.public.hours")}
                </h3>
                <dl className="divide-y text-sm">
                  {hours.map((h, k) => (
                    <div key={k} className="flex justify-between gap-4 py-2">
                      <dt className={cn(h.value ? "text-muted-foreground" : "font-medium")}>{h.label}</dt>
                      {h.value ? <dd className="text-end font-medium tabular">{h.value}</dd> : null}
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
            <div className={cn("reveal grid content-start gap-3 border bg-card p-6 text-sm", card)}>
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
                <a href={`tel:${site.phone.replace(/\s+/g, "")}`} className="flex items-center gap-3 hover:text-primary">
                  <PhoneIcon className="size-4 shrink-0 text-primary" />
                  <bdi dir="ltr">{site.phone}</bdi>
                </a>
              ) : null}
              {wa ? (
                <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 hover:text-primary">
                  <MessageCircleIcon className="size-4 shrink-0 text-primary" />
                  {waLabel}
                </a>
              ) : null}
              {site.premium && socials.length ? (
                <div className="mt-3 border-t pt-4">
                  <p className="mb-3 font-medium">{t("site.public.pro.follow")}</p>
                  <SocialButtons links={socials} />
                </div>
              ) : null}
              {site.instagram && !site.premium ? (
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
          {mapEmbed ? (
            <div className={cn("reveal mt-4 overflow-hidden border bg-card", card)}>
              <iframe
                src={mapEmbed}
                title={`${site.name} — ${[site.address, site.city].filter(Boolean).join(", ")}`}
                className="block h-72 w-full sm:h-96"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>
          ) : null}
        </div>
      </section>
    );
  };

  const name = <span className="break-words">{site.name}</span>;

  return (
    <div className={cn("min-h-svh bg-background", font.className)} style={font.style}>
      <GymThemeStyle theme={site.theme} brand={brand} />
      {jsonLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} /> : null}

      {draft && !embedded ? (
        <div className="flex items-center justify-center gap-2 bg-amber-400 px-4 py-2 text-center text-sm font-medium text-amber-950">
          <EyeIcon className="size-4" />
          {t("site.public.draftBanner")}
          <Link href="/site" className="underline underline-offset-2">
            {t("site.public.draftEdit")}
          </Link>
        </div>
      ) : null}

      {/* Top bar */}
      <header
        className={cn(
          "sticky top-0 z-40 border-b backdrop-blur",
          light
            ? "bg-background/85 text-foreground supports-backdrop-filter:bg-background/70"
            : "border-white/10 bg-sidebar/95 text-sidebar-foreground supports-backdrop-filter:bg-sidebar/85",
        )}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <a href="#top" className="flex min-w-0 items-center gap-2.5">
            <GymMark site={site} logo={logo} className="size-9 text-lg" />
            <span className={cn("truncate font-display text-xl font-bold tracking-wide", upper)}>{site.name}</span>
          </a>
          <nav className={cn("ms-6 hidden items-center gap-5 text-sm md:flex", light ? "text-muted-foreground" : "text-sidebar-foreground/70")}>
            {nav.map((n) => (
              <a key={n.href} href={n.href} className={cn("transition-colors", light ? "hover:text-foreground" : "hover:text-white")}>
                {n.label}
              </a>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <LocaleSwitcher dark={!light} />
            <ThemeToggle dark={!light} className="max-sm:hidden" />
            {sections.includes("contact") ? (
              <a href="#contact" className={buttonVariants({ size: "sm", className: cn("max-sm:hidden", btn) })}>
                {t("site.public.ctaContact")}
              </a>
            ) : null}
          </div>
        </div>
      </header>

      <main id="top">
        {design.hero === "impact" ? (
          <section className="relative isolate overflow-hidden bg-sidebar text-white">
            {heroPhoto ? <HeroPhoto src={photoUrl(heroPhoto.id)} /> : site.premium ? <div aria-hidden className="hero-light absolute inset-0 -z-10" /> : backdrop}
            <div className={cn("mx-auto flex min-h-[64svh] max-w-6xl flex-col justify-end px-4 pt-20 pb-14 sm:px-6 sm:pb-20", site.premium && "min-h-[calc(100svh-4rem)]", heroCentered && "items-center justify-center pt-14 text-center")}>
              {logo ? <GymMark site={site} logo={logo} className="pop-in mb-8 size-24 rounded-3xl p-3 shadow-2xl shadow-black/40 sm:size-28" /> : null}
              <div className="rise mb-4 [--d:0.2s]">{cityPill(true)}</div>
              {site.premium ? (
                // One word per line, as wide as the screen allows.
                <h1 className={cn("rise font-display [--d:0.3s] font-extrabold tracking-tight", upper)} style={{ lineHeight: baseLocale(locale) === "ar" ? 1 : 0.9, fontSize: `min(13rem, 25svh, ${Math.round((baseLocale(locale) !== "ar" && design.font === "athletic" ? 205 : 138) / Math.max(6, ...site.name.split(/\s+/).map((w) => w.length)))}vw)` }}>
                  {site.name.split(/\s+/).map((w, i) => (
                    <span key={i} className="block">
                      {w}{" "}
                    </span>
                  ))}
                </h1>
              ) : (
                <h1 className={cn("rise max-w-4xl font-display [--d:0.3s] leading-[0.92] font-extrabold tracking-tight", heroSize, upper)}>{name}</h1>
              )}
              {site.tagline ? <p className="rise mt-5 max-w-2xl [--d:0.45s] text-lg text-white/80 sm:text-xl"><bdi dir={textDir}>{site.tagline}</bdi></p> : null}
              <div className={cn("rise mt-8 [--d:0.6s]", heroCentered && "[&>div]:justify-center")}>{heroButtons(true)}</div>
              {site.premium ? (
                <SocialButtons links={socials} onDark className="rise mt-8 [--d:0.75s]" />
              ) : (
                <div className="rise mt-10 [--d:0.75s]">{activityChips(true)}</div>
              )}
            </div>
          </section>
        ) : design.hero === "split" ? (
          <section className="relative isolate overflow-hidden bg-sidebar text-white">
            {backdrop}
            <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-14 pb-14 sm:px-6 md:min-h-[64svh] md:grid-cols-[1.15fr_0.85fr] md:py-20">
              <div className="space-y-6">
                <div className="rise [--d:0.1s]">{cityPill(true)}</div>
                <h1 className={cn("rise font-display [--d:0.2s] leading-[0.92] font-extrabold tracking-tight", heroSize, upper)}>{name}</h1>
                {site.tagline ? <p className="rise max-w-xl [--d:0.35s] text-lg text-white/80 sm:text-xl"><bdi dir={textDir}>{site.tagline}</bdi></p> : null}
                <div className="rise [--d:0.5s]">{heroButtons(true)}</div>
              </div>
              <div className={cn("tilt-in relative isolate overflow-hidden p-8 shadow-2xl shadow-black/40 [--d:0.3s] sm:p-10", card === "rounded-md" ? "rounded-lg" : "rounded-[2rem]")}>
                <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-br from-primary via-[color-mix(in_oklch,var(--primary)_55%,var(--brand-2,var(--primary)))] to-[var(--brand-2,var(--primary))]" />
                <div aria-hidden className="stripes absolute inset-0 -z-10 opacity-70" />
                <div className="flex min-h-56 flex-col items-center justify-center gap-6 text-center">
                  <GymMark site={site} logo={logo} className="size-28 rounded-3xl p-3 text-5xl shadow-xl shadow-black/30 sm:size-32" />
                  <div className="[&_span]:border-white/25 [&_span]:bg-black/15">{activityChips(true)}</div>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section className="relative isolate overflow-hidden border-b bg-background">
            <div aria-hidden className="backdrop-soft absolute inset-0 -z-10" />
            <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 pt-16 pb-14 sm:px-6 sm:pt-24 sm:pb-20">
              {logo ? <GymMark site={site} logo={logo} className="pop-in size-20 rounded-2xl border p-2 shadow-lg sm:size-24" /> : null}
              <div className="rise [--d:0.15s]">{cityPill(false)}</div>
              <h1 className={cn("rise max-w-4xl font-display [--d:0.25s] leading-[0.92] font-extrabold tracking-tight", heroSize, upper)}>{name}</h1>
              <span aria-hidden className="rise h-1.5 w-28 [--d:0.35s] rounded-full bg-gradient-to-r from-primary to-[var(--brand-2,var(--primary))]" />
              {site.tagline ? <p className="rise max-w-2xl [--d:0.45s] text-lg text-muted-foreground sm:text-xl"><bdi dir={textDir}>{site.tagline}</bdi></p> : null}
              <div className="rise [--d:0.55s]">{heroButtons(false)}</div>
              <div className="rise [--d:0.7s]">{activityChips(false)}</div>
            </div>
          </section>
        )}

        {showMachines ? <Machines site={site} card={card} chip={chip} titleClass={cn(upper, design.font === "athletic" ? "text-5xl sm:text-7xl" : "text-4xl sm:text-6xl")} url={photoUrl} /> : null}
        {showActivities ? (
          <section id="activites" className="scroll-mt-20 border-b">
            <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
              {sectionTitle(t("site.public.pro.activitiesKicker"), t("site.public.pro.activitiesTitle"))}
              <ActivityCards site={site} card={card} url={photoUrl} />
            </div>
          </section>
        ) : null}
        {site.separateHalls ? (
          <section id="salles" className={cn("scroll-mt-20 border-b", showActivities && "bg-muted/40")}>
            <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
              {sectionTitle(t("site.public.pro.hallsKicker"), t("site.public.pro.hallsTitle"))}
              <Halls site={site} card={card} url={photoUrl} />
            </div>
          </section>
        ) : null}
        {sections.flatMap((s, i) => [
          renderSection(s, i + extras),
          s === "plans" && showTimetable ? (
            <section key="timetable" id="planning" className="scroll-mt-20 border-b">
              <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
                {sectionTitle(t("site.public.pro.timetableKicker"), t("site.public.pro.timetableTitle"))}
                <Timetable site={site} card={card} />
              </div>
            </section>
          ) : null,
        ])}
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <p>
            © {new Date().getFullYear()} {site.name}
          </p>
          {site.premium ? <SocialButtons links={socials} /> : null}
          <Link href="/" className="inline-flex items-center gap-1.5 hover:text-foreground">
            {t("site.public.poweredBy")}
            <LogoMark className="size-4" />
            <BrandName className="font-semibold" />
          </Link>
        </div>
      </footer>

      {/* Mobile quick contact */}
      {wa ? (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={waLabel}
          className="fixed end-4 bottom-4 z-50 grid size-14 place-items-center rounded-full bg-[#25D366] text-white shadow-lg shadow-black/25 transition-transform hover:scale-105 sm:hidden"
        >
          <MessageCircleIcon className="size-6" />
        </a>
      ) : null}
    </div>
  );
}
