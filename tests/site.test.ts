import { describe, expect, it } from "vitest";
import { hoursLines, instagramHandle, intlPhone, isValidSlug, mapsEmbedUrl, mapsUrl, normalizeSlug, openingHoursSpec } from "@/lib/site";
import { decodeImage } from "@/lib/photo";

describe("site helpers", () => {
  it("normalises and validates slugs", () => {
    expect(normalizeSlug("  Atlas Gym Maârif! ")).toBe("atlas-gym-maarif");
    expect(isValidSlug("atlas-gym")).toBe(true);
    expect(isValidSlug("ab")).toBe(false);
    expect(isValidSlug("a".repeat(41))).toBe(false);
    expect(isValidSlug("-atlas")).toBe(false);
    expect(isValidSlug("atlas--gym")).toBe(false);
    expect(isValidSlug("admin")).toBe(false);
    expect(isValidSlug("mbnfit")).toBe(false);
    expect(isValidSlug("../etc")).toBe(false);
  });

  it("extracts instagram handles", () => {
    expect(instagramHandle("@atlas.gym")).toBe("atlas.gym");
    expect(instagramHandle("https://www.instagram.com/atlas_gym/?hl=fr")).toBe("atlas_gym");
    expect(instagramHandle("atlas gym")).toBeNull();
    expect(instagramHandle("javascript:alert(1)")).toBeNull();
    expect(instagramHandle("")).toBeNull();
  });

  it("builds an encoded maps link", () => {
    expect(mapsUrl(["Atlas", null, "Casablanca"])).toBe("https://www.google.com/maps/search/?api=1&query=Atlas%2C%20Casablanca");
    expect(mapsUrl([null, " "])).toBeNull();
  });

  it("splits opening hours into label/value pairs", () => {
    expect(hoursLines("Lun–Ven : 6h – 23h\n\nSamedi: 8h-20h\nDimanche - fermé\nJours fériés")).toEqual([
      { label: "Lun–Ven", value: "6h – 23h" },
      { label: "Samedi", value: "8h-20h" },
      { label: "Dimanche", value: "fermé" },
      { label: "Jours fériés", value: null },
    ]);
    expect(hoursLines("Lun – Ven : 6h – 23h")).toEqual([{ label: "Lun – Ven", value: "6h – 23h" }]);
    expect(hoursLines("Mon - Fri: 6am - 11pm")).toEqual([{ label: "Mon - Fri", value: "6am - 11pm" }]);
    expect(hoursLines(": 8h")).toEqual([{ label: ": 8h", value: null }]);
    expect(hoursLines(null)).toEqual([]);
  });

  it("rejects logo images that lie about their type or are too big", () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    expect(decodeImage(`data:image/png;base64,${png.toString("base64")}`, 100).mime).toBe("image/png");
    expect(() => decodeImage(`data:image/png;base64,${Buffer.from("<svg onload=x>").toString("base64")}`, 100)).toThrow();
    expect(() => decodeImage(`data:image/png;base64,${png.toString("base64")}`, 5)).toThrow();
    expect(() => decodeImage("data:image/svg+xml;base64,PHN2Zz4=", 100)).toThrow();
  });
});

describe("local search data", () => {
  it("builds a map embed address", () => {
    expect(mapsEmbedUrl(["Uro Fitness", "JWMH+57C", "Marrakech"])).toBe("https://www.google.com/maps?q=Uro%20Fitness%2C%20JWMH%2B57C%2C%20Marrakech&output=embed");
    expect(mapsEmbedUrl([null, ""])).toBeNull();
  });

  it("reads clear opening hours and skips the rest", () => {
    expect(openingHoursSpec("Lundi – Dimanche : 8h – 22h")).toEqual([
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], opens: "08:00", closes: "22:00" },
    ]);
    expect(openingHoursSpec("Lun–Ven : 6h30 – 23h\nSamedi: 08:00-20:00\nDimanche - fermé\nJours fériés")).toEqual([
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "06:30", closes: "23:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Saturday"], opens: "08:00", closes: "20:00" },
    ]);
    expect(openingHoursSpec("Tous les jours : 8h - 22h")[0].dayOfWeek).toHaveLength(7);
    expect(openingHoursSpec(null)).toEqual([]);
  });

  it("writes Moroccan phone numbers in international form", () => {
    expect(intlPhone("0705 91 44 24")).toBe("+212705914424");
    expect(intlPhone("00212661174851")).toBe("+212661174851");
    expect(intlPhone("+33 1 23 45 67 89")).toBe("+33 1 23 45 67 89");
  });
});
