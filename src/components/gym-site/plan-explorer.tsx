"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckIcon, ClockIcon, MinusIcon, PlusIcon, RepeatIcon, SparklesIcon } from "lucide-react";
import { ActivityIcon } from "@/components/activities/activity-icon";
import { buttonVariants } from "@/components/ui/button";
import { ACTIVITY_IDS, type ActivityId } from "@/lib/activities";
import { formatDh } from "@/lib/money";
import { cheapestPlan, planMonths, planSaving, type ValuePlan } from "@/lib/plan-value";
import { cn } from "@/lib/utils";

export type SitePlan = ValuePlan & { name: string; description: string | null; wa: string | null };
type Key = ActivityId | "general";
const keyOf = (p: SitePlan): Key => p.activity ?? "general";
/** Whole dirhams: these figures are for comparing, not for paying. */
const round = (cents: number) => formatDh(Math.round(cents / 100) * 100);
const PERIODS = [1, 3, 6, 12];

export type Shape = { card: string; btn: string; chip: string };

export function PlanExplorer({ plans, shape }: { plans: SitePlan[]; shape: Shape }) {
  const t = useTranslations();
  const keys = (["general", ...ACTIVITY_IDS] as const).filter((k) => plans.some((p) => keyOf(p) === k));
  const [tab, setTab] = useState<Key>(keys[0]);
  const active = keys.includes(tab) ? tab : keys[0];

  // The activity cards higher up link to #formules-<activity>.
  useEffect(() => {
    const read = () => {
      const k = /^#formules-(.+)$/.exec(window.location.hash)?.[1];
      if (!k) return;
      setTab(k as Key);
      document.getElementById("formules")?.scrollIntoView();
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  const label = (k: Key) => t(`activities.${k}`);
  const shown = plans.filter((p) => keyOf(p) === active);
  const savings = new Map(shown.map((p) => [p.id, planSaving(p, plans)]));
  const best = Math.max(0, ...[...savings.values()].map((v) => v ?? 0));
  const priced = plans.some((p) => p.price !== null);

  return (
    <div className="space-y-8">
      {keys.length > 1 ? (
        <div role="tablist" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={k === active}
              aria-controls="plan-panel"
              onClick={() => setTab(k)}
              className={cn(
                "inline-flex h-11 shrink-0 items-center gap-2 border px-4 text-sm font-medium transition-colors",
                shape.chip,
                k === active ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <ActivityIcon id={k === "general" ? null : k} className="size-4" />
              {label(k)}
            </button>
          ))}
        </div>
      ) : null}

      <div id="plan-panel" role="tabpanel" className={cn("grid gap-4 sm:grid-cols-2", shown.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
        {shown.map((p) => {
          const months = planMonths(p);
          const saving = savings.get(p.id) ?? null;
          const top = saving !== null && saving === best;
          return (
            <article key={p.id} className={cn("pop-card flex flex-col border bg-card p-6 shadow-xs", shape.card, top && "border-primary ring-1 ring-primary")}>
              {saving ? (
                <p className={cn("mb-3 w-fit bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground", shape.chip)} title={t("site.public.pro.saveHint")}>
                  {t("site.public.pro.save", { amount: round(saving) })}
                </p>
              ) : null}
              <h3 className="text-lg font-semibold">{p.name}</h3>
              <p className="text-sm text-muted-foreground">{t(`plans.durationLabel.${p.durationUnit}`, { n: p.durationValue })}</p>
              <p className="mt-5 font-display text-5xl font-extrabold tracking-tight tabular">
                {p.price === null ? <span className="text-2xl text-muted-foreground">{t("site.public.priceOnRequest")}</span> : formatDh(p.price)}
              </p>
              {p.price !== null && ((p.sessionsLimit ?? 0) > 1 || (months ?? 0) > 1) ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  {p.sessionsLimit ? t("site.public.pro.perSession", { price: round(p.price / p.sessionsLimit) }) : t("site.public.pro.perMonth", { price: round(p.price / (months as number)) })}
                </p>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                <span className={cn("inline-flex items-center gap-1 bg-muted px-2 py-1", shape.chip)}>
                  <RepeatIcon className="size-3" />
                  {p.sessionsLimit ? t("plans.sessionsN", { n: p.sessionsLimit }) : t("subs.unlimited")}
                </span>
                {p.accessFrom && p.accessTo ? (
                  <span className={cn("inline-flex items-center gap-1 bg-muted px-2 py-1", shape.chip)}>
                    <ClockIcon className="size-3" />
                    {p.accessFrom} – {p.accessTo}
                  </span>
                ) : null}
              </div>
              {p.description ? <p className="mt-4 text-sm text-muted-foreground">{p.description}</p> : null}
              <div className="mt-auto pt-6">
                <a
                  href={p.wa ?? "#contact"}
                  {...(p.wa ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className={buttonVariants({ variant: top ? "default" : "outline", className: cn("h-11 w-full", shape.btn) })}
                >
                  {t("site.public.planCta")}
                </a>
              </div>
            </article>
          );
        })}
      </div>

      {priced ? <Finder plans={plans} keys={keys} activity={active} onActivity={setTab} label={label} shape={shape} /> : null}
    </div>
  );
}

function Finder({ plans, keys, activity, onActivity, label, shape }: { plans: SitePlan[]; keys: Key[]; activity: Key; onActivity: (k: Key) => void; label: (k: Key) => string; shape: Shape }) {
  const t = useTranslations();
  const [perWeek, setPerWeek] = useState(3);
  const [months, setMonths] = useState(3);
  const pick = cheapestPlan(plans, { activity: activity === "general" ? null : activity, perWeek, months });
  const step = "grid size-11 place-items-center rounded-full border border-white/25 transition-colors hover:bg-white/10 disabled:opacity-40";
  return (
    <div className={cn("relative isolate grid overflow-hidden bg-sidebar text-white lg:grid-cols-[1.1fr_0.9fr]", shape.card)}>
      <div aria-hidden className="backdrop-glow absolute inset-0 -z-10 opacity-60" />
      <div className="space-y-6 p-6 sm:p-9">
        <h3 className="flex items-start gap-3 font-display text-2xl leading-tight font-extrabold sm:text-3xl">
          <SparklesIcon className="mt-1 size-6 shrink-0" />
          {t("site.public.pro.finderTitle")}
        </h3>
        {keys.length > 1 ? (
          <label className="grid gap-2 text-sm text-white/80">
            {t("site.public.pro.finderActivity")}
            <select
              value={activity}
              onChange={(e) => onActivity(e.target.value as Key)}
              className={cn("h-12 w-full border border-white/25 bg-black/40 px-3 text-base text-white [&>option]:bg-neutral-900", shape.btn || "rounded-lg")}
            >
              {keys.map((k) => (
                <option key={k} value={k}>
                  {label(k)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-sm text-white/80">{t("site.public.pro.finderPerWeek")}</p>
            <div className="flex items-center gap-4">
              <button type="button" className={step} aria-label="-1" disabled={perWeek <= 1} onClick={() => setPerWeek(perWeek - 1)}>
                <MinusIcon className="size-4" />
              </button>
              <output className="w-8 text-center font-display text-4xl font-extrabold tabular">{perWeek}</output>
              <button type="button" className={step} aria-label="+1" disabled={perWeek >= 7} onClick={() => setPerWeek(perWeek + 1)}>
                <PlusIcon className="size-4" />
              </button>
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm text-white/80">{t("site.public.pro.finderMonths")}</p>
            <div className="flex flex-wrap gap-2">
              {PERIODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={m === months}
                  onClick={() => setMonths(m)}
                  className={cn("h-11 border px-3 text-sm font-medium transition-colors", shape.chip, m === months ? "border-white bg-white text-black" : "border-white/25 hover:bg-white/10")}
                >
                  {m === 12 ? t("plans.durationLabel.year", { n: 1 }) : t("plans.durationLabel.month", { n: m })}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div aria-live="polite" className="flex flex-col justify-center gap-4 bg-black/35 p-6 sm:p-9">
        {pick ? (
          <>
            <p className="inline-flex items-center gap-2 text-sm text-white/80">
              <CheckIcon className="size-4" />
              {t("site.public.pro.finderResult")}
            </p>
            <div>
              <p className="text-xl font-semibold">{pick.plan.name}</p>
              {pick.units > 1 ? <p className="text-sm text-white/70">{t("site.public.pro.finderUnits", { n: pick.units })}</p> : null}
            </div>
            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-xs text-white/70">{t("site.public.pro.finderTotal")}</dt>
                <dd className="font-display text-3xl font-extrabold tabular sm:text-4xl">{formatDh(pick.total)}</dd>
              </div>
              <div>
                <dt className="text-xs text-white/70">{t("site.public.pro.finderPerVisit")}</dt>
                <dd className="font-display text-3xl font-extrabold tabular sm:text-4xl">{round(pick.perVisit)}</dd>
              </div>
            </dl>
            <a href={pick.plan.wa ?? "#contact"} {...(pick.plan.wa ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={buttonVariants({ size: "lg", className: cn("h-12 text-base", shape.btn) })}>
              {t("site.public.planCta")}
            </a>
          </>
        ) : null}
        <p className="text-xs text-white/60">{t("site.public.pro.finderNote")}</p>
      </div>
    </div>
  );
}
