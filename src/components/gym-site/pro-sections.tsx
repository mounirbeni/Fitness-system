import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { MarsIcon, RepeatIcon, VenusIcon } from "lucide-react";
import { BodyMap } from "./body-map";
import { CountUp } from "./count-up";
import { MachineExplorer } from "./machine-explorer";
import { ActivityIcon } from "@/components/activities/activity-icon";
import { buttonVariants } from "@/components/ui/button";
import { baseLocale } from "@/i18n/config";
import type { ActivityId } from "@/lib/activities";
import { MACHINE_ZONES, type PhotoZone } from "@/lib/gym-photos";
import { formatDhIn } from "@/lib/money";
import { planMonths, planSaving } from "@/lib/plan-value";
import { cn } from "@/lib/utils";
import type { PublicSite } from "@/server/queries/site";

/** Which of the gym's photos illustrates an activity. Never stock pictures: no photo, no picture. */
const ACTIVITY_ZONE: Partial<Record<ActivityId, PhotoZone>> = { bodybuilding: "free_weights", kickboxing_mma: "kickboxing" };

export const firstPhoto = (site: PublicSite, zone: PhotoZone | undefined) => site.photos.find((p) => p.zone === zone);

/** The gym's cover photo behind the hero: slow camera move, darkened under the text. */
export function HeroPhoto({ src }: { src: string }) {
  return (
    <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden bg-neutral-950">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" fetchPriority="high" className="hero-zoom absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/20" />
      <div className="absolute inset-0 hidden bg-gradient-to-r from-black/80 to-transparent sm:block rtl:bg-gradient-to-l" />
      <div className="horizon absolute inset-x-[-20%] bottom-0 h-[35%] opacity-50" />
    </div>
  );
}

type Shape = { card: string; btn: string; chip: string };
type Plan = PublicSite["plans"][number];
type T = Awaited<ReturnType<typeof getTranslations>>;

/** Packages are named by their length: the owner's plan names exist in one language only. */
export function packageName(t: T, p: Plan) {
  const months = planMonths(p);
  return months === 12 ? t("plans.durationLabel.year", { n: 1 }) : t("plans.durationLabel.month", { n: months ?? 1 });
}

/** Price of one unlimited month of an activity, the figure people compare. */
function monthlyPrice(site: PublicSite, activity: ActivityId) {
  const prices = site.plans.flatMap((p) => (p.activity === activity && p.price !== null && !p.sessionsLimit && planMonths(p) === 1 ? [p.price] : []));
  return prices.length ? Math.min(...prices) : null;
}

/** The gym's own pictures are served by id; staff see them before the page is published. */
export type PhotoUrl = (id: string) => string;

function OwnPhoto({ src, alt = "" }: { src: string; alt?: string }) {
  // Already sized and compressed when uploaded.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" decoding="async" className="absolute inset-0 -z-20 size-full object-cover transition-transform duration-700 group-hover:scale-105" />;
}

const Shade = () => <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />;
const Tint = () => <span aria-hidden className="absolute inset-0 -z-20 bg-gradient-to-br from-primary to-[color-mix(in_oklch,var(--primary)_45%,black)]" />;
const tile = "reveal group relative isolate flex overflow-hidden bg-neutral-900 text-white";

/** A price as a big figure with a small currency. */
function BigPrice({ cents, locale, className }: { cents: number; locale: string; className?: string }) {
  const [, amount, unit] = /^(.*)\u00a0(\S+)$/.exec(formatDhIn(locale, cents)) as RegExpExecArray;
  return (
    <span className={cn("inline-flex items-baseline gap-2 font-display font-extrabold tabular", className)}>
      <span className="num-fire">{amount}</span>
      <span className="text-[0.32em] font-bold opacity-80">{unit}</span>
    </span>
  );
}

