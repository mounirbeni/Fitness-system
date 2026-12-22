import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, baseLocale, formatTag, isLocale, type Locale } from "./config";

async function resolveLocale(): Promise<Locale> {
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;
  const accept = (await headers()).get("accept-language") ?? "";
  for (const part of accept.split(",")) {
    const tag = part.split(";")[0].trim().slice(0, 2).toLowerCase();
    if (isLocale(tag)) return tag;
  }
  return DEFAULT_LOCALE;
}

export default getRequestConfig(async ({ locale: wanted }) => {
  // `wanted`: texts for someone else than the visitor, e.g. an email in the gym's language.
  const locale = wanted ? baseLocale(wanted) : await resolveLocale();
  return {
    locale: formatTag(locale),
    timeZone: "Africa/Casablanca",
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
