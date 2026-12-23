import "server-only";
import { cache } from "react";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { gym, gymClass, gymPhoto, gymSite, plan } from "@/db/schema/app";
import { isGymWritable } from "@/lib/billing-state";
import { parseFacts } from "@/lib/site-facts";
import { parseTranslations } from "@/lib/site-i18n";
import type { GymContext } from "@/lib/context";

const hasLogo = sql<boolean>`${gymSite.logo} IS NOT NULL`;
const logoVersion = sql<number>`coalesce(extract(epoch from ${gymSite.logoUpdatedAt})::bigint, 0)`;

/** Landing-page settings for the owner's editor (logo bytes excluded). */
export async function getSiteSettings(ctx: GymContext) {
  const [row] = await db
    .select({
      enabled: gymSite.enabled,
      tagline: gymSite.tagline,
      about: gymSite.about,
      hours: gymSite.hours,
      whatsapp: gymSite.whatsapp,
      instagram: gymSite.instagram,
      facebook: gymSite.facebook,
      tiktok: gymSite.tiktok,
      showPrices: gymSite.showPrices,
      separateHalls: gymSite.separateHalls,
      design: gymSite.design,
      translations: gymSite.translations,
      facts: gymSite.facts,
      hasLogo,
      logoVersion,
    })
    .from(gymSite)
    .where(eq(gymSite.gymId, ctx.gym.id));
  return (
    row ?? { enabled: false, tagline: null, about: null, hours: null, whatsapp: null, instagram: null, facebook: null, tiktok: null, showPrices: true, separateHalls: false, design: null, translations: null, facts: null, hasLogo: false, logoVersion: 0 }
  );
}

/** Whether the gym has a logo, and its cache-busting version (no bytes). */
export const getGymLogoInfo = cache(async (gymId: string) => {
  const [row] = await db.select({ hasLogo, logoVersion }).from(gymSite).where(eq(gymSite.gymId, gymId));
  return row ?? { hasLogo: false, logoVersion: 0 };
});

/** Logo bytes of a gym (callers check who may see them). */
export async function getGymLogo(gymId: string) {
  const [row] = await db.select({ data: gymSite.logo, mime: gymSite.logoMime }).from(gymSite).where(eq(gymSite.gymId, gymId));
  return row?.data && row.mime ? { data: row.data, mime: row.mime } : null;
}

/** Photos of a gym, oldest first (no bytes). */
export function listGymPhotos(gymId: string) {
  return db.select({ id: gymPhoto.id, zone: gymPhoto.zone, label: gymPhoto.label, model: gymPhoto.model, rare: gymPhoto.rare, src: gymPhoto.src }).from(gymPhoto).where(eq(gymPhoto.gymId, gymId)).orderBy(asc(gymPhoto.createdAt));
}

/** Bytes of one photo (callers check who may see it). */
export async function getGymPhoto(gymId: string, id: string) {
  const [row] = await db.select({ data: gymPhoto.data, mime: gymPhoto.mime }).from(gymPhoto).where(and(eq(gymPhoto.gymId, gymId), eq(gymPhoto.id, id)));
  return row ?? null;
}

/**
 * Everything the landing page shows, or null when it is not published
 * (or the gym's platform subscription has lapsed). Only public columns are read:
 * no member, staff or billing data ever leaves through here.
 */
