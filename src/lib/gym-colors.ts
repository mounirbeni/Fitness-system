/**
 * Custom brand colours. A gym picks 1 to 3 colours:
 *   1. main colour   — buttons, active items, highlights, charts
 *   2. second colour — accents on the landing page (titles, gradients, badges) and tints in the app
 *   3. base colour   — the dark surface (app sidebar, landing header and hero)
 * Every UI token is DERIVED from those inputs with contrast checks, so any choice stays
 * readable: text on a colour gets white or near-black, coloured text is darkened (light mode)
 * or lightened (dark mode) until it reaches WCAG AA, and the base is kept dark.
 *
 * Inputs are validated hex strings and outputs are numbers formatted by `css()`, so the
 * generated CSS can be inlined in a <style> tag safely.
 */
import { z } from "zod";
import { contrast, css, hexToOklch, HEX_RE, readableOn, toGamut, WHITE, withContrast, type Oklch } from "./color";

export type Brand = { primary: string; secondary: string | null; base: string | null };

const hex = z
  .string()
  .trim()
  .toLowerCase()
  .regex(HEX_RE, "v:invalid");

export const brandSchema = z.object({
  primary: hex,
  secondary: hex.nullable().default(null),
  base: hex.nullable().default(null),
});

export function parseBrand(v: unknown): Brand | null {
  const r = brandSchema.safeParse(v);
  return r.success ? r.data : null;
}

