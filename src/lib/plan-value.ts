/**
 * What a plan is really worth: saving against paying monthly, and the standard
 * packages (1, 3, 6 months, 1 year, day pass). Used by the public page of a gym.
 */
import { ACTIVITY_IDS, type ActivityId } from "./activities";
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

/** The four packages gyms sell, in months. */
export const PACKAGE_MONTHS = [1, 3, 6, 12] as const;

/**
 * What the public page sells: one unlimited plan per standard length (1, 3, 6 months, 1 year) of the
 * activity that covers most of them, and its day pass. Lengths the gym does not sell are left out.
 */
export function standardPackages<P extends ValuePlan>(plans: readonly P[]): { packages: P[]; dayPass: P | null } {
  const cheapest = (list: P[]) => list.reduce<P | null>((a, b) => (!a || (b.price ?? Infinity) < (a.price ?? Infinity) ? b : a), null);
  let best: { activity: ActivityId | null; packages: P[] } | null = null;
  for (const activity of [null, ...ACTIVITY_IDS]) {
    const own = plans.filter((p) => p.activity === activity && !p.sessionsLimit && openAllDay(p));
    const packages = PACKAGE_MONTHS.flatMap((m) => cheapest(own.filter((p) => p.durationUnit !== "week" && planMonths(p) === m)) ?? []);
    if (packages.length > (best?.packages.length ?? 0)) best = { activity, packages };
  }
  if (!best) return { packages: [], dayPass: null };
  const { activity, packages } = best;
  const dayPass = cheapest(plans.filter((p) => p.activity === activity && p.durationUnit === "day" && p.durationValue === 1 && (p.sessionsLimit ?? 1) === 1));
  return { packages, dayPass };
}
