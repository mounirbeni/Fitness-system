import { describe, expect, it } from "vitest";
import { formatDh, parseDh } from "@/lib/money";

const sp = (s: string) => s.replace(/ /g, "\u00a0");

describe("parseDh", () => {
  it.each([
    ["250", 25000],
    ["1 200", 120000],
    ["1 200 DH", 120000],
    ["99,5", 9950],
    ["99.50", 9950],
    ["1.200,50", 120050],
    ["1,200.50", 120050],
    ["350 mad", 35000],
    ["0", 0],
  ])("%s → %i centimes", (input, cents) => expect(parseDh(input)).toBe(cents));

  it.each(["", "abc", "12.345", "-5", "1e5", "10..5", "999999999999"])("rejects %j", (input) => {
    expect(parseDh(input)).toBeNull();
  });

  it("round-trips with formatDh", () => {
    for (const c of [0, 5, 9950, 120050, 123456789]) expect(parseDh(formatDh(c))).toBe(c);
  });

  it("never produces floating-point centimes", () => {
    expect(parseDh("0,1")).toBe(10);
    expect(parseDh("19,99")).toBe(1999);
  });
});

describe("formatDh", () => {
  it("formats whole and decimal amounts", () => {
    expect(formatDh(120000)).toBe(sp("1 200 DH"));
    expect(formatDh(9950)).toBe(sp("99,50 DH"));
    expect(formatDh(0)).toBe(sp("0 DH"));
  });
  it("handles signs", () => {
    expect(formatDh(-15000)).toBe(sp("\u200E−150 DH"));
    expect(formatDh(15000, { sign: true })).toBe(sp("\u200E+150 DH"));
    expect(formatDh(0, { sign: true })).toBe(sp("0 DH"));
    expect(formatDh(123456789)).toBe(sp("1 234 567,89 DH"));
    expect(formatDh(5)).toBe(sp("0,05 DH"));
  });
});
