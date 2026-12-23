"use server";

import { DEFAULT_GYM_THEME, GYM_THEME_IDS } from "@/lib/themes";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { gym, plan, staffMember } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { ACTIVE_GYM_COOKIE, getMyGyms, requireGym } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { slugify } from "@/lib/slug";
import { randomToken } from "@/lib/tokens";
import { activitiesField, optionalEmail, optionalPhone, optionalText, requiredText } from "@/lib/validation";
import { starterPlansFor } from "@/lib/activities";
import { getLocale } from "next-intl/server";
import { LOCALES, baseLocale } from "@/i18n/config";
import { AppError } from "@/lib/errors";

const TRIAL_DAYS = 14;
const MAX_GYMS_PER_USER = 5;

const createGymSchema = z.object({
  name: requiredText(80),
  city: optionalText(80),
  phone: optionalPhone,
  theme: z.enum(GYM_THEME_IDS).default(DEFAULT_GYM_THEME),
  activities: activitiesField,
  starterPlans: z
    .string()
    .optional()
    .transform((v) => v === "on" || v === "true"),
});

async function setActiveGym(gymId: string) {
  (await cookies()).set(ACTIVE_GYM_COOKIE, gymId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function createGymAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const res = await runAction(createGymSchema, formData, async (d) => {
    const mine = await getMyGyms(user.id);
    if (mine.filter((m) => m.role === "owner").length >= MAX_GYMS_PER_USER) throw new AppError("gym_limit");

    const locale = baseLocale(await getLocale());
    const base = slugify(d.name);
    const gymId = await db.transaction(async (tx) => {
      const taken = await tx.select({ id: gym.id }).from(gym).where(eq(gym.slug, base)).limit(1);
      const slug = taken.length ? `${base}-${randomToken(3).toLowerCase().replace(/[^a-z0-9]/g, "")}` : base;
      const [g] = await tx
        .insert(gym)
        .values({
          name: d.name,
          slug,
          city: d.city,
          phone: d.phone,
          theme: d.theme,
          activities: d.activities,
          locale,
          trialEndsAt: sql`now() + interval '${sql.raw(String(TRIAL_DAYS))} days'`,
        })
        .returning({ id: gym.id });
      await tx.insert(staffMember).values({ gymId: g.id, userId: user.id, role: "owner" });
      if (d.starterPlans) {
        await tx.insert(plan).values(starterPlansFor(d.activities, locale).map((p) => ({ ...p, gymId: g.id })));
      }
      await audit(tx, { gymId: g.id, actorId: user.id, action: "gym.created", entityType: "gym", entityId: g.id });
      return g.id;
    });
    await setActiveGym(gymId);
  });
  if (res.ok) redirect("/dashboard?welcome=1");
  return res;
}

export async function switchGymAction(gymId: string) {
  const user = await requireUser();
  const mine = await getMyGyms(user.id);
  if (!mine.some((m) => m.gym.id === gymId)) throw new AppError("forbidden");
  await setActiveGym(gymId);
  redirect("/dashboard");
}

const onOff = z
  .string()
  .optional()
  .transform((v) => v === "on");

const settingsSchema = z.object({
  name: requiredText(80),
  city: optionalText(80),
  phone: optionalPhone,
  email: optionalEmail,
  address: optionalText(200),
  locale: z.enum(LOCALES),
  activities: activitiesField,
  cardQr: onOff,
  memberBooking: onOff,
  autoReminders: onOff,
  legalName: optionalText(120),
  ice: optionalText(20)
    .transform((v) => v?.replace(/\s/g, ""))
    .refine((v) => v === undefined || /^\d{15}$/.test(v), { message: "v:ice" }),
  taxId: optionalText(30),
  tradeRegister: optionalText(30),
  vatRate: z.enum(["", "7", "10", "14", "20"]).default("").transform((v) => (v ? Number(v) : null)),
});

export async function updateGymSettingsAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(settingsSchema, formData, async (d) => {
    const ctx = await requireGym("settings.manage");
    await db.transaction(async (tx) => {
      // An activity can only be removed once no active plan uses it.
      const blocking = await tx
        .select({ activity: plan.activity })
        .from(plan)
        .where(and(eq(plan.gymId, ctx.gym.id), eq(plan.active, true), notInArray(plan.activity, d.activities)))
        .limit(1);
      if (blocking[0]?.activity) throw new AppError("activity_in_use", { activity: blocking[0].activity });
      await tx
        .update(gym)
        .set({
          name: d.name,
          city: d.city ?? null,
          phone: d.phone ?? null,
          email: d.email ?? null,
          address: d.address ?? null,
          locale: d.locale,
          activities: d.activities,
          cardQr: d.cardQr,
          // These fields are not on the form of other gyms: leave what is stored alone.
          ...(ctx.gym.premium
            ? {
                memberBooking: d.memberBooking,
                autoReminders: d.autoReminders,
                legalName: d.legalName ?? null,
                ice: d.ice ?? null,
                taxId: d.taxId ?? null,
                tradeRegister: d.tradeRegister ?? null,
                vatRate: d.vatRate,
              }
            : {}),
        })
        .where(eq(gym.id, ctx.gym.id));
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "gym.settings_updated", entityType: "gym", entityId: ctx.gym.id });
    });
    revalidatePath("/", "layout");
  });
}

