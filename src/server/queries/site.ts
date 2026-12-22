import "server-only";
import { cache } from "react";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { gym, gymSite, plan } from "@/db/schema/app";
import { isGymWritable } from "@/lib/billing-state";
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
      showPrices: gymSite.showPrices,
      design: gymSite.design,
      hasLogo,
      logoVersion,
    })
    .from(gymSite)
    .where(eq(gymSite.gymId, ctx.gym.id));
  return (
    row ?? { enabled: false, tagline: null, about: null, hours: null, whatsapp: null, instagram: null, showPrices: true, design: null, hasLogo: false, logoVersion: 0 }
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
      brand: gym.brand,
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
      showPrices: gymSite.showPrices,
      design: gymSite.design,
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

  const plans = await db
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

  // Billing fields are only used for the check above; never hand them to the page.
  const site = { ...row, billingStatus: undefined, trialEndsAt: undefined, currentPeriodEnd: undefined };
  return { ...site, enabled: !!row.enabled, showPrices, hasLogo: !!row.hasLogo, plans: plans.map((p) => (showPrices ? p : { ...p, price: null })) };
});

export type PublicSite = NonNullable<Awaited<ReturnType<typeof getPublicSite>>>;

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
