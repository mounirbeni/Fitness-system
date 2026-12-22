export const LOCALES = ["fr", "en", "ar"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "fr";
export const LOCALE_COOKIE = "locale";
export const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale);

/** Tag used for dates and numbers: Moroccan month names (غشت, ماي…) and Western digits in Arabic. */
export const formatTag = (l: Locale) => (l === "ar" ? "ar-MA" : l);
/** Our locale from the tag returned by `getLocale()` / `useLocale()`. */
export const baseLocale = (tag: string): Locale => {
  const l = tag.slice(0, 2);
  return isLocale(l) ? l : DEFAULT_LOCALE;
};
export const dirOf = (tag: string): "rtl" | "ltr" => (baseLocale(tag) === "ar" ? "rtl" : "ltr");