/** Ready-made combinations shown as quick picks (1, 2 or 3 colours). */
export const BRAND_PALETTES: { id: string; brand: Brand }[] = [
  { id: "crimson", brand: { primary: "#dc2626", secondary: null, base: null } },
  { id: "cobalt", brand: { primary: "#2563eb", secondary: null, base: null } },
  { id: "emerald", brand: { primary: "#059669", secondary: null, base: null } },
  { id: "royal", brand: { primary: "#7c3aed", secondary: null, base: null } },
  { id: "ember", brand: { primary: "#ea580c", secondary: null, base: null } },
  { id: "gold", brand: { primary: "#b7791f", secondary: null, base: null } },
  { id: "graphite", brand: { primary: "#30343b", secondary: null, base: null } },
  { id: "fire", brand: { primary: "#ef4444", secondary: "#f59e0b", base: "#1a110c" } },
  { id: "ocean", brand: { primary: "#0284c7", secondary: "#14b8a6", base: "#0b1b2b" } },
  { id: "neon", brand: { primary: "#db2777", secondary: "#8b5cf6", base: "#130d20" } },
  { id: "jungle", brand: { primary: "#16a34a", secondary: "#eab308", base: "#0d1a12" } },
  { id: "navyGold", brand: { primary: "#1d4ed8", secondary: "#d4a017", base: "#0a1430" } },
  { id: "sand", brand: { primary: "#b45309", secondary: "#0f766e", base: "#1c1612" } },
  { id: "pink", brand: { primary: "#e11d74", secondary: "#111111", base: "#111111" } },
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const DARK_CARD: Oklch = { l: 0.175, c: 0.005, h: 20 };

/** Keeps a fill usable as a button on a white page (not white, not invisible). */
const asFill = (o: Oklch): Oklch => toGamut({ ...o, l: clamp(o.l, 0.22, 0.84) });

type Derived = ReturnType<typeof derive>;

function derive(b: Brand) {
  const P = asFill(hexToOklch(b.primary));
  const S = b.secondary ? asFill(hexToOklch(b.secondary)) : P;
  const baseIn = b.base ? hexToOklch(b.base) : { l: 0.17, c: Math.min(P.c * 0.07, 0.022), h: P.h };
  // The base carries white text everywhere (sidebar, hero): keep it dark.
  const B = toGamut({ ...baseIn, l: clamp(baseIn.l, 0.1, 0.3) });

  const colorful = (o: Oklch) => o.c >= 0.05;
  const chartSeed = colorful(P) ? P : colorful(S) ? S : { l: 0.5, c: 0.12, h: 250 };
  const chart = withContrast(toGamut({ ...chartSeed, l: clamp(chartSeed.l, 0.45, 0.62), c: Math.max(chartSeed.c, 0.1) }), WHITE, 3, "darker");
  const chartDark = withContrast(toGamut({ ...chartSeed, l: clamp(chartSeed.l, 0.62, 0.74), c: Math.max(chartSeed.c, 0.1) }), DARK_CARD, 3, "lighter");

  const onBase = withContrast(toGamut({ ...P, l: Math.max(P.l, 0.62) }), B, 4.5, "lighter");
  const darkFill = contrast(P, DARK_CARD) < 2 ? onBase : P;
  const accent = toGamut({ l: 0.962, c: Math.min(S.c, 0.12) * 0.22, h: S.h });

  return {
    P,
    S,
    B,
    light: {
      primary: P,
      primaryForeground: readableOn(P),
      primaryInk: withContrast(P, WHITE, 4.5, "darker"),
      accent,
      accentForeground: withContrast(S, accent, 4.5, "darker"),
      ring: toGamut({ ...P, l: clamp(P.l, 0.55, 0.7) }),
      chart,
      chartStrong: toGamut({ ...chart, l: chart.l - 0.07 }),
      brand2: S,
      brand2Foreground: readableOn(S),
      brand2Ink: withContrast(S, WHITE, 4.5, "darker"),
    },
    dark: {
      primary: darkFill,
      primaryForeground: readableOn(darkFill),
      primaryInk: withContrast(P, DARK_CARD, 4.5, "lighter"),
      chart: chartDark,
      chartStrong: toGamut({ ...chartDark, l: chartDark.l + 0.07 }),
      brand2Ink: withContrast(S, DARK_CARD, 4.5, "lighter"),
    },
    sidebar: {
      bg: B,
      fg: toGamut({ l: 0.93, c: Math.min(B.c, 0.012), h: B.h }),
      primary: onBase,
      primaryForeground: readableOn(onBase),
      accent: toGamut({ ...B, l: B.l + 0.08 }),
      accentForeground: toGamut({ l: 0.98, c: Math.min(B.c, 0.01), h: B.h }),
      border: toGamut({ ...B, l: B.l + 0.1 }),
    },
  };
}

export function brandEntries(b: Brand): [string, string][] {
  const d = derive(b);
  return lightEntries(d);
}

function lightEntries(d: Derived): [string, string][] {
  const { light: l, sidebar: s } = d;
  return [
    ["--primary", css(l.primary)],
    ["--primary-foreground", css(l.primaryForeground)],
    ["--primary-ink", css(l.primaryInk)],
    ["--accent", css(l.accent)],
    ["--accent-foreground", css(l.accentForeground)],
    ["--ring", css(l.ring)],
    ["--chart-1", css(l.chart)],
    ["--chart-1-strong", css(l.chartStrong)],
    ["--brand-2", css(l.brand2)],
    ["--brand-2-foreground", css(l.brand2Foreground)],
    ["--brand-2-ink", css(l.brand2Ink)],
    ["--sidebar", css(s.bg)],
    ["--sidebar-foreground", css(s.fg)],
    ["--sidebar-primary", css(s.primary)],
    ["--sidebar-primary-foreground", css(s.primaryForeground)],
    ["--sidebar-accent", css(s.accent)],
    ["--sidebar-accent-foreground", css(s.accentForeground)],
    ["--sidebar-border", css(s.border)],
    ["--sidebar-ring", css(s.primary)],
  ];
}

function darkEntries(d: Derived): [string, string][] {
  const { dark: k, sidebar: s } = d;
  return [
    ["--primary", css(k.primary)],
    ["--primary-foreground", css(k.primaryForeground)],
    ["--primary-ink", css(k.primaryInk)],
    ["--ring", css(k.primaryInk)],
    ["--accent", `color-mix(in oklch, ${css(k.primaryInk)} 16%, var(--card))`],
    ["--accent-foreground", css(k.primaryInk)],
    ["--chart-1", css(k.chart)],
    ["--chart-1-strong", css(k.chartStrong)],
    ["--brand-2-ink", css(k.brand2Ink)],
    ["--sidebar", `color-mix(in oklch, ${css(s.bg)} 60%, black)`],
    ["--sidebar-primary", css(k.primary)],
    ["--sidebar-primary-foreground", css(k.primaryForeground)],
    ["--sidebar-border", "oklch(1 0 0 / 8%)"],
  ];
}

const rule = (sel: string, entries: [string, string][]) => `${sel}{${entries.map(([k, v]) => `${k}:${v}`).join(";")}}`;

/** CSS applying a custom brand in light and dark mode. */
export function brandCss(b: Brand): string {
  const d = derive(b);
  return rule(":root", lightEntries(d)) + rule(":root.dark", darkEntries(d));
}

/** Resolved colours (hex) for small previews: swatches, mini mock-ups. */
export function brandPreview(b: Brand) {
  const d = derive(b);
  const h = (o: Oklch) => css(o);
  return {
    primary: h(d.light.primary),
    primaryForeground: h(d.light.primaryForeground),
    secondary: h(d.light.brand2),
    base: h(d.sidebar.bg),
    baseForeground: h(d.sidebar.fg),
    onBase: h(d.sidebar.primary),
    chart: h(d.light.chart),
  };
}

/** How many colours the owner actually chose (1, 2 or 3). */
export const brandMode = (b: Brand): 1 | 2 | 3 => (b.base ? 3 : b.secondary ? 2 : 1);
