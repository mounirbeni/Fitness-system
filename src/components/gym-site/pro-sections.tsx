import Image, { type StaticImageData } from "next/image";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowRightIcon } from "lucide-react";
import athletePhoto from "@/assets/photos/athlete.jpg";
import heroPhoto from "@/assets/photos/athlete-wide.jpg";
import classPhoto from "@/assets/photos/class.jpg";
import coachPhoto from "@/assets/photos/coach.jpg";
import dumbbellsPhoto from "@/assets/photos/dumbbells.jpg";
import friendsPhoto from "@/assets/photos/friends.jpg";
import { ActivityIcon } from "@/components/activities/activity-icon";
import type { ActivityId } from "@/lib/activities";
import { formatDh } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { PublicSite } from "@/server/queries/site";

export { classPhoto as shareImage };

const PHOTOS: Partial<Record<ActivityId, StaticImageData>> = { bodybuilding: coachPhoto, fitness: friendsPhoto, crossfit: classPhoto, boxing: athletePhoto };

/** Photo behind the hero: slow camera move, darkened under the text. Mirrored for right-to-left. */
export function HeroPhoto() {
  return (
    <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden bg-neutral-950">
      <div className="absolute inset-x-0 top-0 h-[58%] sm:h-full rtl:-scale-x-100">
        <Image src={heroPhoto} alt="" fill preload fetchPriority="high" quality={90} sizes="100vw" className="hero-zoom object-cover object-[78%_30%] sm:object-right" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-black from-42% via-black/50 via-62% to-black/10 sm:hidden" />
      <div className="absolute inset-0 hidden bg-gradient-to-r from-black via-black/60 to-transparent sm:block rtl:bg-gradient-to-l" />
      <div className="absolute inset-0 bg-primary opacity-25 mix-blend-soft-light" />
      <div className="horizon absolute inset-x-[-20%] bottom-0 h-[35%] opacity-50" />
    </div>
  );
}

/** Three figures taken from the gym's own data. */
export async function HeroStats({ site }: { site: PublicSite }) {
  const t = await getTranslations();
  const prices = site.plans.flatMap((p) => (p.price === null ? [] : [p.price]));
  const stats = [
    ...(site.activities.length > 1 ? [[String(site.activities.length), t("site.public.pro.statActivities")]] : []),
    ...(site.plans.length > 1 ? [[String(site.plans.length), t("site.public.pro.statPlans")]] : []),
    ...(prices.length ? [[formatDh(Math.min(...prices)), t("site.public.pro.statFrom")]] : []),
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

export async function ActivityCards({ site, card }: { site: PublicSite; card: string }) {
  const t = await getTranslations();
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
      {site.activities.map((a) => {
        const plans = site.plans.filter((p) => p.activity === a);
        const prices = plans.flatMap((p) => (p.price === null ? [] : [p.price]));
        const photo = PHOTOS[a];
        const inner = (
          <>
            {photo ? (
              <Image src={photo} alt="" fill sizes="(min-width: 1024px) 380px, 50vw" className="-z-20 object-cover object-top transition-transform duration-700 group-hover:scale-105" />
            ) : (
              <>
                <span aria-hidden className="absolute inset-0 -z-20 bg-gradient-to-br from-primary to-[color-mix(in_oklch,var(--primary)_45%,black)]" />
                <ActivityIcon id={a} className="absolute -end-6 -top-6 -z-10 size-40 text-white/15 transition-transform duration-700 group-hover:scale-110" />
              </>
            )}
            <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
            <span className="mt-auto grid gap-1 p-4 sm:p-5">
              <span className="font-display text-xl leading-tight font-extrabold sm:text-3xl">{t(`activities.${a}`)}</span>
              {prices.length ? <span className="text-sm text-white/85">{t("site.public.pro.fromPrice", { price: formatDh(Math.min(...prices)) })}</span> : null}
              {plans.length ? (
                <span className="mt-1 hidden items-center gap-1.5 text-sm font-medium sm:inline-flex">
                  {t("site.public.pro.seePlans")}
                  <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                </span>
              ) : null}
            </span>
          </>
        );
        const box = cn("reveal group relative isolate flex aspect-[4/5] overflow-hidden bg-neutral-900 text-white sm:aspect-[4/3]", card);
        return plans.length ? (
          <a key={a} href={`#formules-${a}`} className={box}>
            {inner}
          </a>
        ) : (
          <div key={a} className={box}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}

export function AboutPhoto({ card }: { card: string }) {
  return (
    <div className={cn("reveal relative aspect-[4/3] overflow-hidden", card)}>
      <Image src={dumbbellsPhoto} alt="" fill sizes="(min-width: 1024px) 560px, 100vw" className="object-cover object-right" />
    </div>
  );
}

export async function Timetable({ classes, card }: { classes: PublicSite["classes"]; card: string }) {
  const [t, f] = await Promise.all([getTranslations(), getFormatter()]);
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
                  {c.name}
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
