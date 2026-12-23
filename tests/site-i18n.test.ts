import { describe, expect, it } from "vitest";
import { formatDhIn } from "@/lib/money";
import { DEFAULT_DESIGN } from "@/lib/site-design";
import { localizeDesign, localizeTexts, parseTranslations } from "@/lib/site-i18n";

const all = parseTranslations({
  ar: { city: "مراكش", tagline: "شعار", about: "تعريف", cta: "الأسعار", highlights: [{ from: "Deux salles", title: "قاعتان", text: "نص" }] },
  xx: { tagline: "ignored" },
  en: { tagline: 12 },
});
const site = { name: "Uro", city: "Marrakech", address: null, tagline: "Accroche", about: null, hours: "Lun : 8h" };

describe("translations of a gym page", () => {
  it("keeps only valid languages", () => {
    expect(Object.keys(all)).toEqual(["ar"]);
    expect(parseTranslations(null)).toEqual({});
  });
  it("translates what the gym shows and nothing else", () => {
    expect(localizeTexts(site, all, "ar-MA")).toEqual({ ...site, city: "مراكش", tagline: "شعار" });
    expect(localizeTexts(site, all, "fr")).toBe(site);
  });
  it("matches highlights by their original title", () => {
    const d = { ...DEFAULT_DESIGN, cta: "Voir", highlights: [{ title: "Nouveau", text: "a" }, { title: "Deux salles", text: "b" }] };
    const r = localizeDesign(d, all, "ar");
    expect(r.cta).toBe("الأسعار");
    expect(r.highlights).toEqual([{ title: "Nouveau", text: "a" }, { title: "قاعتان", text: "نص" }]);
    expect(localizeDesign({ ...d, cta: null }, all, "ar").cta).toBeNull();
  });
  it("writes the currency in Arabic", () => {
    expect(formatDhIn("ar-MA", 160000)).toBe("1\u00a0600\u00a0درهم");
    expect(formatDhIn("en", 160000)).toBe("1\u00a0600\u00a0DH");
  });
});