export const getPublicSite = cache(async (slug: string, draft = false) => {
  const [row] = await db
    .select({
      id: gym.id,
      name: gym.name,
      slug: gym.slug,
      city: gym.city,
      address: gym.address,
      phone: gym.phone,
      email: gym.email,
      theme: gym.theme,
      locale: gym.locale,
      brand: gym.brand,
      premium: gym.premium,
      activities: gym.activities,
      billingStatus: gym.billingStatus,
      trialEndsAt: gym.trialEndsAt,
      currentPeriodEnd: gym.currentPeriodEnd,
      enabled: gymSite.enabled,
      tagline: gymSite.tagline,
      about: gymSite.about,
      hours: gymSite.hours,
      whatsapp: gymSite.whatsapp,
      instagram: gymSite.instagram,
      facebook: gymSite.facebook,
      tiktok: gymSite.tiktok,
      showPrices: gymSite.showPrices,
      separateHalls: gymSite.separateHalls,
      design: gymSite.design,
      translations: gymSite.translations,
      facts: gymSite.facts,
      hasLogo,
      logoVersion,
    })
    .from(gym)
    // Left join: a gym that never saved its page can still preview it (published needs a row).
    .leftJoin(gymSite, eq(gymSite.gymId, gym.id))
    .where(eq(gym.slug, slug));
  if (!row || row.billingStatus === "suspended" || !isGymWritable(row)) return null;
  // Drafts are only shown to the gym's own staff (checked by the caller).
  if (!row.enabled && !draft) return null;
  const showPrices = row.showPrices ?? true;

  const timetable = row.premium
    ? db
        .select({ id: gymClass.id, name: gymClass.name, activity: gymClass.activity, weekday: gymClass.weekday, startTime: gymClass.startTime, durationMin: gymClass.durationMin })
        .from(gymClass)
        .where(and(eq(gymClass.gymId, row.id), isNull(gymClass.archivedAt)))
        .orderBy(asc(gymClass.weekday), asc(gymClass.startTime))
    : [];
  const activePlans = db
    .select({
      id: plan.id,
      name: plan.name,
      description: plan.description,
      durationValue: plan.durationValue,
      durationUnit: plan.durationUnit,
      price: plan.price,
      activity: plan.activity,
      sessionsLimit: plan.sessionsLimit,
      accessFrom: plan.accessFrom,
      accessTo: plan.accessTo,
    })
    .from(plan)
    .where(and(eq(plan.gymId, row.id), eq(plan.active, true)))
    .orderBy(asc(plan.price));
  const [plans, classes, photos] = await Promise.all([activePlans, timetable, row.premium ? listGymPhotos(row.id) : []]);

  // Billing fields are only used for the check above; never hand them to the page.
  const site = { ...row, billingStatus: undefined, trialEndsAt: undefined, currentPeriodEnd: undefined };
  return { ...site, facts: parseFacts(row.premium ? row.facts : null), translations: row.premium ? parseTranslations(row.translations) : {}, classes, photos, separateHalls: row.premium && !!row.separateHalls, enabled: !!row.enabled, showPrices, hasLogo: !!row.hasLogo, plans: plans.map((p) => (showPrices ? p : { ...p, price: null })) };
});

export type PublicSite = NonNullable<Awaited<ReturnType<typeof getPublicSite>>>;

/** Photos of a published landing page: one image by id. */
export async function getPublicPhoto(slug: string, id: string) {
  const site = await getPublicSite(slug);
  return site?.photos.some((p) => p.id === id) ? getGymPhoto(site.id, id) : null;
}

/** Logo of a published landing page. */
export async function getPublicLogo(slug: string) {
  const site = await getPublicSite(slug);
  if (!site?.hasLogo) return null;
  return getGymLogo(site.id);
}

/** Published landing pages of gyms in good standing, for the sitemap. */
export async function listPublishedSites() {
  const rows = await db
    .select({
      slug: gym.slug,
      updatedAt: gymSite.updatedAt,
      billingStatus: gym.billingStatus,
      trialEndsAt: gym.trialEndsAt,
      currentPeriodEnd: gym.currentPeriodEnd,
    })
    .from(gymSite)
    .innerJoin(gym, eq(gym.id, gymSite.gymId))
    .where(eq(gymSite.enabled, true))
    .limit(5000);
  return rows.filter((r) => isGymWritable(r)).map(({ slug, updatedAt }) => ({ slug, updatedAt }));
}
