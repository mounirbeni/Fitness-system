import { describe, expect, it } from "vitest";
import { contrast, hexToOklch, oklchToHex, WHITE } from "@/lib/color";
import { parseBrand } from "@/lib/brand-schema";
import { BRAND_PALETTES, brandCss, brandEntries, brandMode } from "@/lib/gym-colors";

const parse = (s: string) => {
  const m = /oklch\(([\d.]+) ([\d.]+) ([\d.]+)/.exec(s);
  if (!m) throw new Error("not oklch: " + s);
  return { l: +m[1], c: +m[2], h: +m[3] };
};

// A spread of awkward inputs: white, black, yellow, pastel, neon, greys.
const SAMPLES = ["#ffffff", "#000000", "#ffd400", "#ffe4ec", "#00ff66", "#888888", "#1e3a8a", "#e11d48", "#7c3aed", "#f5f5dc", "#00ffff", "#5c4033"];

describe("colour conversions", () => {
  it("round-trips hex through OKLCH", () => {
    for (const h of ["#dc2626", "#2563eb", "#059669", "#ffd400", "#123456"]) expect(oklchToHex(hexToOklch(h))).toBe(h);
  });
});

describe("gym brand colours", () => {
  it("validates input", () => {
    expect(parseBrand({ primary: "#DC2626" })).toEqual({ primary: "#dc2626", secondary: null, base: null });
    expect(parseBrand({ primary: "red" })).toBeNull();
    expect(parseBrand({ primary: "#dc2626", base: "#12345" })).toBeNull();
    expect(parseBrand({ primary: "#dc2626;}body{" })).toBeNull();
  });

  it("counts the colours chosen", () => {
    expect(brandMode({ primary: "#111111", secondary: null, base: null })).toBe(1);
    expect(brandMode({ primary: "#111111", secondary: "#222222", base: null })).toBe(2);
    expect(brandMode({ primary: "#111111", secondary: "#222222", base: "#000000" })).toBe(3);
  });

  it("keeps every combination readable", () => {
    for (const p of SAMPLES)
      for (const s of [null, ...SAMPLES.slice(0, 4)])
        for (const b of [null, "#ffffff", "#0a1430"]) {
          const e = Object.fromEntries(brandEntries({ primary: p, secondary: s, base: b }));
          const v = (k: string) => parse(e[k]);
          // text on the main colour
          expect(contrast(v("--primary-foreground"), v("--primary"))).toBeGreaterThanOrEqual(3);
          // coloured text on white
          expect(contrast(v("--primary-ink"), WHITE)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(v("--brand-2-ink"), WHITE)).toBeGreaterThanOrEqual(4.5);
          // charts on white
          expect(contrast(v("--chart-1"), WHITE)).toBeGreaterThanOrEqual(3);
          // the base stays dark, its text light, the highlight visible
          expect(v("--sidebar").l).toBeLessThanOrEqual(0.3);
          expect(contrast(v("--sidebar-foreground"), v("--sidebar"))).toBeGreaterThanOrEqual(7);
          expect(contrast(v("--sidebar-primary"), v("--sidebar"))).toBeGreaterThanOrEqual(4.5);
        }
  });

  it("emits only safe CSS", () => {
    for (const { brand } of BRAND_PALETTES) {
      const out = brandCss(brand);
      expect(out).toMatch(/^:root\{.*\}:root\.dark\{.*\}$/);
      expect(out).not.toMatch(/[<>"'\\]|url\(|expression/i);
    }
  });
});
