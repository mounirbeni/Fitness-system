import { describe, expect, it } from "vitest";
import { pickSubscription } from "@/lib/check-in";

const sub = (id: string, o: object = {}) => ({ id, status: "active" as const, accessFrom: null, accessTo: null, sessionsLimit: null, sessionsUsed: 0, ...o });

describe("pickSubscription", () => {
  it("returns null without a subscription", () => expect(pickSubscription([], "10:00")).toBeNull());
  it("uses another valid subscription when the first one is blocked", () => {
    const r = pickSubscription([sub("a", { sessionsLimit: 1, sessionsUsed: 1 }), sub("b")], "10:00");
    expect(r?.sub.id).toBe("b");
    expect(r?.reason).toBeUndefined();
  });
  it("reports why the door stays closed", () => {
    expect(pickSubscription([sub("a", { accessFrom: "06:00", accessTo: "09:00" })], "10:00")?.reason).toBe("outside_hours");
    expect(pickSubscription([sub("a", { status: "frozen" })], "10:00")?.reason).toBe("frozen");
    expect(pickSubscription([sub("a", { sessionsLimit: 1, sessionsUsed: 1 })], "10:00")?.reason).toBe("sessions_exhausted");
  });
  it("re-scanning after the last session was used is not a refusal", () => {
    expect(pickSubscription([sub("a", { sessionsLimit: 1, sessionsUsed: 1 })], "10:00", "a")?.reason).toBeUndefined();
  });
  it("a paused subscription never opens, even after a recent entry", () => {
    expect(pickSubscription([sub("a", { status: "frozen" })], "10:00", "a")?.reason).toBe("frozen");
  });
});
