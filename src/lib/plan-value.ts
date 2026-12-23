/**
 * What a plan is really worth: cost per month, saving against paying monthly, and the
 * cheapest way to train a given number of times. Used by the public page of a gym.
 */
import type { ActivityId } from "./activities";
import type { DurationUnit } from "@/db/schema/app";

export type ValuePlan = {
  id: string;
  activity: ActivityId | null;
  durationValue: number;
  durationUnit: DurationUnit;
  /** centimes; null when the gym hides its prices */
  price: number | null;
  sessionsLimit: number | null;
  accessFrom: string | null;
  accessTo: string | null;
};

/** Length in months, counting four weeks to a month. null for day passes. */
export function planMonths(p: Pick<ValuePlan, "durationValue" | "durationUnit">): number | null {
  if (p.durationUnit === "month") return p.durationValue;
  if (p.durationUnit === "year") return p.durationValue * 12;
  if (p.durationUnit === "week") return p.durationValue / 4;
  return null;
}

const openAllDay = (p: ValuePlan) => !p.accessFrom && !p.accessTo;

/** Saving on a longer unlimited plan compared with buying the one-month plan of the same activity each month. */
export function planSaving(p: ValuePlan, all: readonly ValuePlan[]): number | null {
  const months = planMonths(p);
  if (p.price === null || p.sessionsLimit || !months || months <= 1 || !openAllDay(p)) return null;
  const monthly = all.filter((o) => o.activity === p.activity && o.price !== null && !o.sessionsLimit && openAllDay(o) && planMonths(o) === 1).map((o) => o.price as number);
  if (!monthly.length) return null;
  const saving = Math.min(...monthly) * months - p.price;
  return saving > 0 ? saving : null;
}

export type Choice<P> = { plan: P; units: number; total: number; perVisit: number };

/** Cheapest plan, bought as many times as needed, for `perWeek` visits a week during `months`. */
export function cheapestPlan<P extends ValuePlan>(plans: readonly P[], want: { activity: ActivityId | null; perWeek: number; months: number }): Choice<P> | null {
  const visits = want.perWeek * 4 * want.months;
  let best: Choice<P> | null = null;
  for (const plan of plans) {
    if (plan.price === null || plan.activity !== want.activity) continue;
    const months = planMonths(plan);
    // A day pass without a session limit is still one visit.
    const perUnit = plan.sessionsLimit ?? (months === null ? plan.durationValue : Infinity);
    const units = Math.max(months === null ? 1 : Math.ceil(want.months / months), Math.ceil(visits / perUnit));
    const total = units * plan.price;
    if (!best || total < best.total || (total === best.total && units < best.units)) best = { plan, units, total, perVisit: total / visits };
  }
  return best;
}
