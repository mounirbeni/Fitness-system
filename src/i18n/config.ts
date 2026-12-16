export const LOCALES = ["fr", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "fr";
export const LOCALE_COOKIE = "locale";
export const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale);
