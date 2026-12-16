/**
 * Gym colour themes. Each gym picks one; it recolours the whole app for its staff
 * (sidebar, buttons, focus rings, charts, member cards, receipts).
 *
 * Status colours (green = active/granted, amber = due, red = denied) are NOT themed:
 * they carry meaning and must stay the same in every gym.
 *
 * Chart colours were checked with the dataviz palette validator (lightness band,
 * chroma floor, ≥3:1 contrast on white). Values are a fixed allow-list — never user
 * input — so injecting them into a <style> tag is safe.
 */

export const GYM_THEME_IDS = ["crimson", "cobalt", "graphite", "ember", "royal", "gold", "emerald"] as const;
export type GymThemeId = (typeof GYM_THEME_IDS)[number];
/** Matches the platform brand (red, black, white). */
export const DEFAULT_GYM_THEME: GymThemeId = "crimson";

type ThemeVars = {
  primary: string;
  primaryForeground: string;
  accent: string;
  accentForeground: string;
  ring: string;
  chart: string;
  chartStrong: string;
  sidebar: string;
  sidebarForeground: string;
  sidebarPrimary: string;
  sidebarPrimaryForeground: string;
  sidebarAccent: string;
  sidebarAccentForeground: string;
  sidebarBorder: string;
  /**
   * Dark mode keeps the deep brand colour for fills (buttons, active items) and
   * uses the lighter step only for text/icons. Near-black themes (graphite)
   * would vanish on a dark surface, so they flip to their light step instead.
   */
  lightFillInDark?: boolean;
  /** Chart colours for dark mode (validated against the dark card surface). */
  chartDark: string;
  chartDarkStrong: string;
};

export const GYM_THEMES: Record<GymThemeId, ThemeVars> = {
  emerald: {
    primary: "oklch(0.52 0.13 162)",
    primaryForeground: "oklch(0.985 0.01 162)",
    accent: "oklch(0.955 0.02 162)",
    accentForeground: "oklch(0.32 0.08 162)",
    ring: "oklch(0.62 0.12 162)",
    chart: "#059669",
    chartStrong: "#047857",
    sidebar: "oklch(0.21 0.03 170)",
    sidebarForeground: "oklch(0.93 0.01 170)",
    sidebarPrimary: "oklch(0.72 0.15 162)",
    sidebarPrimaryForeground: "oklch(0.18 0.03 170)",
    sidebarAccent: "oklch(0.28 0.035 170)",
    sidebarAccentForeground: "oklch(0.98 0.01 170)",
    sidebarBorder: "oklch(0.3 0.03 170)",
    chartDark: "#10b981",
    chartDarkStrong: "#34d399",
  },
  // Red & black
  crimson: {
    primary: "oklch(0.55 0.2 25)",
    primaryForeground: "oklch(0.985 0.01 25)",
    accent: "oklch(0.965 0.015 25)",
    accentForeground: "oklch(0.42 0.15 25)",
    ring: "oklch(0.62 0.18 25)",
    chart: "#dc2626",
    chartStrong: "#b91c1c",
    sidebar: "oklch(0.17 0.006 20)",
    sidebarForeground: "oklch(0.93 0.005 20)",
    sidebarPrimary: "oklch(0.66 0.2 25)",
    sidebarPrimaryForeground: "oklch(0.985 0.01 25)",
    sidebarAccent: "oklch(0.25 0.01 20)",
    sidebarAccentForeground: "oklch(0.98 0 0)",
    sidebarBorder: "oklch(0.27 0.01 20)",
    chartDark: "#ef4444",
    chartDarkStrong: "#f87171",
  },
  // Blue & grey
  cobalt: {
    primary: "oklch(0.5 0.17 258)",
    primaryForeground: "oklch(0.985 0.01 258)",
    accent: "oklch(0.96 0.015 258)",
    accentForeground: "oklch(0.38 0.12 258)",
    ring: "oklch(0.6 0.15 258)",
    chart: "#2563eb",
    chartStrong: "#1d4ed8",
    sidebar: "oklch(0.28 0.018 255)",
    sidebarForeground: "oklch(0.94 0.008 255)",
    sidebarPrimary: "oklch(0.75 0.12 250)",
    sidebarPrimaryForeground: "oklch(0.2 0.03 255)",
    sidebarAccent: "oklch(0.35 0.022 255)",
    sidebarAccentForeground: "oklch(0.98 0.005 255)",
    sidebarBorder: "oklch(0.37 0.02 255)",
    chartDark: "#3b82f6",
    chartDarkStrong: "#60a5fa",
  },
  // Grey & black
  graphite: {
    lightFillInDark: true,
    primary: "oklch(0.29 0.008 260)",
    primaryForeground: "oklch(0.985 0 0)",
    accent: "oklch(0.955 0.003 260)",
    accentForeground: "oklch(0.3 0.01 260)",
    ring: "oklch(0.55 0.01 260)",
    chart: "#3b6ea8",
    chartStrong: "#2f5a8a",
    sidebar: "oklch(0.2 0.004 260)",
    sidebarForeground: "oklch(0.92 0.004 260)",
    sidebarPrimary: "oklch(0.86 0.005 260)",
    sidebarPrimaryForeground: "oklch(0.2 0.004 260)",
    sidebarAccent: "oklch(0.27 0.005 260)",
    sidebarAccentForeground: "oklch(0.98 0 0)",
    sidebarBorder: "oklch(0.29 0.005 260)",
    chartDark: "#5b8fd0",
    chartDarkStrong: "#7ea6d8",
  },
  // Orange & black
  ember: {
    primary: "oklch(0.58 0.18 45)",
    primaryForeground: "oklch(0.985 0.01 45)",
    accent: "oklch(0.965 0.02 55)",
    accentForeground: "oklch(0.45 0.14 45)",
    ring: "oklch(0.66 0.17 50)",
    chart: "#ea580c",
    chartStrong: "#c2410c",
    sidebar: "oklch(0.17 0.008 50)",
    sidebarForeground: "oklch(0.93 0.008 60)",
    sidebarPrimary: "oklch(0.74 0.17 55)",
    sidebarPrimaryForeground: "oklch(0.18 0.02 50)",
    sidebarAccent: "oklch(0.25 0.012 50)",
    sidebarAccentForeground: "oklch(0.98 0.005 60)",
    sidebarBorder: "oklch(0.27 0.012 50)",
    chartDark: "#ea580c",
    chartDarkStrong: "#fb923c",
  },
  // Purple & black
  royal: {
    primary: "oklch(0.5 0.2 295)",
    primaryForeground: "oklch(0.985 0.01 295)",
    accent: "oklch(0.96 0.02 295)",
    accentForeground: "oklch(0.4 0.15 295)",
    ring: "oklch(0.6 0.18 295)",
    chart: "#7c3aed",
    chartStrong: "#6d28d9",
    sidebar: "oklch(0.19 0.03 295)",
    sidebarForeground: "oklch(0.93 0.01 295)",
    sidebarPrimary: "oklch(0.74 0.14 295)",
    sidebarPrimaryForeground: "oklch(0.18 0.03 295)",
    sidebarAccent: "oklch(0.27 0.04 295)",
    sidebarAccentForeground: "oklch(0.98 0.01 295)",
    sidebarBorder: "oklch(0.29 0.04 295)",
    chartDark: "#8b5cf6",
    chartDarkStrong: "#a78bfa",
  },
  // Gold & black (bronze-gold on light surfaces so text stays readable)
  gold: {
    primary: "oklch(0.58 0.12 75)",
    primaryForeground: "oklch(0.99 0.005 85)",
    accent: "oklch(0.965 0.03 90)",
    accentForeground: "oklch(0.42 0.09 75)",
    ring: "oklch(0.7 0.13 82)",
    chart: "#a16207",
    chartStrong: "#854d0e",
    sidebar: "oklch(0.16 0.005 80)",
    sidebarForeground: "oklch(0.93 0.01 85)",
    sidebarPrimary: "oklch(0.8 0.14 85)",
    sidebarPrimaryForeground: "oklch(0.17 0.02 80)",
    sidebarAccent: "oklch(0.24 0.01 80)",
    sidebarAccentForeground: "oklch(0.98 0.01 85)",
    sidebarBorder: "oklch(0.26 0.01 80)",
    chartDark: "#ca8a04",
    chartDarkStrong: "#eab308",
  },
};

