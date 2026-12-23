import { describe, expect, it } from "vitest";
import { planMonths, planSaving, standardPackages, type ValuePlan } from "@/lib/plan-value";
import { facebookPath, socialLinks, tiktokHandle } from "@/lib/site";

const p = (id: string, price: number | null, durationValue: number, durationUnit: ValuePlan["durationUnit"], sessionsLimit: number | null = null, activity: ValuePlan["activity"] = "bodybuilding"): ValuePlan => ({
  id, activity, durationValue, durationUnit, price, sessionsLimit, accessFrom: null, accessTo: null,
});
const gym = [p("day", 3000, 1, "day", 1), p("month", 30000, 1, "month"), p("quarter", 70000, 3, "month"), p("year", 160000, 1, "year")];
const box = [p("8", 20000, 1, "month", 8, "boxing"), p("all", 25000, 1, "month", null, "boxing")];

describe("plan value", () => {
  it("compares longer plans with paying monthly", () => {
    expect(planMonths(gym[3])).toBe(12);
    expect(planSaving(gym[2], gym)).toBe(20000);
    expect(planSaving(gym[3], gym)).toBe(200000);
    expect(planSaving(gym[1], gym)).toBeNull();
    expect(planSaving(gym[0], gym)).toBeNull();
  });
  it("never invents a saving", () => {
    expect(planSaving(p("bad", 100000, 3, "month"), gym)).toBeNull();
    expect(planSaving(p("x", 70000, 3, "month", null, "yoga"), gym)).toBeNull();
    expect(planSaving({ ...gym[2], accessFrom: "08:00", accessTo: "12:00" }, gym)).toBeNull();
    expect(planSaving({ ...gym[2], price: null }, gym)).toBeNull();
  });
  it("keeps only the standard packages of the main activity", () => {
    const ids = (plans: ValuePlan[]) => {
      const r = standardPackages(plans);
      return [r.packages.map((x) => x.id), r.dayPass?.id ?? null];
    };
    expect(ids([...box, ...gym])).toEqual([["month", "quarter", "year"], "day"]);
    expect(ids([...gym, p("half", 120000, 6, "month"), p("dear", 90000, 3, "month")])).toEqual([["month", "quarter", "half", "year"], "day"]);
    expect(ids(box)).toEqual([["all"], null]);
    expect(ids([p("8", 20000, 1, "month", 8), p("ten", 25000, 10, "day", 10)])).toEqual([[], null]);
  });
});

describe("social links", () => {
  it("accepts handles and addresses", () => {
    expect(tiktokHandle("https://www.tiktok.com/@my.gym?lang=fr")).toBe("my.gym");
    expect(tiktokHandle("@my_gym")).toBe("my_gym");
    expect(facebookPath("https://m.facebook.com/my.gym/?ref=x")).toBe("my.gym");
    expect(facebookPath("https://www.facebook.com/profile.php?id=100012345678&sk=about")).toBe("profile.php?id=100012345678");
    expect(facebookPath("https://www.facebook.com/people/My-Gym/100012345678/")).toBe("profile.php?id=100012345678");
    expect(facebookPath("https://www.facebook.com/share/1AbCdEf/")).toBe("share/1AbCdEf");
    expect(facebookPath("MyGym")).toBe("MyGym");
  });
  it("refuses anything else", () => {
    for (const v of ["https://evil.com/x", "javascript:alert(1)", "a b", "", null, "https://facebook.com.evil.com/x"]) {
      expect(facebookPath(v)).toBeNull();
      expect(tiktokHandle(v)).toBeNull();
    }
  });
  it("lists only what is set", () => {
    expect(socialLinks({ instagram: "a", facebook: null, tiktok: "b" })).toEqual([
      { id: "instagram", label: "Instagram", href: "https://www.instagram.com/a" },
      { id: "tiktok", label: "TikTok", href: "https://www.tiktok.com/@b" },
    ]);
  });
});
