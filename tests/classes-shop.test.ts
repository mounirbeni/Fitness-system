import { describe, expect, it } from "vitest";
import { baseLocale, dirOf, formatTag } from "@/i18n/config";
import { isoWeekday, weekStart, zonedToUtc } from "@/lib/dates";
import { cartTotal, changeQty } from "@/lib/shop";

describe("class calendar", () => {
  it("numbers the days from Monday", () => {
    expect(isoWeekday("2026-06-15")).toBe(1);
    expect(isoWeekday("2026-06-21")).toBe(7);
  });
  it("finds the Monday, across months and years", () => {
    expect(weekStart("2026-06-15")).toBe("2026-06-15");
    expect(weekStart("2026-06-21")).toBe("2026-06-15");
    expect(weekStart("2027-01-01")).toBe("2026-12-28");
  });
  it("converts local wall-clock time to UTC", () => {
    expect(zonedToUtc("2026-07-01", "18:30", "Europe/Paris").toISOString()).toBe("2026-07-01T16:30:00.000Z");
    expect(zonedToUtc("2026-01-01", "00:15:30", "Europe/Paris").toISOString()).toBe("2025-12-31T23:15:30.000Z");
    expect(zonedToUtc("2026-01-01", "12:00", "UTC").toISOString()).toBe("2026-01-01T12:00:00.000Z");
  });
});

describe("shop cart", () => {
  const water = { id: "w", price: 500, stock: 2, active: true };
  const shake = { id: "s", price: 2550, stock: null, active: true };
  it("never exceeds the stock and drops empty lines", () => {
    let c = changeQty({}, water, 1);
    c = changeQty(c, water, 5);
    expect(c).toEqual({ w: 2 });
    expect(changeQty(c, water, -2)).toEqual({});
    expect(changeQty({}, shake, 40)).toEqual({ s: 40 });
  });
  it("adds up in centimes, ignoring withdrawn products", () => {
    expect(cartTotal({ w: 2, s: 1 }, [water, shake])).toBe(3550);
    expect(cartTotal({ w: 2, s: 1 }, [water, { ...shake, active: false }])).toBe(1000);
  });
});

describe("Arabic locale", () => {
  it("is right-to-left and keeps Western digits", () => {
    expect(dirOf(formatTag("ar"))).toBe("rtl");
    expect(dirOf("fr")).toBe("ltr");
    expect(baseLocale(formatTag("ar"))).toBe("ar");
    expect(new Intl.NumberFormat(formatTag("ar")).format(123)).toBe("123");
  });
});
