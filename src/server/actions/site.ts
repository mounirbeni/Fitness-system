"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { gym, gymPhoto, gymSite } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireGym } from "@/lib/context";
import { AppError } from "@/lib/errors";
import { decodeImage, MAX_LOGO_BYTES } from "@/lib/photo";
import { facebookPath, instagramHandle, isValidSlug, normalizeSlug, tiktokHandle } from "@/lib/site";
import { siteTranslationSchema } from "@/lib/site-i18n";
import { isLocale } from "@/i18n/config";
import { MACHINES, MAX_GYM_PHOTO_BYTES, MAX_GYM_PHOTOS, PHOTO_ZONES } from "@/lib/gym-photos";
import { idSchema, optionalPhone, optionalText } from "@/lib/validation";
import { brandSchema } from "@/lib/brand-schema";
import { designSchema } from "@/lib/site-design";

const social = (parse: (v: string) => string | null, message: string) =>
  z
    .string()
    .trim()
    .max(200)
    .optional()
    .refine((v) => !v || parse(v) !== null, { message })
    .transform((v) => (v ? parse(v) : null));

/** Optional whole number from a text field. */
const figure = (min: number, max: number) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .refine((v) => v === null || (Number.isInteger(v) && v >= min && v <= max), { message: "v:invalid" });

const siteSchema = z.object({
  enabled: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  showPrices: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  separateHalls: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  slug: z
    .string()
    .max(60)
    .transform(normalizeSlug)
    .refine(isValidSlug, { message: "v:slug" }),
  tagline: optionalText(120),
  about: optionalText(1200),
  hours: optionalText(600),
  whatsapp: optionalPhone,
  instagram: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((v) => (v ? v : undefined))
    .refine((v) => v === undefined || instagramHandle(v) !== null, { message: "v:instagram" })
    .transform((v) => (v ? instagramHandle(v) : null)),
  machines: figure(1, 2000),
  area: figure(10, 100_000),
  since: figure(1950, new Date().getFullYear()),
  yearSpots: figure(1, 10_000),
  rare: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  facebook: social(facebookPath, "v:facebook"),
  tiktok: social(tiktokHandle, "v:tiktok"),
});

export async function saveSiteAction(_: ActionResult | null, formData: FormData): Promise<ActionResult<{ slug: string }>> {
  return runAction(siteSchema, formData, async (d) => {
    const ctx = await requireGym("settings.manage", { write: true });
    const oldSlug = ctx.gym.slug;
    await db.transaction(async (tx) => {
      if (d.slug !== oldSlug) {
        const taken = await tx
          .select({ id: gym.id })
          .from(gym)
          .where(and(eq(gym.slug, d.slug), ne(gym.id, ctx.gym.id)))
          .limit(1);
        if (taken.length) throw new AppError("slug_taken");
        await tx.update(gym).set({ slug: d.slug }).where(eq(gym.id, ctx.gym.id));
      }
      const values = {
        enabled: d.enabled,
        showPrices: d.showPrices,
        tagline: d.tagline ?? null,
        about: d.about ?? null,
        hours: d.hours ?? null,
        whatsapp: d.whatsapp ?? null,
        instagram: d.instagram,
        ...(ctx.gym.premium ? { facebook: d.facebook, tiktok: d.tiktok, separateHalls: d.separateHalls, facts: { machines: d.machines, area: d.area, since: d.since, yearSpots: d.yearSpots, rare: d.rare } } : {}),
      };
      await tx
        .insert(gymSite)
        .values({ gymId: ctx.gym.id, ...values })
        .onConflictDoUpdate({ target: gymSite.gymId, set: values });
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "site.updated",
        entityType: "gym",
        entityId: ctx.gym.id,
        metadata: { enabled: d.enabled, slug: d.slug, ...(d.slug !== oldSlug ? { oldSlug } : {}) },
      });
    }).catch((e: unknown) => {
      // Two owners racing for the same address: the unique index decides.
      if (typeof e === "object" && e && "code" in e && (e as { code?: string }).code === "23505") throw new AppError("slug_taken");
      throw e;
    });
    revalidatePath("/site");
    revalidatePath(`/g/${oldSlug}`);
    revalidatePath(`/g/${d.slug}`);
    return { slug: d.slug };
  });
}

// A 512px logo re-encoded in the browser is far below this; the cap guards the server.
const logoSchema = z.object({ logo: z.string().max(420_000).nullable() });

/** Sets (data URL) or removes (null) the gym logo, used on the landing page and member cards. */
export async function updateGymLogoAction(input: { logo: string | null }): Promise<ActionResult> {
  return runAction(logoSchema, input, async (d) => {
    const ctx = await requireGym("settings.manage", { write: true });
    const img = d.logo ? decodeImage(d.logo, MAX_LOGO_BYTES) : null;
    const values = { logo: img?.data ?? null, logoMime: img?.mime ?? null, logoUpdatedAt: img ? new Date() : null };
    await db.transaction(async (tx) => {
      await tx
        .insert(gymSite)
        .values({ gymId: ctx.gym.id, ...values })
        .onConflictDoUpdate({ target: gymSite.gymId, set: values });
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: img ? "gym.logo_updated" : "gym.logo_removed",
        entityType: "gym",
        entityId: ctx.gym.id,
      });
    });
    revalidatePath("/", "layout");
    revalidatePath(`/g/${ctx.gym.slug}`);
  });
}

