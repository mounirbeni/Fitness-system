import { describe, expect, it } from "vitest";
import fr from "../messages/fr.json";
import en from "../messages/en.json";
import { ACTIVITY_IDS, STARTER_PLANS, groupPlansByActivity, isActivity, normalizeActivities, starterPlansFor } from "@/lib/activities";
import { activitiesField, optionalActivity } from "@/lib/validation";

describe("activities", () => {
  it("recognises only catalogue ids", () => {
    expect(isActivity("yoga")).toBe(true);
    expect(isActivity("YOGA")).toBe(false);
    expect(isActivity("__proto__")).toBe(false);
    expect(isActivity(1)).toBe(false);
  });

  it("normalises to unique known ids in catalogue order", () => {
    expect(normalizeActivities(["yoga", "bodybuilding", "yoga", "chess", ""])).toEqual(["bodybuilding", "yoga"]);
    expect(normalizeActivities([])).toEqual([]);
  });

  it("has fr/en labels and at least one starter plan per activity", () => {
    for (const id of ACTIVITY_IDS) {
      expect(fr.activities[id], id).toBeTruthy();
      expect(en.activities[id], id).toBeTruthy();
      expect(STARTER_PLANS[id].length, id).toBeGreaterThan(0);
    }
  });

  it("builds localised starter plans tagged with their activity", () => {
    const plans = starterPlansFor(["boxing", "bodybuilding"], "en");
    expect(plans.map((p) => p.activity)).toEqual([...STARTER_PLANS.bodybuilding.map(() => "bodybuilding"), ...STARTER_PLANS.boxing.map(() => "boxing")]);
    expect(plans.every((p) => Number.isInteger(p.price) && p.price > 0)).toBe(true);
    expect(plans[0].name).toBe(STARTER_PLANS.bodybuilding[0].name.en);
    expect(starterPlansFor(["yoga"], "fr")[0].name).toBe(STARTER_PLANS.yoga[0].name.fr);
  });

  it("groups plans with general access first, then catalogue order", () => {
    const groups = groupPlansByActivity([
      { id: "a", activity: "yoga" as const },
      { id: "b", activity: null },
      { id: "c", activity: "bodybuilding" as const },
      { id: "d" },
    ]);
    expect(groups.map((g) => [g.key, g.plans.map((p) => p.id)])).toEqual([
      [null, ["b", "d"]],
      ["bodybuilding", ["c"]],
      ["yoga", ["a"]],
    ]);
  });

  it("validates the comma-separated form field", () => {
    expect(activitiesField.parse("yoga,boxing,yoga")).toEqual(["boxing", "yoga"]);
    expect(activitiesField.safeParse("").success).toBe(false);
    expect(activitiesField.safeParse("chess").success).toBe(false);
    expect(optionalActivity.parse("")).toBeNull();
    expect(optionalActivity.parse("pilates")).toBe("pilates");
    expect(optionalActivity.safeParse("chess").success).toBe(false);
  });
});
