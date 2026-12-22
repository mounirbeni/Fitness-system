import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";
import { monthRange, shiftMonth, isIsoMonth } from "@/lib/dates";
import { pageParam, phoneSearchDigits } from "@/lib/validation";

describe("csv", () => {
  it("neutralises formulas, keeps phones and escapes quotes", () => {
    const out = toCsv(["a"], [["=1+1"], ["+212612345678"], ['say "hi"; ok'], [12.5], [null], ["+212;=x"]]);
    expect(out.split("\r\n")).toEqual(['\uFEFF"a"', `"'=1+1"`, '"+212612345678"', '"say ""hi""; ok"', "12,5", "", `"'+212;=x"`, ""]);
  });
});

describe("query parameters", () => {
  it("never lets a junk page number through", () => {
    expect(["2", "1.7", "1e99", "-4", "abc", undefined].map(pageParam)).toEqual([2, 1, 1, 1, 1, 1].map((v, i) => (i === 2 ? 100_000 : v)));
  });
  it("finds a phone whatever its prefix", () => {
    for (const q of ["0612345678", "+212 612-345678", "00212612345678", "612345678"]) expect(phoneSearchDigits(q)).toBe("612345678");
    expect(phoneSearchDigits("Sara 12")).toBeNull();
    expect(phoneSearchDigits("12")).toBeNull();
  });
});

describe("months", () => {
  it("handles lengths and year changes", () => {
    expect(monthRange("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(isIsoMonth("2026-13")).toBe(false);
  });
});