/** The outlined name of the gym drifting behind the hero while there is no cover photo. */
export function HeroName({ name }: { name: string }) {
  return (
    <div aria-hidden dir="ltr" className="absolute inset-x-0 top-[4%] -z-10 overflow-hidden select-none">
      <div className="ghost-name flex w-max font-display leading-none font-extrabold uppercase">
        {[0, 1].map((k) => (
          <span key={k} className="flex shrink-0">
            {[0, 1].map((i) => (
              <span key={i} className="pe-[0.35em] whitespace-nowrap">
                {name}
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}

/** The figures worth showing off: what the owner filled in, then the best price. */
export async function HeroStats({ site, packages }: { site: PublicSite; packages: Plan[] }) {
  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  const perMonth = (p: Plan) => (p.price as number) / (planMonths(p) as number);
  const best = packages.filter((p) => p.price !== null).sort((a, b) => perMonth(a) - perMonth(b))[0];
  const { machines, area, since } = site.facts;
  const unit = formatDhIn(locale, 0).split("\u00a0").pop();
  const stats = [
    ...(machines ? [{ value: machines, label: t("site.public.pro.statMachines") }] : []),
    ...(area ? [{ value: area, unit: t("site.public.pro.m2"), label: t("site.public.pro.statArea") }] : []),
    ...(since ? [{ value: since, plain: true, label: t("site.public.pro.statSince") }] : []),
    ...(best ? [{ value: Math.round(perMonth(best) / 100), unit, label: t("site.public.pro.statBest", { plan: packageName(t, best) }) }] : []),
    ...(site.separateHalls ? [{ value: 2, label: t("site.public.pro.statHalls") }] : []),
  ].slice(0, 4) as { value: number; unit?: string; plain?: boolean; label: string }[];
  return (
    <dl className="grid grid-cols-2 items-start gap-x-6 gap-y-7 max-sm:w-full sm:flex sm:flex-wrap sm:gap-x-14">
      {stats.map((s) => (
        <div key={s.label} className="flex flex-col-reverse justify-end gap-2">
          <dt className="max-w-44 text-sm text-white/80">{s.label}</dt>
          <dd className="flex items-baseline gap-2 font-display text-6xl leading-[0.85] font-extrabold tabular sm:text-8xl">
            <span className="num-fire num-dark">
              <CountUp value={s.value} plain={s.plain} />
            </span>
            {s.unit ? <span className="text-xl font-bold sm:text-3xl">{s.unit}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export async function ActivityCards({ site, card, url }: { site: PublicSite; card: string; url: PhotoUrl }) {
  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  const formatDh = (cents: number) => formatDhIn(locale, cents);
  return (
    <div className={cn("grid gap-3 sm:grid-cols-2 sm:gap-4", site.activities.length > 2 && "lg:grid-cols-3")}>
      {site.activities.map((a) => {
        const photo = firstPhoto(site, ACTIVITY_ZONE[a]);
        const price = monthlyPrice(site, a);
        return (
          <div key={a} className={cn(tile, photo ? "aspect-[4/3]" : "min-h-56", card)}>
            {photo ? (
              <OwnPhoto src={url(photo.id)} />
            ) : (
              <>
                <Tint />
                <ActivityIcon id={a} className="absolute -end-6 -top-6 -z-10 size-40 text-white/15" />
              </>
            )}
            {photo ? <Shade /> : null}
            <div className="mt-auto grid gap-1 p-5 sm:p-7">
              <h3 className="font-display text-3xl leading-tight font-extrabold sm:text-4xl">{a === "kickboxing_mma" ? t("site.photos.zones.kickboxing") : t(`activities.${a}`)}</h3>
              {price !== null ? <p className="text-white/85">{t("site.public.pro.pricePerMonth", { price: formatDh(price) })}</p> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** One hall for men, one for women. */
export async function Halls({ site, card, url }: { site: PublicSite; card: string; url: PhotoUrl }) {
  const t = await getTranslations();
  const halls = [
    { zone: "hall_men", Icon: MarsIcon, desc: t("site.public.pro.hallMenDesc") },
    { zone: "hall_women", Icon: VenusIcon, desc: t("site.public.pro.hallWomenDesc") },
  ] as const;
  return (
    <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
      {halls.map(({ zone, Icon, desc }) => {
        const photo = firstPhoto(site, zone);
        return (
          <div key={zone} className={cn(tile, photo ? "aspect-[4/3]" : "min-h-56", card)}>
            {photo ? <OwnPhoto src={url(photo.id)} /> : <Tint />}
            {photo ? <Shade /> : <Icon aria-hidden className="absolute -end-5 -top-5 -z-10 size-44 text-white/15" />}
            <div className="mt-auto grid gap-1 p-5 sm:p-7">
              <h3 className="font-display text-3xl leading-tight font-extrabold sm:text-4xl">{t(`site.photos.zones.${zone}`)}</h3>
              <p className="text-white/85">{desc}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export const machinePhotos = (site: PublicSite) => MACHINE_ZONES.flatMap((z) => site.photos.filter((p) => p.zone === z)).sort((a, b) => Number(b.rare) - Number(a.rare));

/** The star of the page: the machines, found by touching the muscle they train. */
export async function Machines({ site, card, chip, titleClass, url }: { site: PublicSite; card: string; chip: string; titleClass: string; url: PhotoUrl }) {
  const t = await getTranslations();
  const photos = machinePhotos(site);
  const intro = (
    <>
      <p className="mb-3 inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-white/75 uppercase">
        <span className="h-px w-6 bg-current" />
        {t("site.public.pro.machinesKicker")}
      </p>
      <h2 className={cn("max-w-4xl font-display leading-[0.95] font-extrabold tracking-tight", titleClass)}>
        {site.facts.rare ? (site.city ? t("site.public.pro.rareTitleCity", { city: site.city }) : t("site.public.pro.rareTitle")) : t("site.public.pro.machinesTitle")}
      </h2>
      {site.facts.rare ? <p className="mt-5 max-w-2xl text-lg text-white/75">{t("site.public.pro.rareText", { gym: site.name })}</p> : null}
    </>
  );
  return (
    <section id="machines" className="relative isolate scroll-mt-16 overflow-hidden border-b bg-neutral-950 text-white">
      <div aria-hidden className="backdrop-glow absolute inset-0 -z-10 opacity-35" />
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        {photos.length ? (
          <>
            <div className="reveal mb-12">{intro}</div>
            <MachineExplorer
              machines={photos.map((p) => ({ id: p.id, zone: p.zone, src: url(p.id), name: p.label ? t(`site.photos.machines.${p.label}`) : t(`site.photos.zones.${p.zone}`), model: p.model, rare: p.rare }))}
              card={card}
              chip={chip}
            />
          </>
        ) : (
          <div className="grid items-center gap-10 lg:grid-cols-[1fr_340px]">
            <div className="reveal">{intro}</div>
            <BodyMap className="mx-auto h-72 w-full max-w-xs sm:h-96" />
          </div>
        )}
      </div>
    </section>
  );
}

/** 1, 3, 6 months and 1 year side by side with what they save; the day pass stays discreet. */
export async function Packages({ site, packages, dayPass, shape, wa }: { site: PublicSite; packages: Plan[]; dayPass: Plan | null; shape: Shape; wa: (plan: string) => string | null }) {
  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  const formatDh = (cents: number) => formatDhIn(locale, cents);
  const savings = new Map(packages.map((p) => [p.id, planSaving(p, site.plans)]));
  const best = Math.max(0, ...[...savings.values()].map((v) => v ?? 0));
  const link = (p: Plan) => {
    const href = wa(packageName(t, p));
    return href ? { href, target: "_blank", rel: "noopener noreferrer" } : { href: "#contact" };
  };
  return (
    <div className="space-y-4">
      <div className={cn("grid gap-4 sm:grid-cols-2", packages.length === 3 && "lg:grid-cols-3", packages.length === 4 && "lg:grid-cols-4")}>
        {packages.map((p) => {
          const months = planMonths(p) as number;
          const saving = savings.get(p.id) ?? null;
          const top = saving !== null && saving === best;
          return (
            <article key={p.id} className={cn("reveal flex flex-col border bg-card p-6 shadow-xs", shape.card, top && "relative isolate overflow-hidden border-primary bg-neutral-950 text-white ring-1 ring-primary")}>
              {top ? <div aria-hidden className="backdrop-glow absolute inset-0 -z-10 opacity-50" /> : null}
              <div className="flex min-h-7 items-start justify-between gap-2">
                <h3 className="text-xl font-semibold">{packageName(t, p)}</h3>
                {saving ? <span className={cn("shrink-0 bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground", shape.chip)}>{t("site.public.pro.save", { amount: formatDh(saving) })}</span> : null}
              </div>
              <p className="mt-6">
                {p.price === null ? <span className="text-2xl font-semibold">{t("site.public.priceOnRequest")}</span> : <BigPrice cents={p.price} locale={locale} className={cn("leading-[0.85]", top ? "num-on-dark text-7xl xl:text-8xl" : "text-7xl")} />}
              </p>
              {p.price !== null && months > 1 ? <p className={cn("mt-3 text-sm", top ? "text-white/80" : "text-muted-foreground")}>{t("site.public.pro.perMonth", { price: formatDh(Math.round(p.price / months / 100) * 100) })}</p> : null}
              <p className={cn("mt-4 inline-flex w-fit items-center gap-1 px-2 py-1 text-xs", shape.chip, top ? "bg-white/15" : "bg-muted")}>
                <RepeatIcon className="size-3" />
                {t("subs.unlimited")}
              </p>
              <div className="mt-auto pt-6">
                <a {...link(p)} className={buttonVariants({ variant: top ? "default" : "outline", className: cn("h-11 w-full", shape.btn) })}>
                  {t("site.public.planCta")}
                </a>
              </div>
            </article>
          );
        })}
      </div>
      {dayPass ? (
        <p className={cn("reveal flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border border-dashed px-5 py-3 text-sm text-muted-foreground", shape.card)}>
          <span>{t("site.public.pro.dayPass")}</span>
          <span className="font-semibold text-foreground tabular">{dayPass.price === null ? t("site.public.priceOnRequest") : formatDh(dayPass.price)}</span>
        </p>
      ) : null}
    </div>
  );
}

export function AboutPhoto({ src, card }: { src: string; card: string }) {
  return (
    <div className={cn("reveal relative isolate aspect-[4/3] overflow-hidden", card)}>
      <OwnPhoto src={src} />
    </div>
  );
}

export async function Timetable({ site, card }: { site: PublicSite; card: string }) {
  const [t, f, locale] = await Promise.all([getTranslations(), getFormatter(), getLocale()]);
  const classes = site.classes;
  // Class names are written in the language of the gym; elsewhere the activity says the same.
  const name = (c: PublicSite["classes"][number]) => (c.activity && baseLocale(locale) !== site.locale ? t(`activities.${c.activity}`) : c.name);
  const days = [1, 2, 3, 4, 5, 6, 7].map((d) => ({ d, list: classes.filter((c) => c.weekday === d) })).filter((x) => x.list.length);
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {days.map(({ d, list }) => (
        <div key={d} className={cn("reveal border bg-card p-5", card)}>
          {/* 1 January 2024 was a Monday. */}
          <h3 className="mb-3 font-semibold capitalize">{f.dateTime(new Date(Date.UTC(2024, 0, d, 12)), { weekday: "long", timeZone: "UTC" })}</h3>
          <ul className="grid gap-3">
            {list.map((c) => (
              <li key={c.id} className="flex items-start gap-3 text-sm">
                <bdi dir="ltr" className="font-semibold text-primary tabular">
                  {c.startTime}
                </bdi>
                <span>
                  {name(c)}
                  <span className="block text-xs text-muted-foreground">{t("site.public.pro.minutes", { n: c.durationMin })}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
