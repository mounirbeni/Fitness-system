import { Montserrat, Playfair_Display } from "next/font/google";
import type { SiteFont } from "@/lib/site-design-options";

// Loaded only by the gym landing pages (the app keeps its own fonts), and only the one the gym chose: preloading would fetch both on every page.
const modern = Montserrat({ variable: "--font-site-modern", subsets: ["latin", "latin-ext"], weight: ["700", "800"], display: "swap", preload: false });
const elegant = Playfair_Display({ variable: "--font-site-elegant", subsets: ["latin", "latin-ext"], weight: ["600", "700", "800"], display: "swap", preload: false });

/** Class names + inline style that switch `font-display` to the chosen typeface. */
export function siteFont(font: SiteFont): { className: string; style: Record<string, string> } {
  if (font === "modern") return { className: modern.variable, style: { "--font-display": "var(--font-site-modern)" } };
  if (font === "elegant") return { className: elegant.variable, style: { "--font-display": "var(--font-site-elegant)" } };
  return { className: "", style: {} };
}
