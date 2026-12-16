import { describe, expect, it } from "vitest";
import { addDays, daysUntil, diffDays, inTimeWindow, isIsoDate, periodEnd, startOfDayUtc, todayIn } from "@/lib/dates";

describe("periodEnd (inclusive)", () => {
  it("days and weeks", () => {
    expect(periodEnd("2026-03-10", 1, "day")).toBe("2026-03-10");
    expect(periodEnd("2026-03-10", 1, "week")).toBe("2026-03-16");
  });
  it("months, clamped to month length", () => {
    expect(periodEnd("2026-01-15", 1, "month")).toBe("2026-02-14");
    expect(periodEnd("2026-01-31", 1, "month")).toBe("2026-02-27");
    expect(periodEnd("2026-01-01", 3, "month")).toBe("2026-03-31");
    expect(periodEnd("2026-11-20", 2, "month")).toBe("2027-01-19");
  });
  it("years, leap day safe", () => {
    expect(periodEnd("2028-02-29", 1, "year")).toBe("2029-02-27");
    expect(periodEnd("2026-06-01", 1, "year")).toBe("2027-05-31");
  });
});

describe("calendar helpers", () => {
  it("validates ISO dates strictly", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("26-02-01")).toBe(false);
  });
  it("adds and diffs days across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(diffDays("2026-01-01", "2026-03-01")).toBe(59);
  });
  it("computes 'today' in the gym's timezone", () => {
    // 15:30 UTC on Dec 31 is already Jan 1 in Tokyo (UTC+9, no DST).
    const now = new Date("2026-12-31T15:30:00Z");
    expect(todayIn("Asia/Tokyo", now)).toBe("2027-01-01");
    expect(todayIn("UTC", now)).toBe("2026-12-31");
    expect(todayIn("America/New_York", new Date("2027-01-01T03:00:00Z"))).toBe("2026-12-31");
  });
  it("finds local midnight", () => {
    expect(startOfDayUtc("2026-12-16", "Asia/Tokyo").toISOString()).toBe("2026-12-15T15:00:00.000Z");
    expect(startOfDayUtc("2026-12-16", "America/New_York").toISOString()).toBe("2026-12-16T05:00:00.000Z");
    expect(startOfDayUtc("2026-07-01", "Europe/Paris").toISOString()).toBe("2026-06-30T22:00:00.000Z"); // summer time
    expect(startOfDayUtc("2026-12-16", "UTC").toISOString()).toBe("2026-12-16T00:00:00.000Z");
  });
  it("counts days left", () => {
    const now = new Date("2026-12-16T10:00:00Z");
    expect(daysUntil(new Date("2026-12-30T10:00:00Z"), now)).toBe(14);
    expect(daysUntil(new Date("2026-12-01T00:00:00Z"), now)).toBe(0);
  });
});

describe("inTimeWindow", () => {
  it("open when no window", () => expect(inTimeWindow("03:00", null, null)).toBe(true));
  it("daytime window", () => {
    expect(inTimeWindow("06:00", "06:00", "14:00")).toBe(true);
    expect(inTimeWindow("14:01", "06:00", "14:00")).toBe(false);
  });
  it("overnight window", () => {
    expect(inTimeWindow("23:00", "22:00", "02:00")).toBe(true);
    expect(inTimeWindow("01:59", "22:00", "02:00")).toBe(true);
    expect(inTimeWindow("12:00", "22:00", "02:00")).toBe(false);
  });
});
