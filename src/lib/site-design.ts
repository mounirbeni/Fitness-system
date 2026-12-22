/**
 * Landing-page design options. The owner composes the page from curated choices
 * (layout, background, typography, corners, sections) so every result stays a
 * well-built page, whatever the combination.
 */
import { z } from "zod";
import { HERO_BACKDROPS, HERO_LAYOUTS, SITE_CORNERS, SITE_FONTS, SITE_SECTIONS, type SiteDesign } from "./site-design-options";

export * from "./site-design-options";

const short = (max: number) => z.string().trim().max(max, "v:too_big");

export const highlightSchema = z.object({ title: short(40).min(1, "v:too_small"), text: short(160).default("") });

export const designSchema = z.object({
  hero: z.enum(HERO_LAYOUTS).default("impact"),
  backdrop: z.enum(HERO_BACKDROPS).default("glow"),
  font: z.enum(SITE_FONTS).default("athletic"),
  corners: z.enum(SITE_CORNERS).default("soft"),
  /** Label of the main hero button (default: "See our plans"). */
  cta: short(32).nullable().default(null),
  /** Section order; a section left out of the list is hidden. */
  sections: z
    .array(z.enum(SITE_SECTIONS))
    .max(SITE_SECTIONS.length)
    .default(["about", "highlights", "plans", "contact"])
    .transform((s) => [...new Set(s)]),
  highlights: z.array(highlightSchema).max(4).default([]),
});

export const DEFAULT_DESIGN: SiteDesign = designSchema.parse({});

/** Stored value -> valid design (falls back to defaults field by field). */
export function parseDesign(v: unknown): SiteDesign {
  const r = designSchema.safeParse(v ?? {});
  if (r.success) return r.data;
  // Keep whatever fields are still valid.
  const out: Record<string, unknown> = {};
  if (v && typeof v === "object") {
    for (const [k, val] of Object.entries(v)) {
      const one = designSchema.safeParse({ [k]: val });
      if (one.success) out[k] = val;
    }
  }
  return designSchema.parse(out);
}
