"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { gym, gymSite } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireGym } from "@/lib/context";
import { AppError } from "@/lib/errors";
import { decodeImage, MAX_LOGO_BYTES } from "@/lib/photo";
import { facebookPath, instagramHandle, isValidSlug, normalizeSlug, tiktokHandle } from "@/lib/site";
import { optionalPhone, optionalText } from "@/lib/validation";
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

const siteSchema = z.object({
  enabled: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  showPrices: z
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
        ...(ctx.gym.premium ? { facebook: d.facebook, tiktok: d.tiktok } : {}),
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
