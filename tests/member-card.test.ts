import { describe, expect, it } from "vitest";
import { cardNumber, cardValidity, type CardSub } from "../src/lib/member-card";

const s = (startDate: string, endDate: string, status: CardSub["status"] = "active"): CardSub => ({ startDate, endDate, status });

describe("cardValidity", () => {
  const today = "2026-12-16";

  it("no subscription", () => {
    expect(cardValidity([], today)).toEqual({ state: "none", renewedOn: null, validThru: null });
    expect(cardValidity([s("2026-12-01", "2026-12-31", "canceled")], today).state).toBe("none");
  });

  it("current subscription", () => {
    expect(cardValidity([s("2026-12-01", "2026-12-31")], today)).toEqual({ state: "active", renewedOn: "2026-12-01", validThru: "2026-12-31" });
  });

  it("follows a renewal sold back-to-back", () => {
    const r = cardValidity([s("2026-12-01", "2026-12-31"), s("2027-01-01", "2027-03-31"), s("2026-11-01", "2026-11-30")], today);
    expect(r).toEqual({ state: "active", renewedOn: "2026-12-01", validThru: "2027-03-31" });
  });

  it("ignores a later subscription with a gap, and canceled ones", () => {
    const r = cardValidity([s("2026-12-01", "2026-12-31"), s("2027-01-05", "2027-02-04"), s("2027-01-01", "2027-06-30", "canceled")], today);
    expect(r.validThru).toBe("2026-12-31");
  });

  it("renewal after expiry moves the dates forward", () => {
    const before = cardValidity([s("2026-10-01", "2026-10-31")], today);
    expect(before).toEqual({ state: "expired", renewedOn: "2026-10-01", validThru: "2026-10-31" });
    const after = cardValidity([s("2026-10-01", "2026-10-31"), s("2026-12-16", "2027-01-15")], today);
    expect(after).toEqual({ state: "active", renewedOn: "2026-12-16", validThru: "2027-01-15" });
  });

  it("upcoming and frozen", () => {
    expect(cardValidity([s("2026-12-20", "2027-01-19")], today).state).toBe("upcoming");
    expect(cardValidity([s("2026-12-01", "2026-12-31", "frozen")], today).state).toBe("frozen");
  });
});

describe("cardNumber", () => {
  it("pads to 8 digits in groups of 4", () => {
    expect(cardNumber(42)).toBe("0000 0042");
    expect(cardNumber(123456789)).toBe("1234 5678 9");
  });
});
