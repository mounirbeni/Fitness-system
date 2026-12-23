/**
 * The owner writes the page once, in the language of the gym; these are the same texts in the
 * other languages, so that a visitor who switches language sees the whole page in it.
 */
import { z } from "zod";
import { baseLocale, isLocale, type Locale } from "@/i18n/config";
import type { SiteDesign } from "./site-design-options";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "v:too_big")
    .default("");

export const siteTranslationSchema = z.object({
  city: text(80),
  address: text(200),
  tagline: text(120),
  about: text(1200),
  hours: text(600),
  cta: text(32),
  /** `from` is the original title: a highlight that was rewritten since is no longer matched. */
  highlights: z.array(z.object({ from: text(40), title: text(40), text: text(160) })).max(4).default([]),
});
export type SiteTranslation = z.infer<typeof siteTranslationSchema>;
export type SiteTranslations = Partial<Record<Locale, SiteTranslation>>;

export function parseTranslations(v: unknown): SiteTranslations {
  const out: SiteTranslations = {};
  if (v && typeof v === "object") {
    for (const [l, val] of Object.entries(v)) {
      const r = siteTranslationSchema.safeParse(val);
      if (isLocale(l) && r.success) out[l] = r.data;
    }
  }
  return out;
}

const FIELDS = ["city", "address", "tagline", "about", "hours"] as const;
type Texts = Record<(typeof FIELDS)[number], string | null>;

/** The texts in the visitor's language; anything not translated keeps the original. */
export function localizeTexts<S extends Texts>(site: S, all: SiteTranslations, locale: string): S {
  const tr = all[baseLocale(locale)];
  if (!tr) return site;
  // Only what the gym still shows: a removed text does not come back through its translation.
  return { ...site, ...Object.fromEntries(FIELDS.flatMap((f) => (site[f] && tr[f] ? [[f, tr[f]]] : []))) };
}

export function localizeDesign(design: SiteDesign, all: SiteTranslations, locale: string): SiteDesign {
  const tr = all[baseLocale(locale)];
  if (!tr) return design;
  return {
    ...design,
    cta: design.cta && tr.cta ? tr.cta : design.cta,
    highlights: design.highlights.map((h) => {
      const o = tr.highlights.find((x) => x.from === h.title && x.title);
      return o ? { title: o.title, text: h.text ? o.text || h.text : "" } : h;
    }),
  };
}
