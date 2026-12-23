import { describe, expect, it } from "vitest";
import { effectiveGym, gymCan } from "@/lib/premium";

const g = { memberBooking: true, autoReminders: true, ice: "001234567890123" };

describe("premium features", () => {
  it("are refused to other gyms, whatever the role", () => {
    for (const role of ["owner", "manager", "receptionist", "coach"] as const)
      for (const p of ["leads.manage", "clients.import"] as const) expect(gymCan({ premium: false }, role, p)).toBe(false);
  });
  it("still follow the role in a premium gym", () => {
    expect(gymCan({ premium: true }, "owner", "clients.import")).toBe(true);
    expect(gymCan({ premium: true }, "receptionist", "leads.manage")).toBe(true);
    expect(gymCan({ premium: true }, "coach", "clients.import")).toBe(false);
  });
  it("never take away what every gym has", () => {
    expect(gymCan({ premium: false }, "receptionist", "payments.create")).toBe(true);
  });
  it("read as switched off without premium", () => {
    expect(effectiveGym({ ...g, premium: false })).toEqual({ premium: false, memberBooking: false, autoReminders: false, ice: null });
    expect(effectiveGym({ ...g, premium: true })).toEqual({ ...g, premium: true });
  });
});