const designInput = z.object({ brand: brandSchema, design: designSchema });

/** Colours (whole app + landing page) and landing-page layout. */
export async function saveDesignAction(input: { brand: unknown; design: unknown }): Promise<ActionResult> {
  return runAction(designInput, input, async (d) => {
    const ctx = await requireGym("settings.manage", { write: true });
    await db.transaction(async (tx) => {
      await tx.update(gym).set({ brand: d.brand }).where(eq(gym.id, ctx.gym.id));
      await tx
        .insert(gymSite)
        .values({ gymId: ctx.gym.id, design: d.design })
        .onConflictDoUpdate({ target: gymSite.gymId, set: { design: d.design } });
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "site.design_updated",
        entityType: "gym",
        entityId: ctx.gym.id,
        metadata: { colors: [d.brand.primary, d.brand.secondary, d.brand.base].filter(Boolean).join(" "), hero: d.design.hero },
      });
    });
    revalidatePath("/", "layout");
  });
}

const photoSchema = z.object({ zone: z.enum(PHOTO_ZONES), label: z.enum(Object.values(MACHINES).flat() as [string, ...string[]]).optional(), model: optionalText(60), rare: z.boolean().default(false), photo: z.string().max(820_000) });

/** Adds a photo of the gym or of a machine to the landing page (premium gyms). */
export async function addGymPhotoAction(input: { zone: string; label?: string; model?: string; rare?: boolean; photo: string }): Promise<ActionResult> {
  return runAction(photoSchema, input, async (d) => {
    const ctx = await requireGym("settings.manage", { write: true });
    if (!ctx.gym.premium) throw new AppError("forbidden");
    const img = decodeImage(d.photo, MAX_GYM_PHOTO_BYTES);
    await db.transaction(async (tx) => {
      // Locks the gym so that two uploads at once cannot pass the limit.
      await tx.select({ id: gym.id }).from(gym).where(eq(gym.id, ctx.gym.id)).for("update");
      const [{ n }] = await tx.select({ n: count() }).from(gymPhoto).where(eq(gymPhoto.gymId, ctx.gym.id));
      if (n >= MAX_GYM_PHOTOS) throw new AppError("photo_limit");
      const [row] = await tx.insert(gymPhoto).values({ gymId: ctx.gym.id, zone: d.zone, label: d.label ?? null, model: d.model ?? null, rare: d.rare, ...img }).returning({ id: gymPhoto.id });
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "site.photo_added", entityType: "gym_photo", entityId: row.id, metadata: { zone: d.zone } });
    });
    revalidatePath("/site");
    revalidatePath(`/g/${ctx.gym.slug}`);
  });
}

export async function deleteGymPhotoAction(input: { id: string }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema }), input, async (d) => {
    const ctx = await requireGym("settings.manage", { write: true });
    await db.transaction(async (tx) => {
      const [row] = await tx.delete(gymPhoto).where(and(eq(gymPhoto.id, d.id), eq(gymPhoto.gymId, ctx.gym.id))).returning({ zone: gymPhoto.zone });
      if (!row) throw new AppError("not_found");
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "site.photo_removed", entityType: "gym_photo", entityId: d.id, metadata: { zone: row.zone } });
    });
    revalidatePath("/site");
    revalidatePath(`/g/${ctx.gym.slug}`);
  });
}

const translationInput = z.object({ locale: z.string().refine(isLocale), texts: siteTranslationSchema });

/** The texts of the landing page in one of the other languages (premium gyms). */
export async function saveTranslationAction(input: { locale: string; texts: unknown }): Promise<ActionResult> {
  return runAction(translationInput, input, async (d) => {
    const ctx = await requireGym("settings.manage", { write: true });
    if (!ctx.gym.premium) throw new AppError("forbidden");
    // Merged in the database so that saving two languages at once loses neither.
    const patch = sql`${JSON.stringify({ [d.locale]: d.texts })}::jsonb`;
    await db.transaction(async (tx) => {
      await tx
        .insert(gymSite)
        .values({ gymId: ctx.gym.id, translations: patch })
        .onConflictDoUpdate({ target: gymSite.gymId, set: { translations: sql`coalesce(${gymSite.translations}, '{}'::jsonb) || ${patch}` } });
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "site.translated", entityType: "gym", entityId: ctx.gym.id, metadata: { locale: d.locale } });
    });
    revalidatePath("/site");
    revalidatePath(`/g/${ctx.gym.slug}`);
  });
}