export function isGymTheme(v: unknown): v is GymThemeId {
  return typeof v === "string" && (GYM_THEME_IDS as readonly string[]).includes(v);
}

/** CSS custom properties for a theme, as [name, value] pairs. */
export function themeEntries(id: GymThemeId): [string, string][] {
  const t = GYM_THEMES[isGymTheme(id) ? id : DEFAULT_GYM_THEME];
  return [
    ["--primary", t.primary],
    ["--primary-foreground", t.primaryForeground],
    ["--accent", t.accent],
    ["--accent-foreground", t.accentForeground],
    ["--ring", t.ring],
    ["--chart-1", t.chart],
    ["--chart-1-strong", t.chartStrong],
    ["--sidebar", t.sidebar],
    ["--sidebar-foreground", t.sidebarForeground],
    ["--sidebar-primary", t.sidebarPrimary],
    ["--sidebar-primary-foreground", t.sidebarPrimaryForeground],
    ["--sidebar-accent", t.sidebarAccent],
    ["--sidebar-accent-foreground", t.sidebarAccentForeground],
    ["--sidebar-border", t.sidebarBorder],
    ["--sidebar-ring", t.sidebarPrimary],
  ];
}

/**
 * Dark-mode overrides for a theme. On dark surfaces the brand colour uses the
 * lighter "sidebar primary" step (built for dark backgrounds), tints are mixed
 * into the card colour, and the sidebar is deepened so it sits below the content.
 */
export function themeDarkEntries(id: GymThemeId): [string, string][] {
  const t = GYM_THEMES[isGymTheme(id) ? id : DEFAULT_GYM_THEME];
  const fill = t.lightFillInDark ? t.sidebarPrimary : t.primary;
  const fillFg = t.lightFillInDark ? t.sidebarPrimaryForeground : t.primaryForeground;
  return [
    ["--primary", fill],
    ["--primary-foreground", fillFg],
    ["--primary-ink", t.sidebarPrimary],
    ["--ring", t.sidebarPrimary],
    ["--accent", `color-mix(in oklch, ${t.sidebarPrimary} 16%, var(--card))`],
    ["--accent-foreground", t.sidebarPrimary],
    ["--chart-1", t.chartDark],
    ["--chart-1-strong", t.chartDarkStrong],
    ["--sidebar", `color-mix(in oklch, ${t.sidebar} 60%, black)`],
    ["--sidebar-primary", fill],
    ["--sidebar-primary-foreground", fillFg],
    ["--sidebar-border", "oklch(1 0 0 / 8%)"],
  ];
}

const rule = (sel: string, entries: [string, string][]) => `${sel}{${entries.map(([k, v]) => `${k}:${v}`).join(";")}}`;

/** CSS applying a theme in light and dark mode (values come from the allow-list above only). */
export function themeCss(id: GymThemeId): string {
  return rule(":root", themeEntries(id)) + rule(":root.dark", themeDarkEntries(id));
}
