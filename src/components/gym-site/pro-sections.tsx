import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { MarsIcon, RepeatIcon, VenusIcon } from "lucide-react";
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

/** Figures taken from the gym's own data. */
export async function HeroStats({ site, packages }: { site: PublicSite; packages: Plan[] }) {
  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  const formatDh = (cents: number) => formatDhIn(locale, cents);
  const monthly = packages.find((p) => planMonths(p) === 1)?.price;
  const machines = site.photos.filter((p) => (MACHINE_ZONES as readonly string[]).includes(p.zone)).length;
  const stats = [
    ...(monthly ? [[formatDh(monthly), t("site.public.pro.statMonth")]] : []),
    ...(site.separateHalls ? [["2", t("site.public.pro.statHalls")]] : []),
    ...(site.activities.length > 1 ? [[String(site.activities.length), t("site.public.pro.statActivities")]] : []),
    ...(machines > 5 ? [[String(machines), t("site.public.pro.statMachines")]] : []),
  ];
  if (stats.length < 2) return null;
  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-4">
      {stats.map(([n, l]) => (
        <div key={l} className="flex flex-col-reverse">
          <dt className="text-sm text-white/75">{l}</dt>
          <dd className="font-display text-3xl font-extrabold tabular sm:text-4xl">{n}</dd>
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

export const machinePhotos = (site: PublicSite) => MACHINE_ZONES.flatMap((z) => site.photos.filter((p) => p.zone === z));

/** The machines, grouped by what they train. */
export async function Machines({ site, card, chip, url }: { site: PublicSite; card: string; chip: string; url: PhotoUrl }) {
  const t = await getTranslations();
  const zone = (z: PhotoZone) => t(`site.photos.zones.${z}`);
  const name = (p: PublicSite["photos"][number]) => (p.label ? t(`site.photos.machines.${p.label}`) : zone(p.zone));
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
      {machinePhotos(site).map((p) => (
        <figure key={p.id} className={cn(tile, "aspect-[4/5] sm:aspect-[4/3]", card)}>
          <OwnPhoto src={url(p.id)} alt={name(p)} />
          <Shade />
          <figcaption className="mt-auto grid justify-items-start gap-2 p-4 sm:p-5">
            {p.label ? <span className={cn("bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground", chip)}>{zone(p.zone)}</span> : null}
            <span className="font-display text-xl leading-tight font-extrabold sm:text-2xl">
              {name(p)}
            </span>
          </figcaption>
        </figure>
      ))}
    </div>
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
            <article key={p.id} className={cn("reveal flex flex-col border bg-card p-6 shadow-xs", shape.card, top && "border-primary ring-1 ring-primary")}>
              <div className="flex min-h-7 items-start justify-between gap-2">
                <h3 className="text-xl font-semibold">{packageName(t, p)}</h3>
                {saving ? <span className={cn("shrink-0 bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground", shape.chip)}>{t("site.public.pro.save", { amount: formatDh(saving) })}</span> : null}
              </div>
              <p className="mt-5 font-display text-5xl font-extrabold tracking-tight tabular">
                {p.price === null ? <span className="text-2xl text-muted-foreground">{t("site.public.priceOnRequest")}</span> : formatDh(p.price)}
              </p>
              {p.price !== null && months > 1 ? <p className="mt-1 text-sm text-muted-foreground">{t("site.public.pro.perMonth", { price: formatDh(Math.round(p.price / months / 100) * 100) })}</p> : null}
              <p className={cn("mt-4 inline-flex w-fit items-center gap-1 bg-muted px-2 py-1 text-xs", shape.chip)}>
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
