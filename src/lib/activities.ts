/**
 * Activity catalogue. Each gym picks the activities it offers (gym.activities)
 * and each plan can belong to one of them (plan.activity, null = general access).
 * Labels live in messages/*.json under `activities.<id>`.
 */
import type { DurationUnit } from "@/db/schema/app";

export const ACTIVITY_IDS = [
  "bodybuilding",
  "fitness",
  "crossfit",
  "boxing",
  "kickboxing_mma",
  "martial_arts",
  "yoga",
  "pilates",
  "dance",
  "cycling",
  "swimming",
  "kids",
] as const;
export type ActivityId = (typeof ACTIVITY_IDS)[number];

export const isActivity = (v: unknown): v is ActivityId => typeof v === "string" && (ACTIVITY_IDS as readonly string[]).includes(v);

/** Keeps known ids only, in catalogue order, without duplicates. */
export function normalizeActivities(values: readonly unknown[]): ActivityId[] {
  const set = new Set(values.filter(isActivity));
  return ACTIVITY_IDS.filter((id) => set.has(id));
}

type Starter = {
  name: { fr: string; en: string; ar: string };
  durationValue: number;
  durationUnit: DurationUnit;
  /** centimes */
  price: number;
  sessionsLimit?: number;
};

const s = (fr: string, en: string, ar: string, durationValue: number, durationUnit: DurationUnit, priceDh: number, sessionsLimit?: number): Starter => ({
  name: { fr, en, ar },
  durationValue,
  durationUnit,
  price: priceDh * 100,
  sessionsLimit,
});

/** Suggested plans created at onboarding — every price is editable afterwards. */
export const STARTER_PLANS: Record<ActivityId, Starter[]> = {
  bodybuilding: [
    s("Musculation — Séance", "Gym — Day pass", "كمال أجسام — حصة واحدة", 1, "day", 30, 1),
    s("Musculation — Mensuel", "Gym — Monthly", "كمال أجسام — شهري", 1, "month", 250),
    s("Musculation — Trimestriel", "Gym — Quarterly", "كمال أجسام — ثلاثة أشهر", 3, "month", 650),
    s("Musculation — Annuel", "Gym — Yearly", "كمال أجسام — سنوي", 1, "year", 2200),
  ],
  fitness: [s("Fitness — Mensuel", "Fitness — Monthly", "لياقة — شهري", 1, "month", 300), s("Fitness — 10 séances", "Fitness — 10 sessions", "لياقة — 10 حصص", 2, "month", 250, 10)],
  crossfit: [s("CrossFit — Mensuel illimité", "CrossFit — Unlimited monthly", "كروس فيت — شهري غير محدود", 1, "month", 500), s("CrossFit — 8 séances / mois", "CrossFit — 8 sessions / month", "كروس فيت — 8 حصص في الشهر", 1, "month", 350, 8)],
  boxing: [s("Boxe — Mensuel", "Boxing — Monthly", "ملاكمة — شهري", 1, "month", 300), s("Boxe — 8 séances / mois", "Boxing — 8 sessions / month", "ملاكمة — 8 حصص في الشهر", 1, "month", 200, 8)],
  kickboxing_mma: [s("Kickboxing / MMA — Mensuel", "Kickboxing / MMA — Monthly", "كيك بوكسينغ / MMA — شهري", 1, "month", 350)],
  martial_arts: [s("Arts martiaux — Mensuel (12 cours)", "Martial arts — Monthly (12 classes)", "فنون قتال — شهري (12 حصة)", 1, "month", 250, 12)],
  yoga: [s("Yoga — 10 séances", "Yoga — 10 sessions", "يوغا — 10 حصص", 2, "month", 400, 10), s("Yoga — Mensuel", "Yoga — Monthly", "يوغا — شهري", 1, "month", 350)],
  pilates: [s("Pilates — 10 séances", "Pilates — 10 sessions", "بيلاتس — 10 حصص", 2, "month", 450, 10)],
  dance: [s("Zumba / Danse — Séance", "Zumba / Dance — Drop-in", "زومبا / رقص — حصة واحدة", 1, "day", 40, 1), s("Zumba / Danse — Mensuel", "Zumba / Dance — Monthly", "زومبا / رقص — شهري", 1, "month", 200)],
  cycling: [s("Spinning — 10 séances", "Spinning — 10 sessions", "دراجات — 10 حصص", 2, "month", 250, 10)],
  swimming: [s("Natation — Séance", "Swimming — Single entry", "سباحة — دخول واحد", 1, "day", 50, 1), s("Natation — Mensuel", "Swimming — Monthly", "سباحة — شهري", 1, "month", 350)],
  kids: [s("Enfants — Mensuel", "Kids — Monthly", "أطفال — شهري", 1, "month", 200, 8)],
};

export function starterPlansFor(activities: readonly ActivityId[], locale: string) {
  const lang = locale === "en" || locale === "ar" ? locale : "fr";
  return normalizeActivities(activities).flatMap((a) =>
    STARTER_PLANS[a].map((p) => ({
      activity: a,
      name: p.name[lang],
      durationValue: p.durationValue,
      durationUnit: p.durationUnit,
      price: p.price,
      sessionsLimit: p.sessionsLimit ?? null,
    })),
  );
}

/** Plans grouped by activity (general access first), in catalogue order. */
export function groupPlansByActivity<T extends { activity?: ActivityId | null }>(plans: readonly T[]) {
  const keys: (ActivityId | null)[] = [null, ...ACTIVITY_IDS];
  return keys
    .map((key) => ({ key, plans: plans.filter((p) => (p.activity ?? null) === key) }))
    .filter((g) => g.plans.length > 0);
}
