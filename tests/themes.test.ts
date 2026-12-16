import { describe, expect, it } from "vitest";
import { DEFAULT_GYM_THEME, GYM_THEME_IDS, GYM_THEMES, isGymTheme, themeCss, themeDarkEntries, themeEntries } from "@/lib/themes";

describe("gym themes", () => {
  it("every theme defines every variable", () => {
    const colours = (id: (typeof GYM_THEME_IDS)[number]) => Object.keys(GYM_THEMES[id]).filter((k) => k !== "lightFillInDark").sort();
    const keys = colours(DEFAULT_GYM_THEME);
    for (const id of GYM_THEME_IDS) expect(colours(id)).toEqual(keys);
  });
  it("values are plain colours (safe to inline in a <style> tag)", () => {
    for (const id of GYM_THEME_IDS)
      for (const [, v] of themeEntries(id)) expect(v).toMatch(/^(oklch\([\d. ]+\)|#[0-9a-f]{6})$/);
  });
  it("dark mode keeps deep brand fills, lighter ink for text", () => {
    const dark = Object.fromEntries(themeDarkEntries("crimson"));
    expect(dark["--primary"]).toBe(GYM_THEMES.crimson.primary);
    expect(dark["--sidebar-primary"]).toBe(GYM_THEMES.crimson.primary);
    expect(dark["--primary-ink"]).toBe(GYM_THEMES.crimson.sidebarPrimary);
    // near-black graphite must stay visible on dark surfaces
    expect(Object.fromEntries(themeDarkEntries("graphite"))["--primary"]).toBe(GYM_THEMES.graphite.sidebarPrimary);
  });
  it("offers the classic gym looks", () => {
    expect(GYM_THEME_IDS).toEqual(expect.arrayContaining(["crimson", "cobalt", "graphite", "gold"]));
  });
  it("falls back to the default for unknown ids", () => {
    expect(isGymTheme("</style><script>")).toBe(false);
    expect(themeCss("nope" as never)).toBe(themeCss(DEFAULT_GYM_THEME));
    expect(themeCss("crimson")).toMatch(/^:root\{--primary:oklch/);
  });
  it("dark-mode values are plain colours or colour-mix of allow-listed colours", () => {
    const safe = /^(oklch\([\d. /%]+\)|#[0-9a-f]{6}|color-mix\(in oklch, oklch\([\d. ]+\) \d+%, (var\(--card\)|black)\))$/;
    for (const id of GYM_THEME_IDS) for (const [, v] of themeDarkEntries(id)) expect(v).toMatch(safe);
  });
  it("emits light and dark rules", () => {
    const css = themeCss("cobalt");
    expect(css).toContain(":root.dark{--primary:");
    expect(css).not.toMatch(/[<>]/);
  });
});
