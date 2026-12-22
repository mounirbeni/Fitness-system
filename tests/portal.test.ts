import { describe, expect, it } from "vitest";
import { isUpcoming, mayBook, reminderKind, type BookingSub } from "@/lib/booking";
import { invoiceNumber, splitVat } from "@/lib/invoice";

const sub = (o: Partial<BookingSub> = {}): BookingSub => ({ status: "active", startDate: "2026-01-01", endDate: "2026-01-31", sessionsLimit: null, sessionsUsed: 0, activity: null, ...o });

describe("booking", () => {
  it("needs a subscription valid on the day of the class", () => {
    expect(mayBook([sub()], "2026-01-31", "yoga")).toBe(true);
    expect(mayBook([sub()], "2026-02-01", "yoga")).toBe(false);
    expect(mayBook([sub(), sub({ startDate: "2026-02-01", endDate: "2026-02-28" })], "2026-02-01", "yoga")).toBe(true);
    expect(mayBook([sub({ status: "frozen" })], "2026-01-10", null)).toBe(false);
    expect(mayBook([sub({ sessionsLimit: 8, sessionsUsed: 8 })], "2026-01-10", null)).toBe(false);
    expect(mayBook([], "2026-01-10", null)).toBe(false);
  });
  it("respects the activity of the plan", () => {
    expect(mayBook([sub({ activity: "boxing" })], "2026-01-10", "yoga")).toBe(false);
    expect(mayBook([sub({ activity: "boxing" })], "2026-01-10", "boxing")).toBe(true);
    expect(mayBook([sub({ activity: "boxing" })], "2026-01-10", null)).toBe(true);
  });
  it("closes when the class starts", () => {
    expect(isUpcoming({ heldOn: "2026-01-10", startTime: "18:00" }, "2026-01-10", "17:59")).toBe(true);
    expect(isUpcoming({ heldOn: "2026-01-10", startTime: "18:00" }, "2026-01-10", "18:00")).toBe(false);
    expect(isUpcoming({ heldOn: "2026-01-09", startTime: "18:00" }, "2026-01-10", "08:00")).toBe(false);
  });
});

it("reminds in the last three days and the three after", () => {
  expect([4, 3, 0, -1, -3, -4].map(reminderKind)).toEqual([null, "soon", "soon", "expired", "expired", null]);
});

describe("invoices", () => {
  it("splits an amount with VAT into parts that add up", () => {
    expect(splitVat(12000, 20)).toEqual({ net: 10000, vat: 2000 });
    expect(splitVat(25000, 20)).toEqual({ net: 20833, vat: 4167 });
    expect(splitVat(25000, null)).toEqual({ net: 25000, vat: 0 });
  });
  it("numbers them by year", () => expect(invoiceNumber(2026, 7)).toBe("2026-0007"));
});
