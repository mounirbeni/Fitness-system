/** Choices of the landing-page editor. Kept apart from the zod schema so the browser never downloads zod. */
export const HERO_LAYOUTS = ["impact", "split", "light"] as const;
export const HERO_BACKDROPS = ["glow", "mesh", "stripes", "plain"] as const;
export const SITE_FONTS = ["athletic", "modern", "elegant"] as const;
export const SITE_CORNERS = ["sharp", "soft", "round"] as const;
export const SITE_SECTIONS = ["about", "highlights", "plans", "contact"] as const;

export type HeroLayout = (typeof HERO_LAYOUTS)[number];
export type HeroBackdrop = (typeof HERO_BACKDROPS)[number];
export type SiteFont = (typeof SITE_FONTS)[number];
export type SiteCorners = (typeof SITE_CORNERS)[number];
export type SiteSection = (typeof SITE_SECTIONS)[number];

export type SiteDesign = {
  hero: HeroLayout;
  backdrop: HeroBackdrop;
  font: SiteFont;
  corners: SiteCorners;
  cta: string | null;
  sections: SiteSection[];
  highlights: { title: string; text: string }[];
};
